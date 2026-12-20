from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.models import EmployeeStatus, ExitRequest, ExitStatus, User
from app.timeutils import now_local, today_local


def complete_exit(db: Session, exit_req: ExitRequest, actor: User | None) -> None:
    """Mark the employee as exited. Their records are kept, only login is blocked."""
    emp = exit_req.employee
    exit_req.status = ExitStatus.COMPLETED.value
    exit_req.closed_at = now_local()
    old_status = emp.status
    emp.status = EmployeeStatus.EXITED.value
    emp.user.token_version += 1  # kill any open sessions
    log_action(db, actor, "status_changed", "employee", emp.id, {"from": old_status, "to": "exited"})


def close_due_exits(db: Session) -> int:
    """Exit everyone whose last working day is over. Runs hourly and on every login."""
    due = db.scalars(
        select(ExitRequest).where(
            ExitRequest.status == ExitStatus.APPROVED.value,
            ExitRequest.last_working_day < today_local(),
        )
    ).all()
    for exit_req in due:
        complete_exit(db, exit_req, actor=None)
    if due:
        db.commit()
        from app.notifications import exit_completed

        for exit_req in due:
            exit_completed(exit_req)
    return len(due)
