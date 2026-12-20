"""Attendance rules, kept as plain functions so they are easy to unit test.

Rules:
- total hours = check_out - check_in
- worked less than HALF_DAY_HOURS (default 4)        -> half_day
- checked in after OFFICE_START_TIME (default 09:30) -> late
- no check-in on a working day                       -> absent
- no check-in on a day of approved leave             -> on_leave
- Saturday / Sunday without a check-in               -> weekend
- forgot to check out on a past day                  -> half_day (hours unknown)
"""
from datetime import date, datetime, time

PRESENT = "present"
LATE = "late"
HALF_DAY = "half_day"
ABSENT = "absent"
WEEKEND = "weekend"
WORKING = "working"  # checked in today, not checked out yet
ON_LEAVE = "on_leave"  # approved leave and no check-in


def calculate_hours(check_in: datetime | None, check_out: datetime | None) -> float | None:
    if check_in is None or check_out is None:
        return None
    seconds = (check_out - check_in).total_seconds()
    return round(max(seconds, 0) / 3600, 2)


def parse_office_start(value: str) -> time:
    hours, minutes = value.split(":")
    return time(int(hours), int(minutes))


def is_weekend(day: date) -> bool:
    return day.weekday() >= 5  # 5 = Saturday, 6 = Sunday


def day_status(
    day: date,
    today: date,
    check_in: datetime | None,
    check_out: datetime | None,
    half_day_hours: float,
    office_start: time,
    on_leave: bool = False,
) -> str:
    if check_in is None:
        if is_weekend(day):
            return WEEKEND
        return ON_LEAVE if on_leave else ABSENT

    if check_out is None:
        if day == today:
            return WORKING
        return HALF_DAY  # forgot to check out

    hours = calculate_hours(check_in, check_out) or 0
    if hours < half_day_hours:
        return HALF_DAY
    if check_in.time() > office_start:
        return LATE
    return PRESENT


def summarize(statuses: list[str]) -> dict:
    """Count of each status, used for the monthly summary cards."""
    summary = {PRESENT: 0, LATE: 0, HALF_DAY: 0, ABSENT: 0, ON_LEAVE: 0}
    for status in statuses:
        if status == WORKING:
            summary[PRESENT] += 1
        elif status in summary:
            summary[status] += 1
    return summary
