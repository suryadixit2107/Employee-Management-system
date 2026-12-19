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
