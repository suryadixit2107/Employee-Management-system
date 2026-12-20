"""Password hashing (bcrypt) and JWT tokens."""
import hashlib
import secrets
import string
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.config import get_settings
from app.timeutils import now_local

settings = get_settings()
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), password_hash.encode())
    except ValueError:
        return False


def generate_temp_password(length: int = 10) -> str:
    """Random temporary password for new hires, e.g. 'Xk3pQ9aZ!m'."""
    alphabet = string.ascii_letters + string.digits
    body = "".join(secrets.choice(alphabet) for _ in range(length - 2))
    return body + secrets.choice("!@#$%") + secrets.choice(string.digits)


def _create_token(user_id: int, token_type: str, expires_in: timedelta, extra: dict | None = None) -> str:
    # tokens use real UTC timestamps (exp/iat are checked by PyJWT)
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "type": token_type, "iat": now, "exp": now + expires_in}
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def create_access_token(user_id: int, role: str) -> str:
    return _create_token(user_id, "access", timedelta(minutes=settings.access_token_minutes), {"role": role})


def create_refresh_token(user_id: int, token_version: int, remember: bool = True) -> str:
    return _create_token(
        user_id, "refresh", timedelta(days=settings.refresh_token_days), {"ver": token_version, "rem": remember}
    )


def password_fingerprint(password_hash: str) -> str:
    """Short fingerprint of the current password hash.

    Put inside a reset token: once the password changes the fingerprint no longer
    matches, so every reset link works only once.
    """
    return hashlib.sha256(password_hash.encode()).hexdigest()[:16]


def create_reset_token(user_id: int, password_hash: str) -> str:
    return _create_token(
        user_id, "reset", timedelta(minutes=settings.password_reset_minutes), {"pwf": password_fingerprint(password_hash)}
    )


def decode_token(token: str, expected_type: str) -> dict | None:
    """Return the payload, or None if the token is invalid / expired / wrong type."""
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        return None
    if payload.get("type") != expected_type:
        return None
    return payload


def lockout_until():
    return now_local() + timedelta(minutes=settings.lockout_minutes)
