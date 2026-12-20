"""Leave management: apply, balances, approve / reject, cancel, and "On leave" in attendance."""
from datetime import timedelta

from sqlalchemy import delete

from app.database import SessionLocal
from app.models import Attendance
from app.seed import working_span
from app.services.attendance_rules import is_weekend
from app.timeutils import today_local
from tests.conftest import login

RAHUL = "rahul.verma@employee.stpl"
SNEHA = "sneha.patel@employee.stpl"
VIKRAM = "vikram.singh@employee.stpl"
KARAN = "karan.mehta@employee.stpl"


def span(offset: int, count: int = 1) -> tuple[str, str]:
    start, end = working_span(today_local() + timedelta(days=offset), count)
    return start.isoformat(), end.isoformat()


def last_working_day(before_days: int = 1):
    day = today_local() - timedelta(days=before_days)
    while is_weekend(day):
        day -= timedelta(days=1)
    return day


def apply(client, headers, leave_type="casual", dates=None, reason="Personal work"):
    start, end = dates or span(40, 2)
    return client.post("/api/leaves", headers=headers,
                       json={"leave_type": leave_type, "start_date": start, "end_date": end, "reason": reason})


def balance(client, headers, leave_type, year=None):
    params = {"year": year} if year else {}
    data = client.get("/api/leaves/me", headers=headers, params=params).json()
    return next(b for b in data["balances"] if b["leave_type"] == leave_type)


def test_apply_holds_balance_and_emails_approvers(client, employee, outbox):
    dates = span(40, 2)
    year = int(dates[0][:4])
    before = balance(client, employee, "casual", year)
    response = apply(client, employee, dates=dates)
    assert response.status_code == 201, response.text
    leave = response.json()
    assert leave["status"] == "pending" and leave["days"] == 2 and leave["can_decide"] is False

    after = balance(client, employee, "casual", year)
    assert after["pending"] == before["pending"] + 2
    assert after["available"] == before["available"] - 2

    recipients = outbox[-1]["To"]
    assert "ananya.iyer@employee.stpl" in recipients  # Rahul's manager
    assert "hr@employee.stpl" in recipients
    assert RAHUL not in recipients


def test_weekend_only_dates_are_refused(client, employee):
    day = today_local() + timedelta(days=30)
    while day.weekday() != 5:
        day += timedelta(days=1)
    response = apply(client, employee, dates=(day.isoformat(), (day + timedelta(days=1)).isoformat()))
    assert response.status_code == 400
    assert "weekend" in response.json()["error"]["message"]


def test_casual_cannot_be_in_the_past_but_sick_can(client, employee):
    day = last_working_day(3).isoformat()
    assert apply(client, employee, "casual", (day, day)).status_code == 400
    response = apply(client, employee, "sick", (day, day), "Fever")
    assert response.status_code == 201, response.text
    too_old = last_working_day(45).isoformat()
    assert apply(client, employee, "sick", (too_old, too_old), "Fever").status_code == 400


def test_end_before_start_is_refused(client, employee):
    start, _ = span(40)
    end = (today_local() + timedelta(days=35)).isoformat()
    assert apply(client, employee, dates=(start, end)).status_code == 400


def test_overlapping_leave_is_refused(client, employee):
    assert apply(client, employee, dates=span(40, 3)).status_code == 201
    response = apply(client, employee, "earned", span(41, 1))
    assert response.status_code == 409


def test_more_days_than_the_balance_is_refused(client, employee):
    # 11 sick days in one go: more than the yearly quota of 10
    response = apply(client, employee, "sick", span(60, 11), "Surgery")
    assert response.status_code == 400
    assert "Not enough sick leave" in response.json()["error"]["message"]


def test_manager_sees_and_approves_direct_reports(client, outbox):
    vikram = login(client, VIKRAM)
    leave = apply(client, vikram, dates=span(40, 1)).json()

    sneha = login(client, SNEHA)
    assert client.get("/api/auth/me", headers=sneha).json()["is_manager"] is True
    listed = client.get("/api/leaves", headers=sneha, params={"status": "pending"}).json()
    mine = next(item for item in listed if item["id"] == leave["id"])
    assert mine["can_decide"] is True
    assert all(item["full_name"] in ("Vikram Singh", "Neha Gupta") for item in listed)

    response = client.post(f"/api/leaves/{leave['id']}/approve", headers=sneha, json={})
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "approved"
    assert response.json()["decided_by_name"] == "Sneha Patel"
    assert outbox[-1]["To"] == VIKRAM
    assert "approved" in outbox[-1]["Subject"]


def test_hr_can_decide_any_leave(client, employee, hr):
    leave = apply(client, employee).json()
    assert any(item["id"] == leave["id"] for item in client.get("/api/leaves", headers=hr).json())
    response = client.post(f"/api/leaves/{leave['id']}/approve", headers=hr, json={"note": "OK"})
    assert response.status_code == 200
    assert response.json()["decision_note"] == "OK"


def test_others_cannot_see_or_decide(client, employee):
    leave = apply(client, employee).json()
    karan = login(client, KARAN)  # a colleague, not a manager
    assert client.get("/api/leaves", headers=karan).status_code == 403
    assert client.post(f"/api/leaves/{leave['id']}/approve", headers=karan, json={}).status_code == 403
    sneha = login(client, SNEHA)  # a manager, but not Rahul's
    assert client.post(f"/api/leaves/{leave['id']}/approve", headers=sneha, json={}).status_code == 403


def test_nobody_approves_their_own_leave(client, hr):
    leave = apply(client, hr).json()
    assert leave["can_decide"] is False
    response = client.post(f"/api/leaves/{leave['id']}/approve", headers=hr, json={})
    assert response.status_code == 403


def test_reject_needs_a_note_and_frees_the_balance(client, employee, hr, outbox):
    dates = span(40, 2)
    year = int(dates[0][:4])
    before = balance(client, employee, "casual", year)
    leave = apply(client, employee, dates=dates).json()
    assert client.post(f"/api/leaves/{leave['id']}/reject", headers=hr, json={}).status_code == 400
    response = client.post(f"/api/leaves/{leave['id']}/reject", headers=hr, json={"note": "Release week"})
    assert response.status_code == 200
    assert response.json()["status"] == "rejected"
    assert balance(client, employee, "casual", year) == before
    assert "Release week" in outbox[-1].get_body(("plain",)).get_content()
    # a decided leave cannot be decided again
    assert client.post(f"/api/leaves/{leave['id']}/approve", headers=hr, json={}).status_code == 400


def test_cancel_rules(client, employee, hr):
    pending = apply(client, employee, dates=span(40, 1)).json()
    assert client.post(f"/api/leaves/{pending['id']}/cancel", headers=employee).json()["status"] == "cancelled"

    upcoming = apply(client, employee, dates=span(45, 1)).json()
    client.post(f"/api/leaves/{upcoming['id']}/approve", headers=hr, json={})
    assert client.post(f"/api/leaves/{upcoming['id']}/cancel", headers=employee).status_code == 200

    day = last_working_day(2).isoformat()
    past = apply(client, employee, "sick", (day, day), "Fever").json()
    client.post(f"/api/leaves/{past['id']}/approve", headers=hr, json={})
    assert client.post(f"/api/leaves/{past['id']}/cancel", headers=employee).status_code == 400
    # only the owner can cancel
    other = apply(client, employee, dates=span(50, 1)).json()
    assert client.post(f"/api/leaves/{other['id']}/cancel", headers=hr).status_code == 403


def test_approved_leave_shows_as_on_leave_in_attendance(client, employee, hr):
    day = last_working_day(2)
    me = client.get("/api/auth/me", headers=employee).json()
    with SessionLocal() as db:  # make sure there is no check-in on that day
        db.execute(delete(Attendance).where(Attendance.employee_id == me["employee"]["id"], Attendance.work_date == day))
        db.commit()

    leave = apply(client, employee, "sick", (day.isoformat(), day.isoformat()), "Fever").json()
    month = day.strftime("%Y-%m")
    status_of = lambda: next(  # noqa: E731
        d["status"] for d in client.get("/api/attendance/me", headers=employee, params={"month": month}).json()["days"]
        if d["work_date"] == day.isoformat()
    )
    assert status_of() == "absent"  # pending leave does not count yet

    client.post(f"/api/leaves/{leave['id']}/approve", headers=hr, json={})
    assert status_of() == "on_leave"
    summary = client.get("/api/attendance/me", headers=employee, params={"month": month}).json()["summary"]
    assert summary["on_leave"] >= 1

    report = client.get("/api/attendance/report", headers=hr,
                        params={"start": day.isoformat(), "status": "on_leave"}).json()
    assert "Rahul Verma" in [row["full_name"] for row in report]


def test_hr_dashboard_counts_leave(client, hr):
    data = client.get("/api/dashboard/hr", headers=hr).json()
    assert data["pending_leaves"] >= 1  # Vikram's request in the seed data
    if not is_weekend(today_local()):
        assert data["today_on_leave"] >= 1  # Sneha is out sick today in the seed data


def test_hr_dashboard_has_a_daily_attendance_trend(client, hr):
    trend = client.get("/api/dashboard/hr", headers=hr).json()["attendance_trend"]
    assert 15 <= len(trend) <= 23  # working days in the last 30 days
    days = [t["work_date"] for t in trend]
    assert days == sorted(days) and today_local().isoformat() not in days
    first = trend[0]
    assert set(first) == {"work_date", "present", "late", "half_day", "on_leave", "absent"}
    assert all(sum(v for k, v in t.items() if k != "work_date") > 0 for t in trend)
