from tests.conftest import PASSWORD, login


def test_login_success_returns_token_and_sets_cookie(client):
    response = client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": PASSWORD})
    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["user"]["role"] == "hr"
    assert "ems_refresh" in response.cookies


def test_wrong_password_gives_consistent_error(client):
    response = client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": "wrong"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"


def test_account_locks_after_five_failed_attempts(client):
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": "wrong"})
    response = client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": PASSWORD})
    assert response.status_code == 423


def test_refresh_gives_new_access_token(client):
    login(client, "hr@employee.stpl")
    response = client.post("/api/auth/refresh")
    assert response.status_code == 200
    assert response.json()["access_token"]


def test_logout_invalidates_refresh_token(client):
    login(client, "hr@employee.stpl")
    old_cookie = client.cookies.get("ems_refresh")
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("ems_refresh", old_cookie, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401


def test_change_password(client, employee):
    response = client.post(
        "/api/auth/change-password",
        json={"current_password": PASSWORD, "new_password": "NewPass123"},
        headers=employee,
    )
    assert response.status_code == 200
    login(client, "rahul.verma@employee.stpl", "NewPass123")


def test_change_password_rejects_weak_password(client, employee):
    response = client.post(
        "/api/auth/change-password",
        json={"current_password": PASSWORD, "new_password": "short"},
        headers=employee,
    )
    assert response.status_code == 422


def test_deactivated_employee_cannot_login(client, hr):
    client.post("/api/employees/4/deactivate", headers=hr)
    response = client.post("/api/auth/login", json={"email": "rahul.verma@employee.stpl", "password": PASSWORD})
    assert response.status_code == 403


def test_deactivated_employee_token_stops_working(client, hr, employee):
    client.post("/api/employees/4/deactivate", headers=hr)
    assert client.get("/api/auth/me", headers=employee).status_code == 401


# ---------- remember me ----------

def test_login_without_remember_me_sets_session_cookie(client):
    response = client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": PASSWORD})
    cookie = response.headers["set-cookie"].lower()
    assert "max-age" not in cookie and "expires" not in cookie


def test_login_with_remember_me_sets_persistent_cookie(client):
    response = client.post(
        "/api/auth/login", json={"email": "hr@employee.stpl", "password": PASSWORD, "remember_me": True}
    )
    assert "max-age" in response.headers["set-cookie"].lower()
    # refreshing keeps the same choice
    refreshed = client.post("/api/auth/refresh")
    assert "max-age" in refreshed.headers["set-cookie"].lower()


def test_warning_before_lockout_and_minutes_in_lock_message(client):
    for _ in range(3):
        client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": "wrong"})
    fourth = client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": "wrong"})
    assert "1 attempt left" in fourth.json()["error"]["message"]
    fifth = client.post("/api/auth/login", json={"email": "hr@employee.stpl", "password": "wrong"})
    assert fifth.status_code == 423
    assert "15 more minutes" in fifth.json()["error"]["message"]


# ---------- forgot / reset password ----------

def _reset_token(client, email="rahul.verma@employee.stpl") -> str:
    response = client.post("/api/auth/forgot-password", json={"email": email})
    assert response.status_code == 200
    link = response.json()["reset_link"]
    assert link.startswith("http://employee.stpl/reset-password?token=")
    return link.split("token=", 1)[1]


def test_forgot_password_same_answer_for_unknown_email(client):
    known = client.post("/api/auth/forgot-password", json={"email": "rahul.verma@employee.stpl"}).json()
    unknown = client.post("/api/auth/forgot-password", json={"email": "nobody@employee.stpl"}).json()
    assert known["message"] == unknown["message"]
    assert unknown["reset_link"] is None


def test_validate_reset_token_returns_masked_email(client):
    token = _reset_token(client)
    response = client.get("/api/auth/reset-password/validate", params={"token": token})
    assert response.status_code == 200
    assert response.json()["email"] == "r***a@employee.stpl"


def test_reset_password_flow_and_link_works_only_once(client):
    token = _reset_token(client)
    response = client.post("/api/auth/reset-password", json={"token": token, "new_password": "BrandNew@2027"})
    assert response.status_code == 200
    # old password no longer works, new one does
    old = client.post("/api/auth/login", json={"email": "rahul.verma@employee.stpl", "password": PASSWORD})
    assert old.status_code == 401
    login(client, "rahul.verma@employee.stpl", "BrandNew@2027")
    # same link again: rejected
    again = client.post("/api/auth/reset-password", json={"token": token, "new_password": "Another@2028"})
    assert again.status_code == 400
    assert client.get("/api/auth/reset-password/validate", params={"token": token}).status_code == 400


def test_reset_password_unlocks_account(client):
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "rahul.verma@employee.stpl", "password": "wrong"})
    token = _reset_token(client)
    client.post("/api/auth/reset-password", json={"token": token, "new_password": "BrandNew@2027"})
    login(client, "rahul.verma@employee.stpl", "BrandNew@2027")


def test_reset_password_rejects_bad_token_and_weak_password(client):
    bad = client.post("/api/auth/reset-password", json={"token": "not-a-real-token", "new_password": "BrandNew@2027"})
    assert bad.status_code == 400
    token = _reset_token(client)
    weak = client.post("/api/auth/reset-password", json={"token": token, "new_password": "abcdefgh"})
    assert weak.status_code == 422


def test_access_token_cannot_be_used_as_reset_token(client):
    access = login(client, "rahul.verma@employee.stpl")["Authorization"].split()[1]
    response = client.post("/api/auth/reset-password", json={"token": access, "new_password": "BrandNew@2027"})
    assert response.status_code == 400


def test_no_reset_link_for_deactivated_account(client, hr):
    rahul = client.get("/api/employees?q=Rahul", headers=hr).json()["items"][0]
    client.post(f"/api/employees/{rahul['id']}/deactivate", headers=hr)
    response = client.post("/api/auth/forgot-password", json={"email": "rahul.verma@employee.stpl"})
    assert response.json()["reset_link"] is None


# ---------- HR reset ----------

def test_hr_resets_employee_password(client, hr):
    rahul = client.get("/api/employees?q=Rahul", headers=hr).json()["items"][0]
    response = client.post(f"/api/employees/{rahul['id']}/reset-password", headers=hr)
    assert response.status_code == 200
    temp = response.json()["temp_password"]
    body = client.post("/api/auth/login", json={"email": "rahul.verma@employee.stpl", "password": temp}).json()
    assert body["user"]["must_change_password"] is True


def test_hr_cannot_reset_admin_password_but_admin_can(client, hr, admin):
    aarav = client.get("/api/employees?q=Aarav", headers=hr).json()["items"][0]
    assert client.post(f"/api/employees/{aarav['id']}/reset-password", headers=hr).status_code == 403
    priya = client.get("/api/employees?q=Priya", headers=admin).json()["items"][0]
    assert client.post(f"/api/employees/{priya['id']}/reset-password", headers=admin).status_code == 200


def test_employee_cannot_use_hr_reset(client, employee, hr):
    ananya = client.get("/api/employees?q=Ananya", headers=hr).json()["items"][0]
    assert client.post(f"/api/employees/{ananya['id']}/reset-password", headers=employee).status_code == 403
