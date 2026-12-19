"""Role checks must happen on the server for every endpoint."""
import pytest

HR_ONLY_ENDPOINTS = [
    ("get", "/api/employees"),
    ("get", "/api/employees/options"),
    ("post", "/api/employees"),
    ("patch", "/api/employees/5"),
    ("post", "/api/employees/5/deactivate"),
    ("get", "/api/onboarding"),
    ("patch", "/api/checklist-items/1"),
    ("post", "/api/employees/9/activate"),
    ("get", "/api/attendance/report"),
    ("put", "/api/attendance/correct"),
    ("get", "/api/attendance/export?month=2026-12"),
    ("post", "/api/exits"),
    ("post", "/api/exits/1/approve"),
    ("post", "/api/exits/1/close"),
    ("get", "/api/dashboard/hr"),
    ("get", "/api/audit-logs"),
]


@pytest.mark.parametrize("method,url", HR_ONLY_ENDPOINTS)
def test_employee_gets_403_on_hr_endpoints(client, employee, method, url):
    response = client.request(method.upper(), url, headers=employee, json={})
    assert response.status_code == 403


@pytest.mark.parametrize("method,url", HR_ONLY_ENDPOINTS)
def test_no_token_gets_401(client, method, url):
    response = client.request(method.upper(), url, json={})
    assert response.status_code == 401


def test_employee_cannot_view_other_profile(client, employee):
    assert client.get("/api/employees/5", headers=employee).status_code == 403


def test_employee_can_view_own_profile(client, employee):
    assert client.get("/api/employees/4", headers=employee).status_code == 200


def test_employee_cannot_see_other_checklist_or_documents(client, employee):
    assert client.get("/api/employees/9/checklist", headers=employee).status_code == 403
    assert client.get("/api/employees/9/documents", headers=employee).status_code == 403


def test_employee_can_only_edit_phone_and_address(client, employee):
    response = client.patch(
        "/api/employees/me",
        json={"phone": "99999 00000", "designation": "CEO", "full_name": "Hacker"},
        headers=employee,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["phone"] == "99999 00000"
    assert body["designation"] == "Software Engineer"
    assert body["full_name"] == "Rahul Verma"


def test_hr_cannot_create_admin(client, hr):
    response = client.post(
        "/api/employees",
        json={
            "full_name": "New Admin",
            "email": "new.admin@employee.stpl",
            "department_id": 1,
            "designation": "Admin",
            "date_of_joining": "2026-12-01",
            "role": "admin",
        },
        headers=hr,
    )
    assert response.status_code == 403


def test_hr_cannot_change_roles_but_admin_can(client, hr, admin):
    assert client.patch("/api/employees/4", json={"role": "hr"}, headers=hr).status_code == 403
    response = client.patch("/api/employees/4", json={"role": "hr"}, headers=admin)
    assert response.status_code == 200
    assert response.json()["role"] == "hr"


def test_hr_can_list_employees(client, hr):
    response = client.get("/api/employees", headers=hr)
    assert response.status_code == 200
    assert response.json()["total"] == 9
