from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import notifications
from app.audit import log_action
from app.database import get_db
from app.deps import get_current_employee, get_current_user, is_hr, require_hr
from app.errors import AppError
from app.models import ChecklistKind, Employee, EmployeeStatus, ExitRequest, ExitStatus, User
from app.routers.employees import get_employee_or_404
from app.schemas import ExitDecision, ExitOut, HRExitIn, ResignIn
from app.services.checklists import create_checklist, get_checklist, is_complete
from app.services.exits import complete_exit
from app.timeutils import now_local, today_local

router = APIRouter(prefix="/api/exits", tags=["exits"])

OPEN_STATUSES = (ExitStatus.REQUESTED.value, ExitStatus.APPROVED.value)


def to_out(db: Session, exit_req: ExitRequest) -> ExitOut:
    items = get_checklist(db, exit_req.employee_id, ChecklistKind.EXIT)
    return ExitOut(
        id=exit_req.id,
        employee_id=exit_req.employee_id,
        employee_code=exit_req.employee.employee_code,
        full_name=exit_req.employee.full_name,
        initiated_by=exit_req.initiated_by,
        reason=exit_req.reason,
        last_working_day=exit_req.last_working_day,
        status=exit_req.status,
        hr_note=exit_req.hr_note,
        created_at=exit_req.created_at,
        approved_at=exit_req.approved_at,
        closed_at=exit_req.closed_at,
        checklist_done=sum(i.is_done for i in items),
        checklist_total=len(items),
    )


def _get_exit(db: Session, exit_id: int) -> ExitRequest:
    exit_req = db.get(ExitRequest, exit_id)
    if exit_req is None:
        raise AppError(404, "Exit request not found")
    return exit_req


def _validate_new_exit(db: Session, emp: Employee, last_working_day) -> None:
    if emp.status == EmployeeStatus.EXITED.value:
        raise AppError(400, "Employee has already exited")
    if last_working_day < today_local():
        raise AppError(400, "Last working day cannot be in the past")
    open_exit = db.scalar(
        select(ExitRequest).where(ExitRequest.employee_id == emp.id, ExitRequest.status.in_(OPEN_STATUSES))
    )
    if open_exit:
        raise AppError(409, "There is already an open exit request for this employee")


def _approve(db: Session, exit_req: ExitRequest, actor: User) -> None:
    emp = exit_req.employee
    exit_req.status = ExitStatus.APPROVED.value
    exit_req.approved_by_id = actor.id
    exit_req.approved_at = now_local()
    old_status = emp.status
    emp.status = EmployeeStatus.NOTICE_PERIOD.value
    if not get_checklist(db, emp.id, ChecklistKind.EXIT):
        create_checklist(db, emp.id, ChecklistKind.EXIT)
    log_action(db, actor, "status_changed", "employee", emp.id, {"from": old_status, "to": "notice_period"})


@router.post("/resign", response_model=ExitOut, status_code=201)
def resign(data: ResignIn, emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    _validate_new_exit(db, emp, data.last_working_day)
    exit_req = ExitRequest(
        employee_id=emp.id, initiated_by="employee", reason=data.reason, last_working_day=data.last_working_day
    )
    db.add(exit_req)
    log_action(db, emp.user, "resignation_submitted", "employee", emp.id)
    db.commit()
    notifications.resignation_submitted(db, exit_req)
    return to_out(db, exit_req)


@router.post("", response_model=ExitOut, status_code=201)
def start_exit(data: HRExitIn, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    """HR starts an exit directly. It is approved straight away."""
    emp = get_employee_or_404(db, data.employee_id)
    if emp.user_id == actor.id:
        raise AppError(400, "Use the resignation form for your own exit")
    _validate_new_exit(db, emp, data.last_working_day)
    exit_req = ExitRequest(
        employee_id=emp.id, initiated_by="hr", reason=data.reason, last_working_day=data.last_working_day
    )
    db.add(exit_req)
    db.flush()
    db.refresh(exit_req)
    _approve(db, exit_req, actor)
    db.commit()
    notifications.exit_started_by_hr(exit_req)
    return to_out(db, exit_req)


@router.get("", response_model=list[ExitOut])
def list_exits(status: ExitStatus | None = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    query = select(ExitRequest).order_by(ExitRequest.created_at.desc())
    if not is_hr(user):
        query = query.where(ExitRequest.employee_id == (user.employee.id if user.employee else -1))
    if status:
        query = query.where(ExitRequest.status == status.value)
    return [to_out(db, e) for e in db.scalars(query).all()]


@router.get("/{exit_id}", response_model=ExitOut)
def get_exit(exit_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    exit_req = _get_exit(db, exit_id)
    if not is_hr(user) and exit_req.employee.user_id != user.id:
        raise AppError(403, "You can only view your own exit request")
    return to_out(db, exit_req)


@router.post("/{exit_id}/approve", response_model=ExitOut)
def approve_exit(exit_id: int, data: ExitDecision, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    exit_req = _get_exit(db, exit_id)
    if exit_req.status != ExitStatus.REQUESTED.value:
        raise AppError(400, "Only requested exits can be approved")
    if exit_req.employee.user_id == actor.id:
        raise AppError(403, "You cannot approve your own resignation")
    if data.last_working_day:
        if data.last_working_day < today_local():
            raise AppError(400, "Last working day cannot be in the past")
        exit_req.last_working_day = data.last_working_day
    exit_req.hr_note = data.hr_note
    _approve(db, exit_req, actor)
    db.commit()
    notifications.resignation_decided(exit_req)
    return to_out(db, exit_req)


@router.post("/{exit_id}/reject", response_model=ExitOut)
def reject_exit(exit_id: int, data: ExitDecision, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    exit_req = _get_exit(db, exit_id)
    if exit_req.status != ExitStatus.REQUESTED.value:
        raise AppError(400, "Only requested exits can be rejected")
    exit_req.status = ExitStatus.REJECTED.value
    exit_req.hr_note = data.hr_note
    log_action(db, actor, "exit_rejected", "employee", exit_req.employee_id)
    db.commit()
    notifications.resignation_decided(exit_req)
    return to_out(db, exit_req)


@router.post("/{exit_id}/close", response_model=ExitOut)
def close_exit(exit_id: int, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    """HR closes the exit early. All exit checklist items must be done."""
    exit_req = _get_exit(db, exit_id)
    if exit_req.status != ExitStatus.APPROVED.value:
        raise AppError(400, "Only approved exits can be closed")
    if not is_complete(get_checklist(db, exit_req.employee_id, ChecklistKind.EXIT)):
        raise AppError(400, "All exit checklist items must be done first")
    complete_exit(db, exit_req, actor)
    db.commit()
    notifications.exit_completed(exit_req)
    return to_out(db, exit_req)
