"""Leave rules, kept as plain functions so they are easy to test.

- casual / sick / earned leave, with a yearly quota of working days for each (see .env)
- weekends are not counted
- available = quota - approved - pending (pending days are held until decided)
- approved leave shows as "On leave" in attendance on days without a check-in
- the employee's manager, or HR / Admin, decides; nobody decides on their own leave
"""
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.deps import is_hr
from app.models import Employee, LeaveRequest, LeaveStatus, LeaveType, User
from app.services.attendance_rules import is_weekend

ACTIVE = (LeaveStatus.PENDING.value, LeaveStatus.APPROVED.value)


def working_days(start: date, end: date) -> list[date]:
    days, day = [], start
    while day <= end:
        if not is_weekend(day):
            days.append(day)
        day += timedelta(days=1)
    return days


def quotas() -> dict[str, int]:
    s = get_settings()
    return {
        LeaveType.CASUAL.value: s.leave_casual_days,
        LeaveType.SICK.value: s.leave_sick_days,
        LeaveType.EARNED.value: s.leave_earned_days,
    }


def balances(db: Session, employee_id: int, year: int) -> list[dict]:
    rows = db.scalars(
        select(LeaveRequest).where(
            LeaveRequest.employee_id == employee_id,
            LeaveRequest.status.in_(ACTIVE),
            LeaveRequest.start_date >= date(year, 1, 1),
            LeaveRequest.start_date <= date(year, 12, 31),
        )
    ).all()
    result = []
    for leave_type, quota in quotas().items():
        used = sum(r.days for r in rows if r.leave_type == leave_type and r.status == LeaveStatus.APPROVED.value)
        pending = sum(r.days for r in rows if r.leave_type == leave_type and r.status == LeaveStatus.PENDING.value)
        result.append(
            {"leave_type": leave_type, "quota": quota, "used": used, "pending": pending,
             "available": max(quota - used - pending, 0)}
        )
    return result


def approved_leave_days(db: Session, start: date, end: date, employee_ids: list[int] | None = None) -> set[tuple[int, date]]:
    """(employee_id, day) pairs covered by approved leave between start and end."""
    query = select(LeaveRequest).where(
        LeaveRequest.status == LeaveStatus.APPROVED.value,
        LeaveRequest.start_date <= end,
        LeaveRequest.end_date >= start,
    )
    if employee_ids is not None:
        query = query.where(LeaveRequest.employee_id.in_(employee_ids))
    pairs = set()
    for leave in db.scalars(query).all():
        for day in working_days(max(leave.start_date, start), min(leave.end_date, end)):
            pairs.add((leave.employee_id, day))
    return pairs


def can_decide(user: User, leave: LeaveRequest) -> bool:
    if leave.employee.user_id == user.id:
        return False  # never your own leave
    if is_hr(user):
        return True
    return user.employee is not None and leave.employee.manager_id == user.employee.id


def approvers_emails(db: Session, emp: Employee) -> list[str]:
    from app.notifications import hr_emails

    emails = []
    if emp.manager and emp.manager.user.is_active:
        emails.append(emp.manager.user.email)
    emails += hr_emails(db)
    return [e for e in dict.fromkeys(emails) if e != emp.user.email]
