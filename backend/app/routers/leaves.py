from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import notifications
from app.audit import log_action
from app.database import get_db
from app.deps import get_current_employee, get_current_user, is_hr
from app.errors import AppError
from app.models import Employee, EmployeeStatus, LeaveRequest, LeaveStatus, LeaveType, User
from app.schemas import LeaveApply, LeaveBalance, LeaveDecision, LeaveOut, MyLeaves
from app.services import leaves as rules
from app.timeutils import now_local, today_local

router = APIRouter(prefix="/api/leaves", tags=["leave"])

SICK_BACKDATE_DAYS = 30  # sick leave can be applied after the fact, up to 30 days back
MAX_RANGE_DAYS = 60


def to_out(leave: LeaveRequest, user: User | None = None) -> LeaveOut:
    emp = leave.employee
    decided_by = leave.decided_by.employee.full_name if leave.decided_by and leave.decided_by.employee else None
    return LeaveOut(
        id=leave.id,
        employee_id=emp.id,
        employee_code=emp.employee_code,
        full_name=emp.full_name,
        department_name=emp.department.name if emp.department else None,
        leave_type=leave.leave_type,
        start_date=leave.start_date,
        end_date=leave.end_date,
        days=leave.days,
        reason=leave.reason,
        status=leave.status,
        decided_by_name=decided_by,
        decided_at=leave.decided_at,
        decision_note=leave.decision_note,
        created_at=leave.created_at,
        can_decide=bool(user and leave.status == LeaveStatus.PENDING.value and rules.can_decide(user, leave)),
    )


def _get_leave(db: Session, leave_id: int) -> LeaveRequest:
    leave = db.get(LeaveRequest, leave_id)
    if leave is None:
        raise AppError(404, "Leave request not found")
    return leave


@router.post("", response_model=LeaveOut, status_code=201)
def apply_leave(data: LeaveApply, emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    today = today_local()
    if emp.status == EmployeeStatus.EXITED.value:
        raise AppError(400, "Exited employees cannot apply for leave")
    if data.end_date < data.start_date:
        raise AppError(400, "End date must be on or after the start date")
    if data.start_date.year != data.end_date.year:
        raise AppError(400, "Leave cannot cross into the next year: please split it into two requests")
    if (data.end_date - data.start_date).days >= MAX_RANGE_DAYS:
        raise AppError(400, f"One request can cover at most {MAX_RANGE_DAYS} days")
    if data.start_date < emp.date_of_joining:
        raise AppError(400, "Leave cannot start before your joining date")
    if data.leave_type == LeaveType.SICK.value:
        if data.start_date < today - timedelta(days=SICK_BACKDATE_DAYS):
            raise AppError(400, f"Sick leave can be applied at most {SICK_BACKDATE_DAYS} days after the fact")
    elif data.start_date < today:
        raise AppError(400, "Casual and earned leave cannot start in the past")

    days = len(rules.working_days(data.start_date, data.end_date))
    if days == 0:
        raise AppError(400, "These dates are only weekend days")

    overlap = db.scalar(
        select(LeaveRequest).where(
            LeaveRequest.employee_id == emp.id,
            LeaveRequest.status.in_(rules.ACTIVE),
            LeaveRequest.start_date <= data.end_date,
            LeaveRequest.end_date >= data.start_date,
        )
    )
    if overlap:
        raise AppError(409, "You already have a pending or approved leave on some of these days")

    balance = next(b for b in rules.balances(db, emp.id, data.start_date.year) if b["leave_type"] == data.leave_type)
    if days > balance["available"]:
        raise AppError(400, f"Not enough {data.leave_type} leave: {balance['available']} day(s) left, {days} requested")

    leave = LeaveRequest(
        employee_id=emp.id,
        leave_type=data.leave_type,
        start_date=data.start_date,
        end_date=data.end_date,
        days=days,
        reason=data.reason.strip(),
    )
    db.add(leave)
    db.flush()
    log_action(db, emp.user, "leave_applied", "leave", leave.id, {"type": leave.leave_type, "days": days})
    db.commit()
    db.refresh(leave)
    notifications.leave_applied(leave, rules.approvers_emails(db, emp))
    return to_out(leave, emp.user)


@router.get("/me", response_model=MyLeaves)
def my_leaves(
    year: int | None = Query(default=None, ge=2000, le=2100),
    emp: Employee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    year = year or today_local().year
    requests = db.scalars(
        select(LeaveRequest).where(LeaveRequest.employee_id == emp.id).order_by(LeaveRequest.start_date.desc())
    ).all()
    return MyLeaves(
        year=year,
        balances=[LeaveBalance(**b) for b in rules.balances(db, emp.id, year)],
        requests=[to_out(r, emp.user) for r in requests],
    )


@router.get("", response_model=list[LeaveOut])
def list_leaves(
    status: LeaveStatus | None = None,
    department_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Requests the user can see as an approver: everyone for HR / Admin, direct reports for a manager."""
    query = select(LeaveRequest).join(Employee, LeaveRequest.employee_id == Employee.id)
    if not is_hr(user):
        if not user.is_manager:
            raise AppError(403, "Only HR, admins and managers can see leave requests of others")
        query = query.where(Employee.manager_id == user.employee.id)
    if status:
        query = query.where(LeaveRequest.status == status.value)
    if department_id:
        query = query.where(Employee.department_id == department_id)
    # pending first, then the newest
    query = query.order_by((LeaveRequest.status != LeaveStatus.PENDING.value), LeaveRequest.start_date.desc())
    return [to_out(r, user) for r in db.scalars(query.limit(300)).all()]


def _decide(db: Session, leave_id: int, user: User, approve: bool, note: str | None) -> LeaveRequest:
    leave = _get_leave(db, leave_id)
    if leave.employee.user_id == user.id:
        raise AppError(403, "You cannot decide on your own leave")
    if not rules.can_decide(user, leave):
        raise AppError(403, "Only the employee's manager or HR can decide on this leave")
    if leave.status != LeaveStatus.PENDING.value:
        raise AppError(400, "Only pending leave can be approved or rejected")
    if not approve and not (note and note.strip()):
        raise AppError(400, "Please give a reason for the rejection")

    leave.status = LeaveStatus.APPROVED.value if approve else LeaveStatus.REJECTED.value
    leave.decided_by_id = user.id
    leave.decided_at = now_local()
    leave.decision_note = note.strip() if note else None
    log_action(db, user, "leave_approved" if approve else "leave_rejected", "leave", leave.id,
               {"employee": leave.employee.employee_code, "days": leave.days, "note": leave.decision_note})
    db.commit()
    db.refresh(leave)
    notifications.leave_decided(leave)
    return leave


@router.post("/{leave_id}/approve", response_model=LeaveOut)
def approve_leave(leave_id: int, data: LeaveDecision, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return to_out(_decide(db, leave_id, user, True, data.note), user)


@router.post("/{leave_id}/reject", response_model=LeaveOut)
def reject_leave(leave_id: int, data: LeaveDecision, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return to_out(_decide(db, leave_id, user, False, data.note), user)


@router.post("/{leave_id}/cancel", response_model=LeaveOut)
def cancel_leave(leave_id: int, emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    """The employee withdraws a pending request, or an approved one that has not started yet."""
    leave = _get_leave(db, leave_id)
    if leave.employee_id != emp.id:
        raise AppError(403, "You can only cancel your own leave")
    started = leave.start_date <= today_local()
    if leave.status == LeaveStatus.PENDING.value or (leave.status == LeaveStatus.APPROVED.value and not started):
        leave.status = LeaveStatus.CANCELLED.value
        log_action(db, emp.user, "leave_cancelled", "leave", leave.id)
        db.commit()
        db.refresh(leave)
        return to_out(leave, emp.user)
    raise AppError(400, "Only pending leave, or approved leave that has not started, can be cancelled")


