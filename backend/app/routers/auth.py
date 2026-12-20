import logging
import math

from fastapi import APIRouter, Cookie, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user
from app.errors import AppError
from app.models import EmployeeStatus, User
from app.schemas import (
    ChangePasswordIn,
    ForgotPasswordIn,
    ForgotPasswordOut,
    LoginIn,
    MeOut,
    MessageOut,
    ResetPasswordIn,
    ResetTokenInfo,
    TokenOut,
)
from app.security import (
    create_access_token,
    create_refresh_token,
    create_reset_token,
    decode_token,
    hash_password,
    lockout_until,
    password_fingerprint,
    verify_password,
)
from app.timeutils import now_local

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()
logger = logging.getLogger("ems.auth")

REFRESH_COOKIE = "ems_refresh"
FORGOT_MESSAGE = "If an account exists for this email, a password reset link has been sent to it."
INVALID_RESET_LINK = "This reset link is invalid or has expired. Please request a new one."


def _set_refresh_cookie(response: Response, user: User, remember: bool) -> None:
    # http-only: javascript cannot read it, so XSS cannot steal the refresh token.
    # Without "remember me" it is a session cookie: it is gone when the browser closes.
    response.set_cookie(
        key=REFRESH_COOKIE,
        value=create_refresh_token(user.id, user.token_version, remember),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path="/api/auth",
        max_age=settings.refresh_token_days * 24 * 3600 if remember else None,
    )


def _can_login(user: User) -> bool:
    if not user.is_active:
        return False
    if user.employee and user.employee.status == EmployeeStatus.EXITED.value:
        return False
    return True


def _token_response(response: Response, user: User, remember: bool) -> TokenOut:
    _set_refresh_cookie(response, user, remember)
    return TokenOut(access_token=create_access_token(user.id, user.role), user=MeOut.model_validate(user))


def _remember_from_cookie(cookie: str | None) -> bool:
    payload = decode_token(cookie, "refresh") if cookie else None
    return bool(payload.get("rem", True)) if payload else False


def _locked_message(user: User) -> str:
    minutes = max(1, math.ceil((user.locked_until - now_local()).total_seconds() / 60))
    unit = "minute" if minutes == 1 else "minutes"
    return (
        f"Too many failed attempts. Your account is locked for {minutes} more {unit}. "
        "You can also reset your password with 'Forgot password?'."
    )


def _mask_email(email: str) -> str:
    name, _, domain = email.partition("@")
    if len(name) <= 2:
        return f"{name[0]}***@{domain}"
    return f"{name[0]}***{name[-1]}@{domain}"


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, response: Response, db: Session = Depends(get_db)):
    from app.services.exits import close_due_exits

    close_due_exits(db)  # make sure people past their last working day are exited

    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None:
        raise AppError(401, "Invalid email or password")

    if user.locked_until and user.locked_until > now_local():
        raise AppError(423, _locked_message(user))

    if not verify_password(data.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.max_failed_logins:
            user.locked_until = lockout_until()
            user.failed_login_attempts = 0
            log_action(db, None, "account_locked", "user", user.id)
            db.commit()
            raise AppError(423, _locked_message(user))
        left = settings.max_failed_logins - user.failed_login_attempts
        db.commit()
        if left <= 2:
            attempt = "attempt" if left == 1 else "attempts"
            raise AppError(401, f"Invalid email or password. {left} {attempt} left before the account is locked.")
        raise AppError(401, "Invalid email or password")

    # password is right, but the account may still be blocked
    if not _can_login(user):
        raise AppError(403, "This account is disabled. Please contact HR.")

    user.failed_login_attempts = 0
    user.locked_until = None
    db.commit()
    return _token_response(response, user, data.remember_me)


@router.post("/refresh", response_model=TokenOut)
def refresh(response: Response, db: Session = Depends(get_db), ems_refresh: str | None = Cookie(default=None)):
    payload = decode_token(ems_refresh, "refresh") if ems_refresh else None
    if payload is None:
        raise AppError(401, "Not logged in")
    user = db.get(User, int(payload["sub"]))
    if user is None or payload.get("ver") != user.token_version or not _can_login(user):
        response.delete_cookie(REFRESH_COOKIE, path="/api/auth")
        raise AppError(401, "Session expired, please log in again")
    return _token_response(response, user, bool(payload.get("rem", True)))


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
    ems_refresh: str | None = Cookie(default=None),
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
    return _token_response(response, user, _remember_from_cookie(ems_refresh))


# ---------- forgot password ----------

@router.post("/forgot-password", response_model=ForgotPasswordOut)
def forgot_password(data: ForgotPasswordIn, db: Session = Depends(get_db)):
    """Always answers with the same message, so nobody can find out which emails exist.

    The link is a signed token that expires after PASSWORD_RESET_MINUTES and stops
    working as soon as the password is changed (so it can be used only once).
    """
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None or not _can_login(user):
        return ForgotPasswordOut(message=FORGOT_MESSAGE)

    token = create_reset_token(user.id, user.password_hash)
    link = f"{settings.app_base_url.rstrip('/')}/reset-password?token={token}"
    log_action(db, user, "password_reset_requested", "user", user.id)
    db.commit()
    # no mail server in this project: the "email" is written to the backend log
    logger.warning("Password reset link for %s (valid %s min): %s", user.email, settings.password_reset_minutes, link)

    return ForgotPasswordOut(message=FORGOT_MESSAGE, reset_link=link if settings.password_reset_show_link else None)


def _user_from_reset_token(db: Session, token: str) -> User:
    payload = decode_token(token, "reset")
    if payload is None:
        raise AppError(400, INVALID_RESET_LINK)
    user = db.get(User, int(payload["sub"]))
    if user is None or payload.get("pwf") != password_fingerprint(user.password_hash) or not _can_login(user):
        raise AppError(400, INVALID_RESET_LINK)
    return user


@router.get("/reset-password/validate", response_model=ResetTokenInfo)
def validate_reset_token(token: str = Query(min_length=10, max_length=2000), db: Session = Depends(get_db)):
    """Lets the reset page say 'link expired' before the user types a new password."""
    user = _user_from_reset_token(db, token)
    return ResetTokenInfo(email=_mask_email(user.email))


@router.post("/reset-password", response_model=MessageOut)
def reset_password(data: ResetPasswordIn, db: Session = Depends(get_db)):
    user = _user_from_reset_token(db, data.token)
    if verify_password(data.new_password, user.password_hash):
        raise AppError(400, "New password must be different from the current one")

    user.password_hash = hash_password(data.new_password)  # also makes the link unusable
    user.must_change_password = False
    user.failed_login_attempts = 0
    user.locked_until = None  # a successful reset also unlocks the account
    user.token_version += 1  # sign out every device
    log_action(db, user, "password_reset", "user", user.id)
    db.commit()
    return MessageOut(message="Your password has been reset. You can now sign in with your new password.")
