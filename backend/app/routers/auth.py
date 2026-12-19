from fastapi import APIRouter, Cookie, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user
from app.errors import AppError
from app.models import EmployeeStatus, User
from app.schemas import ChangePasswordIn, LoginIn, MeOut, TokenOut
from app.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    lockout_until,
    verify_password,
)
from app.timeutils import now_local

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()

REFRESH_COOKIE = "ems_refresh"


def _set_refresh_cookie(response: Response, user: User) -> None:
    # http-only: javascript cannot read it, so XSS cannot steal the refresh token
    response.set_cookie(
        key=REFRESH_COOKIE,
        value=create_refresh_token(user.id, user.token_version),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path="/api/auth",
        max_age=settings.refresh_token_days * 24 * 3600,
    )


def _can_login(user: User) -> bool:
    if not user.is_active:
        return False
    if user.employee and user.employee.status == EmployeeStatus.EXITED.value:
        return False
    return True


def _token_response(response: Response, user: User) -> TokenOut:
    _set_refresh_cookie(response, user)
    return TokenOut(access_token=create_access_token(user.id, user.role), user=MeOut.model_validate(user))


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, response: Response, db: Session = Depends(get_db)):
    from app.services.exits import close_due_exits

    close_due_exits(db)  # make sure people past their last working day are exited

    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None:
        raise AppError(401, "Invalid email or password")

    now = now_local()
    if user.locked_until and user.locked_until > now:
        raise AppError(423, "Too many failed attempts. Account locked, try again later.")

    if not verify_password(data.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.max_failed_logins:
            user.locked_until = lockout_until()
            user.failed_login_attempts = 0
            log_action(db, None, "account_locked", "user", user.id)
            db.commit()
            raise AppError(423, "Too many failed attempts. Account locked, try again later.")
        db.commit()
        raise AppError(401, "Invalid email or password")

    # password is right, but the account may still be blocked
    if not _can_login(user):
        raise AppError(403, "This account is disabled. Please contact HR.")

    user.failed_login_attempts = 0
    user.locked_until = None
    db.commit()
    return _token_response(response, user)


@router.post("/refresh", response_model=TokenOut)
def refresh(response: Response, db: Session = Depends(get_db), ems_refresh: str | None = Cookie(default=None)):
    payload = decode_token(ems_refresh, "refresh") if ems_refresh else None
    if payload is None:
        raise AppError(401, "Not logged in")
    user = db.get(User, int(payload["sub"]))
    if user is None or payload.get("ver") != user.token_version or not _can_login(user):
        response.delete_cookie(REFRESH_COOKIE, path="/api/auth")
        raise AppError(401, "Session expired, please log in again")
    return _token_response(response, user)


@router.post("/logout", status_code=204)
def logout(response: Response, db: Session = Depends(get_db), ems_refresh: str | None = Cookie(default=None)):
    payload = decode_token(ems_refresh, "refresh") if ems_refresh else None
    if payload:
        user = db.get(User, int(payload["sub"]))
        if user:
            user.token_version += 1  # invalidates all refresh tokens of this user
            db.commit()
    response.delete_cookie(REFRESH_COOKIE, path="/api/auth")
    response.status_code = 204
    return response


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password", response_model=TokenOut)
def change_password(
    data: ChangePasswordIn,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(data.current_password, user.password_hash):
        raise AppError(400, "Current password is wrong")
    if data.current_password == data.new_password:
        raise AppError(400, "New password must be different from the current one")

    user.password_hash = hash_password(data.new_password)
    user.must_change_password = False
    user.token_version += 1  # log out other devices
    log_action(db, user, "password_changed", "user", user.id)
    db.commit()
    return _token_response(response, user)
