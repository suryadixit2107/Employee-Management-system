"""Shared FastAPI dependencies: current user and role checks.

Role checks happen here, on the server, for every endpoint.
Hiding buttons in the UI is only for convenience.
"""
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.errors import AppError
from app.models import Employee, EmployeeStatus, Role, User
from app.security import decode_token

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise AppError(401, "Not logged in")
    payload = decode_token(creds.credentials, "access")
    if payload is None:
        raise AppError(401, "Session expired, please log in again")

    user = db.get(User, int(payload["sub"]))
    # check the account on every request, so a deactivated / exited user
    # is blocked straight away (not only when the token expires)
    if user is None or not user.is_active:
        raise AppError(401, "Account is disabled")
    if user.employee and user.employee.status == EmployeeStatus.EXITED.value:
        raise AppError(401, "Account is disabled")
    return user


def require_roles(*roles: Role):
    """Usage: user: User = Depends(require_roles(Role.ADMIN, Role.HR))"""
    allowed = {r.value for r in roles}

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed:
            raise AppError(403, "You do not have permission to do this")
        return user

    return checker


require_hr = require_roles(Role.ADMIN, Role.HR)
require_admin = require_roles(Role.ADMIN)


def is_hr(user: User) -> bool:
    return user.role in (Role.ADMIN.value, Role.HR.value)


def get_current_employee(user: User = Depends(get_current_user)) -> Employee:
    if user.employee is None:
        raise AppError(404, "No employee profile linked to this account")
    return user.employee
