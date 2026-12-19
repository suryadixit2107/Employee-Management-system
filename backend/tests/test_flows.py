from tests.conftest import PASSWORD, login

NEW_HIRE = {
    "full_name": "Test Hire",
    "email": "test.hire@employee.stpl",
    "phone": "98765 43210",
    "department_id": 1,
    "designation": "Intern",
    "date_of_joining": "2026-12-01",
}


def test_search_filter_and_pagination(client, hr):
    by_name = client.get("/api/employees?q=rahul", headers=hr).json()
    assert by_name["total"] == 1
    by_code = client.get("/api/employees?q=EMP0004", headers=hr).json()
    assert by_code["items"][0]["full_name"] == "Rahul Verma"
    onboarding = client.get("/api/employees?status=onboarding", headers=hr).json()
    assert [e["full_name"] for e in onboarding["items"]] == ["Neha Gupta"]
    page = client.get("/api/employees?page=2&page_size=5", headers=hr).json()
    assert len(page["items"]) == 4


def test_onboarding_flow(client, hr):
    created = client.post("/api/employees", json=NEW_HIRE, headers=hr)
    assert created.status_code == 201
    body = created.json()
    emp_id = body["employee"]["id"]
    assert body["employee"]["status"] == "onboarding"
    assert body["employee"]["employee_code"] == f"EMP{emp_id:04d}"

    # new hire can log in with the temporary password and must change it
    new_hire = login(client, NEW_HIRE["email"], body["temp_password"])
    assert client.get("/api/auth/me", headers=new_hire).json()["must_change_password"] is True

    # cannot be activated before the checklist is done
    assert client.post(f"/api/employees/{emp_id}/activate", headers=hr).status_code == 400

    items = client.get(f"/api/employees/{emp_id}/checklist", headers=new_hire).json()
    assert len(items) == 5
    for item in items:
        assert client.patch(f"/api/checklist-items/{item['id']}", json={"is_done": True}, headers=hr).status_code == 200

    response = client.post(f"/api/employees/{emp_id}/activate", headers=hr)
    assert response.status_code == 200
    assert response.json()["status"] == "active"


def test_duplicate_email_is_rejected(client, hr):
    data = dict(NEW_HIRE, email="rahul.verma@employee.stpl")
    response = client.post("/api/employees", json=data, headers=hr)
    assert response.status_code == 409


def test_validation_error_format(client, hr):
    response = client.post("/api/employees", json={"full_name": "X"}, headers=hr)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(d["field"] == "email" for d in error["details"])


def test_check_in_and_out_once_per_day(client, employee):
    first = client.post("/api/attendance/check-in", headers=employee)
    assert first.status_code == 200
    assert first.json()["status"] in ("working",)
    assert client.post("/api/attendance/check-in", headers=employee).status_code == 409

    out = client.post("/api/attendance/check-out", headers=employee)
    assert out.status_code == 200
    assert out.json()["check_out"] is not None
    assert client.post("/api/attendance/check-out", headers=employee).status_code == 409


def test_check_out_without_check_in_fails(client, employee):
    assert client.post("/api/attendance/check-out", headers=employee).status_code == 400


def test_my_month_has_seeded_history(client, employee):
    response = client.get("/api/attendance/me", headers=employee)
    assert response.status_code == 200
    assert "present" in response.json()["summary"]


def test_hr_correction_requires_reason_and_is_logged(client, hr):
    data = {"employee_id": 4, "work_date": "2026-12-01", "check_in": "09:00", "check_out": "18:00"}
    assert client.put("/api/attendance/correct", json=data, headers=hr).status_code == 422

    data["reason"] = "Forgot to check in, confirmed by manager"
    response = client.put("/api/attendance/correct", json=data, headers=hr)
    assert response.status_code == 200
    assert response.json()["total_hours"] == 9.0

    logs = client.get("/api/audit-logs?action=attendance_corrected", headers=hr).json()
    assert logs["total"] == 1
    assert "Forgot to check in" in logs["items"][0]["details"]


def test_csv_export(client, hr):
    response = client.get("/api/attendance/export?month=2026-11", headers=hr)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert response.text.startswith("Date,Employee ID,Name")


def test_exit_flow(client, hr, employee):
    from datetime import date, timedelta

    lwd = (date.today() + timedelta(days=30)).isoformat()
    resign = client.post("/api/exits/resign", json={"reason": "Higher studies", "last_working_day": lwd}, headers=employee)
    assert resign.status_code == 201
    exit_id = resign.json()["id"]

    # second open request is not allowed
    again = client.post("/api/exits/resign", json={"reason": "Again please", "last_working_day": lwd}, headers=employee)
    assert again.status_code == 409

    approved = client.post(f"/api/exits/{exit_id}/approve", json={}, headers=hr)
    assert approved.status_code == 200
    assert client.get("/api/employees/4", headers=hr).json()["status"] == "notice_period"

    # checklist must be complete before closing
    assert client.post(f"/api/exits/{exit_id}/close", headers=hr).status_code == 400
    items = client.get("/api/employees/4/checklist?kind=exit", headers=hr).json()
    assert len(items) == 4
    for item in items:
        client.patch(f"/api/checklist-items/{item['id']}", json={"is_done": True}, headers=hr)

    closed = client.post(f"/api/exits/{exit_id}/close", headers=hr)
    assert closed.status_code == 200
    assert closed.json()["status"] == "completed"

    # exited employee can no longer log in, but the record is still there
    response = client.post("/api/auth/login", json={"email": "rahul.verma@employee.stpl", "password": PASSWORD})
    assert response.status_code == 403
    assert client.get("/api/employees/4", headers=hr).json()["status"] == "exited"


def test_upload_rejects_wrong_file_type(client, employee):
    files = {"file": ("notes.txt", b"hello", "text/plain")}
    response = client.post("/api/employees/4/documents", data={"doc_type": "other"}, files=files, headers=employee)
    assert response.status_code == 415


def test_upload_rejects_fake_pdf(client, employee):
    files = {"file": ("fake.pdf", b"not really a pdf", "application/pdf")}
    response = client.post("/api/employees/4/documents", data={"doc_type": "id_proof"}, files=files, headers=employee)
    assert response.status_code == 415


def test_upload_rejects_large_file(client, employee):
    big = b"%PDF" + b"0" * (5 * 1024 * 1024)
    files = {"file": ("big.pdf", big, "application/pdf")}
    response = client.post("/api/employees/4/documents", data={"doc_type": "id_proof"}, files=files, headers=employee)
    assert response.status_code == 413


def test_upload_and_download_pdf(client, employee):
    files = {"file": ("id.pdf", b"%PDF-1.4 test file", "application/pdf")}
    response = client.post("/api/employees/4/documents", data={"doc_type": "id_proof"}, files=files, headers=employee)
    assert response.status_code == 201
    doc_id = response.json()["id"]
    download = client.get(f"/api/documents/{doc_id}/download", headers=employee)
    assert download.status_code == 200
    assert download.content.startswith(b"%PDF")


def test_dashboards(client, hr, employee):
    hr_dash = client.get("/api/dashboard/hr", headers=hr).json()
    assert hr_dash["total_employees"] == 9
    assert hr_dash["open_onboardings"] == 1
    assert hr_dash["open_exits"] == 1

    my_dash = client.get("/api/dashboard/me", headers=employee).json()
    assert my_dash["employee"]["full_name"] == "Rahul Verma"
    assert my_dash["pending_onboarding_items"] == []


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"
