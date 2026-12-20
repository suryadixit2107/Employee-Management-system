from datetime import date, datetime, time

from app.services import attendance_rules as rules

OFFICE_START = time(9, 30)
MONDAY = date(2026, 12, 14)
SATURDAY = date(2026, 12, 19)
TODAY = date(2026, 12, 18)


def at(day: date, hour: int, minute: int = 0) -> datetime:
    return datetime.combine(day, time(hour, minute))


def status(day, check_in, check_out, today=TODAY):
    return rules.day_status(day, today, check_in, check_out, 4.0, OFFICE_START)


def test_hours_are_calculated():
    assert rules.calculate_hours(at(MONDAY, 9), at(MONDAY, 17, 30)) == 8.5


def test_hours_none_without_check_out():
    assert rules.calculate_hours(at(MONDAY, 9), None) is None


def test_full_day_on_time_is_present():
    assert status(MONDAY, at(MONDAY, 9), at(MONDAY, 18)) == rules.PRESENT


def test_check_in_after_office_start_is_late():
    assert status(MONDAY, at(MONDAY, 10), at(MONDAY, 19)) == rules.LATE


def test_less_than_threshold_is_half_day():
    assert status(MONDAY, at(MONDAY, 9), at(MONDAY, 12, 59)) == rules.HALF_DAY


def test_exactly_threshold_is_not_half_day():
    assert status(MONDAY, at(MONDAY, 9), at(MONDAY, 13)) == rules.PRESENT


def test_no_check_in_on_weekday_is_absent():
    assert status(MONDAY, None, None) == rules.ABSENT


def test_no_check_in_on_weekend_is_weekend():
    assert status(SATURDAY, None, None) == rules.WEEKEND


def test_checked_in_today_without_check_out_is_working():
    assert status(TODAY, at(TODAY, 9), None) == rules.WORKING


def test_forgot_check_out_on_past_day_is_half_day():
    assert status(MONDAY, at(MONDAY, 9), None) == rules.HALF_DAY


def test_threshold_is_configurable():
    result = rules.day_status(MONDAY, TODAY, at(MONDAY, 9), at(MONDAY, 14), 6.0, OFFICE_START)
    assert result == rules.HALF_DAY


def test_summary_counts():
    summary = rules.summarize([rules.PRESENT, rules.LATE, rules.ABSENT, rules.WEEKEND, rules.WORKING])
    assert summary == {"present": 2, "late": 1, "half_day": 0, "absent": 1, "on_leave": 0}


def test_no_check_in_on_approved_leave_is_on_leave():
    monday = date(2026, 12, 14)
    assert rules.day_status(monday, TODAY, None, None, 4.0, OFFICE_START, on_leave=True) == rules.ON_LEAVE
    # weekend stays weekend, and a check-in wins over leave
    assert rules.day_status(date(2026, 12, 13), TODAY, None, None, 4.0, OFFICE_START, on_leave=True) == rules.WEEKEND
    check_in = datetime(2026, 12, 14, 9, 0)
    check_out = datetime(2026, 12, 14, 18, 0)
    assert rules.day_status(monday, TODAY, check_in, check_out, 4.0, OFFICE_START, on_leave=True) == rules.PRESENT


def test_summary_counts_on_leave():
    assert rules.summarize([rules.ON_LEAVE, rules.ON_LEAVE, rules.ABSENT])["on_leave"] == 2
