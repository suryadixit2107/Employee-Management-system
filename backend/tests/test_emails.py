"""Emails are queued in app.mailer.outbox (in docker they are delivered to mailpit)."""


def _texts(outbox):
    return [(m["To"], m["Subject"], m.get_body(("plain",)).get_content()) for m in outbox]


def test_new_hire_gets_welcome_email_with_temp_password(client, hr, outbox):
    response = client.post(
        "/api/employees",
        headers=hr,
        json={
            "full_name": "Meera Joshi",
            "email": "meera.joshi@employee.stpl",
            "department_id": 1,
            "designation": "Software Engineer",
            "date_of_joining": "2026-12-01",
        },
    )
    assert response.status_code == 201
    temp = response.json()["temp_password"]
    to, subject, text = _texts(outbox)[-1]
    assert to == "meera.joshi@employee.stpl"
    assert "Welcome" in subject
    assert temp in text and "EMP" in text


def test_forgot_password_emails_the_reset_link(client, outbox):
    link = client.post("/api/auth/forgot-password", json={"email": "rahul.verma@employee.stpl"}).json()["reset_link"]
    to, subject, text = _texts(outbox)[-1]
    assert to == "rahul.verma@employee.stpl"
    assert "Reset" in subject
    assert link in text


def test_no_email_for_unknown_address(client, outbox):
    client.post("/api/auth/forgot-password", json={"email": "nobody@employee.stpl"})
    assert outbox == []


def test_hr_password_reset_emails_temp_password(client, hr, outbox):
    rahul = client.get("/api/employees?q=Rahul", headers=hr).json()["items"][0]
    temp = client.post(f"/api/employees/{rahul['id']}/reset-password", headers=hr).json()["temp_password"]
    to, _, text = _texts(outbox)[-1]
    assert to == "rahul.verma@employee.stpl"
    assert temp in text


def test_emails_have_an_html_version(client, outbox):
    client.post("/api/auth/forgot-password", json={"email": "rahul.verma@employee.stpl"})
    html = outbox[-1].get_body(("html",)).get_content()
    assert "OJI" in html and "Reset password" in html
