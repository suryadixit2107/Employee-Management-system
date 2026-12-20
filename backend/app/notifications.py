"""The emails the app sends. Every function is called after db.commit()."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.mailer import link, send_email
from app.models import Employee, Role, User


def hr_emails(db: Session) -> list[str]:
    """Active HR users; admins if there is no HR user."""
    users = db.scalars(select(User).where(User.role == Role.HR.value, User.is_active.is_(True))).all()
    if not users:
        users = db.scalars(select(User).where(User.role == Role.ADMIN.value, User.is_active.is_(True))).all()
    return [u.email for u in users]


def first_name(emp: Employee) -> str:
    return emp.full_name.split(" ")[0]


# ---------- accounts ----------

def welcome(emp: Employee, temp_password: str) -> None:
    send_email(
        emp.user.email,
        "Welcome to OJI - your account is ready",
        [
            f"Pranam {first_name(emp)}, welcome to OJI!",
            f"Your employee ID is {emp.employee_code}. Sign in with your email {emp.user.email} "
            f"and this temporary password: {temp_password}",
            "You will be asked to set your own password when you sign in for the first time. "
            "Then you can see your onboarding checklist and upload your documents.",
        ],
        ("Sign in", link("/login")),
    )


def password_reset_link(user: User, reset_link: str) -> None:
    minutes = get_settings().password_reset_minutes
    send_email(
        user.email,
        "Reset your password",
        [
            "We received a request to reset the password of your OJI account.",
            f"The link below is valid for {minutes} minutes and can be used only once.",
            "If you did not ask for this, you can ignore this email: your password stays the same.",
        ],
        ("Reset password", reset_link),
    )


def temporary_password_by_hr(emp: Employee, temp_password: str) -> None:
    send_email(
        emp.user.email,
        "Your password was reset by HR",
        [
            f"Hi {first_name(emp)}, HR has reset your password.",
            f"Temporary password: {temp_password}",
            "You will be asked to set your own password when you sign in.",
        ],
        ("Sign in", link("/login")),
    )


# ---------- leave ----------

LEAVE_LABEL = {"casual": "Casual", "sick": "Sick", "earned": "Earned"}


def _leave_dates(leave) -> str:
    if leave.start_date == leave.end_date:
        return leave.start_date.strftime("%d %b %Y")
    return f"{leave.start_date.strftime('%d %b %Y')} to {leave.end_date.strftime('%d %b %Y')}"


def leave_applied(leave, approvers: list[str]) -> None:
    emp = leave.employee
    send_email(
        approvers,
        f"Leave request from {emp.full_name} ({LEAVE_LABEL[leave.leave_type]}, {leave.days} day(s))",
        [
            f"{emp.full_name} ({emp.employee_code}) has applied for {LEAVE_LABEL[leave.leave_type].lower()} leave.",
            f"Dates: {_leave_dates(leave)} - {leave.days} working day(s).",
            f"Reason: {leave.reason}",
        ],
        ("Review leave requests", link("/leave")),
    )


def leave_decided(leave) -> None:
    emp = leave.employee
    approved = leave.status == "approved"
    paragraphs = [
        f"Hi {first_name(emp)}, your {LEAVE_LABEL[leave.leave_type].lower()} leave for {_leave_dates(leave)} "
        f"has been {'approved' if approved else 'rejected'}.",
    ]
    if leave.decision_note:
        paragraphs.append(f"Note: {leave.decision_note}")
    send_email(
        emp.user.email,
        f"Your leave has been {'approved' if approved else 'rejected'}",
        paragraphs,
        ("View my leave", link("/my-leave")),
    )
