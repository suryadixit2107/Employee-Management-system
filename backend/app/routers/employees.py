import secrets

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import notifications
from app.audit import log_action
from app.database import get_db
from app.deps import get_current_employee, get_current_user, is_hr, require_hr
from app.errors import AppError
from app.models import ChecklistKind, Department, Employee, EmployeeStatus, Role, User
from app.schemas import (
    DepartmentOut,
    EmployeeCreate,
    EmployeeCreatedOut,
    EmployeeOption,
    EmployeeOut,
    EmployeePage,
    EmployeeUpdate,
    SelfUpdate,
    TempPasswordOut,
)
from app.security import generate_temp_password, hash_password
from app.services.checklists import create_checklist

router = APIRouter(prefix="/api", tags=["employees"])


def to_out(emp: Employee) -> EmployeeOut:
    return EmployeeOut(
        id=emp.id,
        employee_code=emp.employee_code,
        full_name=emp.full_name,
        email=emp.user.email,
        phone=emp.phone,
        address=emp.address,
        department_id=emp.department_id,
        department_name=emp.department.name if emp.department else None,
        designation=emp.designation,
        manager_id=emp.manager_id,
        manager_name=emp.manager.full_name if emp.manager else None,
        date_of_joining=emp.date_of_joining,
        status=emp.status,
        role=emp.user.role,
        is_active=emp.user.is_active,
    )


def get_employee_or_404(db: Session, employee_id: int) -> Employee:
    emp = db.get(Employee, employee_id)
    if emp is None:
        raise AppError(404, "Employee not found")
    return emp


def _check_department(db: Session, department_id: int | None) -> None:
    if department_id is not None and db.get(Department, department_id) is None:
        raise AppError(400, "Department does not exist")


def _check_manager(db: Session, manager_id: int | None, employee_id: int | None = None) -> None:
    if manager_id is None:
        return
    if manager_id == employee_id:
        raise AppError(400, "An employee cannot be their own manager")
    if db.get(Employee, manager_id) is None:
        raise AppError(400, "Manager does not exist")


def _email_taken(db: Session, email: str, exclude_user_id: int | None = None) -> bool:
    query = select(User).where(User.email == email.lower())
    if exclude_user_id:
        query = query.where(User.id != exclude_user_id)
    return db.scalar(query) is not None


# ---------- lookups ----------

@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return db.scalars(select(Department).order_by(Department.name)).all()


@router.get("/employees/options", response_model=list[EmployeeOption])
def employee_options(db: Session = Depends(get_db), _: User = Depends(require_hr)):
    """Small list used for the 'manager' dropdown."""
    query = (
        select(Employee)
        .where(Employee.status != EmployeeStatus.EXITED.value)
        .order_by(Employee.full_name)
    )
    return db.scalars(query).all()


# ---------- own profile (any logged-in user) ----------

@router.get("/employees/me", response_model=EmployeeOut)
def my_profile(emp: Employee = Depends(get_current_employee)):
    return to_out(emp)


@router.patch("/employees/me", response_model=EmployeeOut)
def update_my_profile(
    data: SelfUpdate,
    emp: Employee = Depends(get_current_employee),
    db: Session = Depends(get_db),
):
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(emp, field, value)
    db.commit()
    return to_out(emp)


# ---------- HR / Admin ----------

@router.get("/employees", response_model=EmployeePage)
def list_employees(
    q: str | None = Query(default=None, description="Search by name or employee ID"),
    department_id: int | None = None,
    status: EmployeeStatus | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_hr),
):
    query = select(Employee)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(or_(Employee.full_name.ilike(pattern), Employee.employee_code.ilike(pattern)))
    if department_id:
        query = query.where(Employee.department_id == department_id)
    if status:
        query = query.where(Employee.status == status.value)

    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(
        query.order_by(Employee.employee_code).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return EmployeePage(items=[to_out(e) for e in rows], total=total, page=page, page_size=page_size)


@router.post("/employees", response_model=EmployeeCreatedOut, status_code=201)
def create_employee(data: EmployeeCreate, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    if data.role != Role.EMPLOYEE.value and actor.role != Role.ADMIN.value:
        raise AppError(403, "Only an admin can create HR or admin accounts")
    if _email_taken(db, data.email):
        raise AppError(409, "An account with this email already exists")
    _check_department(db, data.department_id)
    _check_manager(db, data.manager_id)

    temp_password = generate_temp_password()
    user = User(
        email=data.email.lower(),
        password_hash=hash_password(temp_password),
        role=data.role,
        must_change_password=True,
    )
    db.add(user)
    db.flush()  # get user.id

    emp = Employee(
        employee_code=f"TMP-{secrets.token_hex(4)}",
        user_id=user.id,
        full_name=data.full_name.strip(),
        phone=data.phone,
        address=data.address,
        department_id=data.department_id,
        designation=data.designation.strip(),
        manager_id=data.manager_id,
        date_of_joining=data.date_of_joining,
        status=EmployeeStatus.ONBOARDING.value,  # every new hire starts in onboarding
    )
    db.add(emp)
    db.flush()
    emp.employee_code = f"EMP{emp.id:04d}"

    create_checklist(db, emp.id, ChecklistKind.ONBOARDING)
    log_action(db, actor, "employee_created", "employee", emp.id, {"code": emp.employee_code})
    db.commit()
    db.refresh(emp)
    notifications.welcome(emp, temp_password)
    return EmployeeCreatedOut(employee=to_out(emp), temp_password=temp_password)


@router.get("/employees/{employee_id}", response_model=EmployeeOut)
def get_employee(employee_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    emp = get_employee_or_404(db, employee_id)
    # employees may only open their own record
    if not is_hr(user) and emp.user_id != user.id:
        raise AppError(403, "You can only view your own profile")
    return to_out(emp)


@router.patch("/employees/{employee_id}", response_model=EmployeeOut)
def update_employee(
    employee_id: int,
    data: EmployeeUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_hr),
):
    emp = get_employee_or_404(db, employee_id)
    changes = data.model_dump(exclude_unset=True)

    if "email" in changes:
        if _email_taken(db, changes["email"], exclude_user_id=emp.user_id):
            raise AppError(409, "An account with this email already exists")
        emp.user.email = changes.pop("email").lower()
    if "role" in changes:
        new_role = changes.pop("role")
        if new_role != emp.user.role:
            if actor.role != Role.ADMIN.value:
                raise AppError(403, "Only an admin can change roles")
            log_action(db, actor, "role_changed", "user", emp.user_id, {"from": emp.user.role, "to": new_role})
            emp.user.role = new_role
    if "department_id" in changes:
        _check_department(db, changes["department_id"])
    if "manager_id" in changes:
        _check_manager(db, changes["manager_id"], emp.id)

    for field, value in changes.items():
        setattr(emp, field, value)

    log_action(db, actor, "employee_updated", "employee", emp.id, {"fields": list(data.model_dump(exclude_unset=True))})
    db.commit()
    db.refresh(emp)
    return to_out(emp)


@router.post("/employees/{employee_id}/deactivate", response_model=EmployeeOut)
def deactivate_employee(employee_id: int, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    """Blocks login. The record itself is never deleted."""
    emp = get_employee_or_404(db, employee_id)
    if emp.user_id == actor.id:
        raise AppError(400, "You cannot deactivate your own account")
    emp.user.is_active = False
    emp.user.token_version += 1
    log_action(db, actor, "account_deactivated", "employee", emp.id)
    db.commit()
    return to_out(emp)


@router.post("/employees/{employee_id}/reactivate", response_model=EmployeeOut)
def reactivate_employee(employee_id: int, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    emp = get_employee_or_404(db, employee_id)
    if emp.status == EmployeeStatus.EXITED.value:
        raise AppError(400, "Exited employees cannot be reactivated")
    emp.user.is_active = True
    emp.user.locked_until = None
    log_action(db, actor, "account_reactivated", "employee", emp.id)
    db.commit()
    return to_out(emp)


@router.post("/employees/{employee_id}/reset-password", response_model=TempPasswordOut)
def reset_employee_password(employee_id: int, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    """For someone who cannot use 'Forgot password': HR gives them a new temporary password.

    The employee must change it at the next login. Only an Admin may reset an HR / Admin account.
    """
    emp = get_employee_or_404(db, employee_id)
    if emp.user_id == actor.id:
        raise AppError(400, "Use 'Change password' to change your own password")
    if emp.user.role != Role.EMPLOYEE.value and actor.role != Role.ADMIN.value:
        raise AppError(403, "Only an admin can reset the password of an HR or admin account")
    if emp.status == EmployeeStatus.EXITED.value:
        raise AppError(400, "Exited employees cannot log in")

    temp_password = generate_temp_password()
    emp.user.password_hash = hash_password(temp_password)
    emp.user.must_change_password = True
    emp.user.failed_login_attempts = 0
    emp.user.locked_until = None
    emp.user.token_version += 1  # sign out every device
    log_action(db, actor, "password_reset_by_hr", "employee", emp.id)
    db.commit()
    notifications.temporary_password_by_hr(emp, temp_password)
    return TempPasswordOut(temp_password=temp_password)
