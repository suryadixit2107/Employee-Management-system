from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_employee, require_hr
from app.models import (
    Attendance,
    ChecklistKind,
    Department,
    Employee,
    EmployeeStatus,
    ExitRequest,
    LeaveRequest,
    LeaveStatus,
    User,
)
from app.routers import exits as exits_router
from app.routers.attendance import _report_rows, month_attendance, today_status
from app.routers.employees import to_out
from app.schemas import CountItem, EmployeeDashboard, HRDashboard, TrendDay
from app.services.attendance_rules import is_weekend, parse_office_start
from app.services.checklists import get_checklist
from app.services.leaves import approved_leave_days
from app.timeutils import today_local

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

TREND_DAYS = 30
TREND_STATUSES = ("present", "late", "half_day", "on_leave", "absent")


def attendance_trend(db: Session, today) -> list[TrendDay]:
    """Daily status counts for the working days of the last 30 days (today is left out: it is not over yet)."""
    counts: dict = {}
    for row in _report_rows(db, today - timedelta(days=TREND_DAYS), today - timedelta(days=1), None):
        if row.status in TREND_STATUSES:
            day = counts.setdefault(row.work_date, dict.fromkeys(TREND_STATUSES, 0))
            day[row.status] += 1
    return [TrendDay(work_date=day, **values) for day, values in sorted(counts.items())]


@router.get("/me", response_model=EmployeeDashboard)
def employee_dashboard(emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    month = today_local().strftime("%Y-%m")
    pending = [i.title for i in get_checklist(db, emp.id, ChecklistKind.ONBOARDING) if not i.is_done]
    open_exit = db.scalar(
        select(ExitRequest)
        .where(ExitRequest.employee_id == emp.id, ExitRequest.status.in_(exits_router.OPEN_STATUSES))
        .order_by(ExitRequest.created_at.desc())
    )
    return EmployeeDashboard(
        employee=to_out(emp),
        today=today_status(emp, db),
        month_summary=month_attendance(db, emp, month).summary,
        pending_onboarding_items=pending,
        open_exit=exits_router.to_out(db, open_exit) if open_exit else None,
    )


@router.get("/hr", response_model=HRDashboard)
def hr_dashboard(db: Session = Depends(get_db), _: User = Depends(require_hr)):
    today = today_local()

    by_status = db.execute(select(Employee.status, func.count()).group_by(Employee.status)).all()
    by_department = db.execute(
        select(Department.name, func.count(Employee.id))
        .join(Employee, Employee.department_id == Department.id)
        .where(Employee.status != EmployeeStatus.EXITED.value)
        .group_by(Department.name)
        .order_by(Department.name)
    ).all()

    # people expected at work today = not exited and already joined
    expected = db.scalar(
        select(func.count())
        .select_from(Employee)
        .where(Employee.status != EmployeeStatus.EXITED.value, Employee.date_of_joining <= today)
    )
    checked_in = db.scalars(
        select(Attendance)
        .join(Employee)
        .where(
            Attendance.work_date == today,
            Attendance.check_in.is_not(None),
            Employee.status != EmployeeStatus.EXITED.value,
        )
    ).all()
    office_start = parse_office_start(get_settings().office_start_time)
    late = sum(1 for a in checked_in if a.check_in.time() > office_start)
    checked_in_ids = {a.employee_id for a in checked_in}
    active_ids = db.scalars(
        select(Employee.id).where(Employee.status != EmployeeStatus.EXITED.value, Employee.date_of_joining <= today)
    ).all()
    on_leave = 0 if is_weekend(today) else sum(
        1 for emp_id, _ in approved_leave_days(db, today, today, list(active_ids)) if emp_id not in checked_in_ids
    )
    absent = 0 if is_weekend(today) else max(expected - len(checked_in) - on_leave, 0)
    pending_leaves = db.scalar(
        select(func.count()).select_from(LeaveRequest).where(LeaveRequest.status == LeaveStatus.PENDING.value)
    )

    open_exits = db.scalar(
        select(func.count()).select_from(ExitRequest).where(ExitRequest.status.in_(exits_router.OPEN_STATUSES))
    )
    status_counts = dict(by_status)

    return HRDashboard(
        total_employees=sum(status_counts.values()),
        headcount_by_status=[CountItem(label=s.value, count=status_counts.get(s.value, 0)) for s in EmployeeStatus],
        headcount_by_department=[CountItem(label=name, count=count) for name, count in by_department],
        today_present=len(checked_in),
        today_late=late,
        today_absent=absent,
        today_on_leave=on_leave,
        open_onboardings=status_counts.get(EmployeeStatus.ONBOARDING.value, 0),
        open_exits=open_exits,
        pending_leaves=pending_leaves,
        attendance_trend=attendance_trend(db, today),
    )
