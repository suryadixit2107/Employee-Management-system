import calendar
import csv
import io
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.config import get_settings
from app.database import get_db
from app.deps import get_current_employee, require_hr
from app.errors import AppError
from app.models import Attendance, Employee, EmployeeStatus, User
from app.routers.employees import get_employee_or_404
from app.schemas import AttendanceCorrection, AttendanceDay, AttendanceReportRow, MonthAttendance
from app.services import attendance_rules as rules
from app.services.leaves import approved_leave_days
from app.timeutils import now_local, today_local

router = APIRouter(prefix="/api/attendance", tags=["attendance"])
settings = get_settings()

MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


def _status(day: date, record: Attendance | None, on_leave: bool = False) -> str:
    return rules.day_status(
        day=day,
        today=today_local(),
        check_in=record.check_in if record else None,
        check_out=record.check_out if record else None,
        half_day_hours=settings.half_day_hours,
        office_start=rules.parse_office_start(settings.office_start_time),
        on_leave=on_leave,
    )


def _to_day(day: date, record: Attendance | None, on_leave: bool = False) -> AttendanceDay:
    return AttendanceDay(
        work_date=day,
        check_in=record.check_in if record else None,
        check_out=record.check_out if record else None,
        total_hours=record.total_hours if record else None,
        status=_status(day, record, on_leave),
        is_corrected=record.is_corrected if record else False,
    )


def _month_range(month: str) -> tuple[date, date]:
    year, mon = (int(x) for x in month.split("-"))
    return date(year, mon, 1), date(year, mon, calendar.monthrange(year, mon)[1])


def _days(start: date, end: date):
    day = start
    while day <= end:
        yield day
        day += timedelta(days=1)


def _records_by_day(db: Session, employee_id: int, start: date, end: date) -> dict[date, Attendance]:
    records = db.scalars(
        select(Attendance).where(
            Attendance.employee_id == employee_id,
            Attendance.work_date >= start,
            Attendance.work_date <= end,
        )
    ).all()
    return {r.work_date: r for r in records}


def month_attendance(db: Session, emp: Employee, month: str) -> MonthAttendance:
    """Every day of the month from joining date up to today, with a status."""
    start, end = _month_range(month)
    start = max(start, emp.date_of_joining)
    end = min(end, today_local())
    records = _records_by_day(db, emp.id, start, end)
    leave = approved_leave_days(db, start, end, [emp.id]) if start <= end else set()
    days = [_to_day(d, records.get(d), (emp.id, d) in leave) for d in _days(start, end)] if start <= end else []
    return MonthAttendance(month=month, days=days, summary=rules.summarize([d.status for d in days]))


# ---------- employee: own attendance ----------

@router.get("/today", response_model=AttendanceDay)
def today_status(emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    today = today_local()
    record = db.scalar(select(Attendance).where(Attendance.employee_id == emp.id, Attendance.work_date == today))
    on_leave = (emp.id, today) in approved_leave_days(db, today, today, [emp.id])
    return _to_day(today, record, on_leave)


@router.post("/check-in", response_model=AttendanceDay)
def check_in(emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    now = now_local()  # server time, never the browser's
    today = now.date()
    existing = db.scalar(select(Attendance).where(Attendance.employee_id == emp.id, Attendance.work_date == today))
    if existing and existing.check_in:
        raise AppError(409, "You have already checked in today")

    record = existing or Attendance(employee_id=emp.id, work_date=today)
    record.check_in = now
    db.add(record)
    db.commit()
    return _to_day(today, record)


@router.post("/check-out", response_model=AttendanceDay)
def check_out(emp: Employee = Depends(get_current_employee), db: Session = Depends(get_db)):
    now = now_local()
    today = now.date()
    record = db.scalar(select(Attendance).where(Attendance.employee_id == emp.id, Attendance.work_date == today))
    if record is None or record.check_in is None:
        raise AppError(400, "You have not checked in today")
    if record.check_out is not None:
        raise AppError(409, "You have already checked out today")

    record.check_out = now
    record.total_hours = rules.calculate_hours(record.check_in, record.check_out)
    db.commit()
    return _to_day(today, record)


@router.get("/me", response_model=MonthAttendance)
def my_month(
    month: str = Query(default=None, pattern=MONTH_PATTERN, description="YYYY-MM, default current month"),
    emp: Employee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    month = month or today_local().strftime("%Y-%m")
    return month_attendance(db, emp, month)


# ---------- HR ----------

def _report_rows(
    db: Session, start: date, end: date, department_id: int | None
) -> list[AttendanceReportRow]:
    query = select(Employee).where(Employee.status != EmployeeStatus.EXITED.value)
    if department_id:
        query = query.where(Employee.department_id == department_id)
    employees = db.scalars(query.order_by(Employee.employee_code)).all()

    records = db.scalars(
        select(Attendance).where(Attendance.work_date >= start, Attendance.work_date <= end)
    ).all()
    by_key = {(r.employee_id, r.work_date): r for r in records}
    leave = approved_leave_days(db, start, end, [e.id for e in employees])

    rows = []
    for day in _days(start, end):
        for emp in employees:
            if day < emp.date_of_joining:
                continue
            day_info = _to_day(day, by_key.get((emp.id, day)), (emp.id, day) in leave)
            rows.append(
                AttendanceReportRow(
                    **day_info.model_dump(),
                    employee_id=emp.id,
                    employee_code=emp.employee_code,
                    full_name=emp.full_name,
                    department_name=emp.department.name if emp.department else None,
                )
            )
    return rows


@router.get("/report", response_model=list[AttendanceReportRow])
def attendance_report(
    start: date | None = None,
    end: date | None = None,
    department_id: int | None = None,
    status: str | None = Query(default=None, description="present, late, half_day, absent, on_leave, weekend, working"),
    db: Session = Depends(get_db),
    _: User = Depends(require_hr),
):
    """Daily view for HR. Default is today."""
    today = today_local()
    start = start or today
    end = end or start
    if end < start:
        raise AppError(400, "End date must be after start date")
    if end > today:
        end = today
    if (end - start).days > 62:
        raise AppError(400, "Date range can be at most 62 days")

    rows = _report_rows(db, start, end, department_id)
    if status:
        rows = [r for r in rows if r.status == status]
    return rows


@router.put("/correct", response_model=AttendanceDay)
def correct_attendance(data: AttendanceCorrection, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    emp = get_employee_or_404(db, data.employee_id)
    if data.work_date > today_local():
        raise AppError(400, "Cannot correct a future date")
    if data.work_date < emp.date_of_joining:
        raise AppError(400, "Date is before the employee's joining date")

    new_in = datetime.combine(data.work_date, datetime.strptime(data.check_in, "%H:%M").time())
    new_out = None
    if data.check_out:
        new_out = datetime.combine(data.work_date, datetime.strptime(data.check_out, "%H:%M").time())
        if new_out <= new_in:
            raise AppError(400, "Check-out must be after check-in")

    record = db.scalar(
        select(Attendance).where(Attendance.employee_id == emp.id, Attendance.work_date == data.work_date)
    )
    old = {
        "check_in": record.check_in if record else None,
        "check_out": record.check_out if record else None,
    }
    if record is None:
        record = Attendance(employee_id=emp.id, work_date=data.work_date)
        db.add(record)

    record.check_in = new_in
    record.check_out = new_out
    record.total_hours = rules.calculate_hours(new_in, new_out)
    record.is_corrected = True
    db.flush()

    log_action(
        db,
        actor,
        "attendance_corrected",
        "attendance",
        record.id,
        {
            "employee": emp.employee_code,
            "date": data.work_date,
            "old": old,
            "new": {"check_in": new_in, "check_out": new_out},
            "reason": data.reason,
        },
    )
    db.commit()
    return _to_day(data.work_date, record)


@router.get("/export")
def export_month_csv(
    month: str = Query(pattern=MONTH_PATTERN, description="YYYY-MM"),
    department_id: int | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(require_hr),
):
    start, end = _month_range(month)
    end = min(end, today_local())
    if start > end:
        raise AppError(400, "This month has not started yet")

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Employee ID", "Name", "Department", "Check in", "Check out", "Hours", "Status", "Corrected"])
    for row in _report_rows(db, start, end, department_id):
        writer.writerow([
            row.work_date.isoformat(),
            row.employee_code,
            row.full_name,
            row.department_name or "",
            row.check_in.strftime("%H:%M") if row.check_in else "",
            row.check_out.strftime("%H:%M") if row.check_out else "",
            row.total_hours if row.total_hours is not None else "",
            row.status,
            "yes" if row.is_corrected else "no",
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="attendance-{month}.csv"'},
    )
