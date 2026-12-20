"""Request / response models (Pydantic). These also drive the Swagger docs."""
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------

class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    # false: the session ends when the browser is closed
    remember_me: bool = False


def _check_strength(value: str) -> str:
    if not any(c.isdigit() for c in value) or not any(c.isalpha() for c in value):
        raise ValueError("Password must contain at least one letter and one number")
    return value


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def strong_enough(cls, value: str) -> str:
        return _check_strength(value)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ForgotPasswordOut(BaseModel):
    message: str
    # only filled while PASSWORD_RESET_SHOW_LINK is on (demo without a mail server)
    reset_link: str | None = None


class ResetTokenInfo(BaseModel):
    email: str  # masked, e.g. r***a@employee.stpl


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=10, max_length=2000)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def strong_enough(cls, value: str) -> str:
        return _check_strength(value)


class MessageOut(BaseModel):
    message: str


class TempPasswordOut(BaseModel):
    temp_password: str  # shown once to HR


class EmployeeBrief(ORMModel):
    id: int
    employee_code: str
    full_name: str
    status: str
    designation: str


class MeOut(ORMModel):
    id: int
    email: str
    role: str
    must_change_password: bool
    is_manager: bool = False  # has direct reports: can approve their leave
    employee: EmployeeBrief | None = None


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: MeOut


# ---------- employees ----------

PHONE_PATTERN = r"^[0-9+\-\s]{7,20}$"


class DepartmentOut(ORMModel):
    id: int
    name: str


class EmployeeCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    address: str | None = Field(default=None, max_length=500)
    department_id: int
    designation: str = Field(min_length=2, max_length=100)
    manager_id: int | None = None
    date_of_joining: date
    role: str = Field(default="employee", pattern="^(admin|hr|employee)$")


class EmployeeUpdate(BaseModel):
    """HR / Admin edit. Every field is optional; only sent fields change."""

    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    address: str | None = Field(default=None, max_length=500)
    department_id: int | None = None
    designation: str | None = Field(default=None, min_length=2, max_length=100)
    manager_id: int | None = None
    date_of_joining: date | None = None
    role: str | None = Field(default=None, pattern="^(admin|hr|employee)$")


class SelfUpdate(BaseModel):
    """What an employee may change on their own profile."""

    phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    address: str | None = Field(default=None, max_length=500)


class EmployeeOut(BaseModel):
    id: int
    employee_code: str
    full_name: str
    email: str
    phone: str | None
    address: str | None
    department_id: int | None
    department_name: str | None
    designation: str
    manager_id: int | None
    manager_name: str | None
    date_of_joining: date
    status: str
    role: str
    is_active: bool


class EmployeeCreatedOut(BaseModel):
    employee: EmployeeOut
    temp_password: str  # shown once to HR so they can share it with the new hire


class EmployeePage(BaseModel):
    items: list[EmployeeOut]
    total: int
    page: int
    page_size: int


class EmployeeOption(ORMModel):
    id: int
    employee_code: str
    full_name: str


# ---------- onboarding / checklists / documents ----------

class ChecklistItemOut(ORMModel):
    id: int
    kind: str
    title: str
    is_done: bool
    done_at: datetime | None


class ChecklistToggle(BaseModel):
    is_done: bool


class OnboardingRow(BaseModel):
    employee: EmployeeOut
    done: int
    total: int


class DocumentOut(ORMModel):
    id: int
    doc_type: str
    original_name: str
    content_type: str
    size_bytes: int
    uploaded_at: datetime


# ---------- attendance ----------

class AttendanceDay(BaseModel):
    work_date: date
    check_in: datetime | None = None
    check_out: datetime | None = None
    total_hours: float | None = None
    status: str
    is_corrected: bool = False


class MonthAttendance(BaseModel):
    month: str
    days: list[AttendanceDay]
    summary: dict[str, int]


class AttendanceReportRow(AttendanceDay):
    employee_id: int
    employee_code: str
    full_name: str
    department_name: str | None


class AttendanceCorrection(BaseModel):
    employee_id: int
    work_date: date
    check_in: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$", description="HH:MM")
    check_out: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    reason: str = Field(min_length=5, max_length=500)


# ---------- leave ----------

class LeaveApply(BaseModel):
    leave_type: str = Field(pattern="^(casual|sick|earned)$")
    start_date: date
    end_date: date
    reason: str = Field(min_length=3, max_length=500)


class LeaveDecision(BaseModel):
    note: str | None = Field(default=None, max_length=500)


class LeaveOut(BaseModel):
    id: int
    employee_id: int
    employee_code: str
    full_name: str
    department_name: str | None
    leave_type: str
    start_date: date
    end_date: date
    days: int
    reason: str
    status: str
    decided_by_name: str | None
    decided_at: datetime | None
    decision_note: str | None
    created_at: datetime
    can_decide: bool = False  # for the current user


class LeaveBalance(BaseModel):
    leave_type: str
    quota: int
    used: int
    pending: int
    available: int


class MyLeaves(BaseModel):
    year: int
    balances: list[LeaveBalance]
    requests: list[LeaveOut]


# ---------- exits ----------

class ResignIn(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)
    last_working_day: date


class HRExitIn(ResignIn):
    employee_id: int


class ExitDecision(BaseModel):
    hr_note: str | None = Field(default=None, max_length=1000)
    last_working_day: date | None = None  # HR may change the date when approving


class ExitOut(BaseModel):
    id: int
    employee_id: int
    employee_code: str
    full_name: str
    initiated_by: str
    reason: str
    last_working_day: date
    status: str
    hr_note: str | None
    created_at: datetime
    approved_at: datetime | None
    closed_at: datetime | None
    checklist_done: int
    checklist_total: int


# ---------- dashboard / audit ----------

class EmployeeDashboard(BaseModel):
    employee: EmployeeOut
    today: AttendanceDay
    month_summary: dict[str, int]
    pending_onboarding_items: list[str]
    open_exit: ExitOut | None


class CountItem(BaseModel):
    label: str
    count: int


class TrendDay(BaseModel):
    work_date: date
    present: int
    late: int
    half_day: int
    on_leave: int
    absent: int


class HRDashboard(BaseModel):
    total_employees: int
    headcount_by_status: list[CountItem]
    headcount_by_department: list[CountItem]
    today_present: int
    today_late: int
    today_absent: int
    today_on_leave: int
    open_onboardings: int
    open_exits: int
    pending_leaves: int
    attendance_trend: list[TrendDay] = []


class AuditLogOut(BaseModel):
    id: int
    actor_email: str | None
    action: str
    entity: str
    entity_id: int | None
    details: str | None
    created_at: datetime


class AuditPage(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int
