"""Seed data so the reviewer can log in straight away.

Runs on every container start, but only inserts data when the users table is
empty. So `docker compose down -v && docker compose up` gives a fresh copy.

Run manually with:  python -m app.seed
"""
import random
from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import (
    Attendance,
    ChecklistItem,
    ChecklistKind,
    Department,
    Employee,
    EmployeeStatus,
    ExitRequest,
    ExitStatus,
    User,
)
from app.security import hash_password
from app.services.attendance_rules import calculate_hours, is_weekend
from app.services.checklists import create_checklist
from app.timeutils import now_local, today_local

DEPARTMENTS = ["Engineering", "Human Resources", "Sales"]

# email, name, role, department, designation, manager email, days since joining, status
PEOPLE = [
    ("admin@employee.stpl", "Aarav Kapoor", "admin", "Human Resources", "System Administrator", None, 400, "active"),
    ("hr@employee.stpl", "Priya Sharma", "hr", "Human Resources", "HR Manager", "admin@employee.stpl", 380, "active"),
    ("ananya.iyer@employee.stpl", "Ananya Iyer", "employee", "Engineering", "Engineering Lead", "admin@employee.stpl", 300, "active"),
    ("rahul.verma@employee.stpl", "Rahul Verma", "employee", "Engineering", "Software Engineer", "ananya.iyer@employee.stpl", 200, "active"),
    ("karan.mehta@employee.stpl", "Karan Mehta", "employee", "Engineering", "DevOps Engineer", "ananya.iyer@employee.stpl", 150, "active"),
    ("sneha.patel@employee.stpl", "Sneha Patel", "employee", "Sales", "Sales Manager", "hr@employee.stpl", 250, "active"),
    ("vikram.singh@employee.stpl", "Vikram Singh", "employee", "Sales", "Sales Executive", "sneha.patel@employee.stpl", 120, "active"),
    ("arjun.nair@employee.stpl", "Arjun Nair", "employee", "Engineering", "QA Engineer", "ananya.iyer@employee.stpl", 180, "notice_period"),
    ("neha.gupta@employee.stpl", "Neha Gupta", "employee", "Sales", "Sales Executive", "sneha.patel@employee.stpl", 2, "onboarding"),
]

PHONES = ["98100 11111", "98100 22222", "98100 33333", "98100 44444", "98100 55555",
          "98100 66666", "98100 77777", "98100 88888", "98100 99999"]


def seed_attendance(db: Session, emp: Employee, rng: random.Random, days: int = 35) -> None:
    """About a month of history: mostly present, some late, a few half days and absences.
    Today is left empty so you can try check-in yourself."""
    today = today_local()
    for offset in range(days, 0, -1):
        day = today - timedelta(days=offset)
        if day < emp.date_of_joining or is_weekend(day):
            continue
        roll = rng.random()
        if roll < 0.08:
            continue  # absent
        start = datetime.combine(day, time(9, 0)) + timedelta(minutes=rng.randint(0, 25))
        if roll < 0.20:
            start = datetime.combine(day, time(9, 35)) + timedelta(minutes=rng.randint(0, 40))  # late
        if roll > 0.94:
            end = start + timedelta(hours=3, minutes=rng.randint(0, 50))  # half day
        else:
            end = start + timedelta(hours=8, minutes=rng.randint(0, 90))
        db.add(Attendance(employee_id=emp.id, work_date=day, check_in=start, check_out=end,
                          total_hours=calculate_hours(start, end)))


def run() -> None:
    settings = get_settings()
    with SessionLocal() as db:
        if db.scalar(select(User).limit(1)):
            print("Seed: data already present, skipping")
            return

        departments = {name: Department(name=name) for name in DEPARTMENTS}
        db.add_all(departments.values())
        db.flush()

        password_hash = hash_password(settings.seed_password)
        today = today_local()
        rng = random.Random(42)  # fixed seed so the data is the same every time
        employees: dict[str, Employee] = {}

        for i, (email, name, role, dept, title, manager, joined_days_ago, status) in enumerate(PEOPLE):
            user = User(email=email, password_hash=password_hash, role=role, must_change_password=False)
            db.add(user)
            db.flush()
            emp = Employee(
                employee_code=f"EMP{i + 1:04d}",
                user_id=user.id,
                full_name=name,
                phone=PHONES[i],
                address=f"{rng.randint(1, 200)}, MG Road, Bengaluru",
                department_id=departments[dept].id,
                designation=title,
                manager_id=employees[manager].id if manager else None,
                date_of_joining=today - timedelta(days=joined_days_ago),
                status=status,
            )
            db.add(emp)
            db.flush()
            employees[email] = emp

            create_checklist(db, emp.id, ChecklistKind.ONBOARDING)
            db.flush()
            onboarding_items = db.scalars(
                select(ChecklistItem).where(ChecklistItem.employee_id == emp.id).order_by(ChecklistItem.position)
            ).all()
            done_count = 2 if status == EmployeeStatus.ONBOARDING.value else len(onboarding_items)
            for item in onboarding_items[:done_count]:
                item.is_done = True
                item.done_at = now_local()

            seed_attendance(db, emp, rng)

        # Arjun has resigned and HR approved it -> notice period with an exit checklist
        arjun = employees["arjun.nair@employee.stpl"]
        db.add(ExitRequest(
            employee_id=arjun.id,
            initiated_by="employee",
            reason="Relocating to another city",
            last_working_day=today + timedelta(days=14),
            status=ExitStatus.APPROVED.value,
            approved_by_id=employees["hr@employee.stpl"].user_id,
            approved_at=now_local(),
        ))
        create_checklist(db, arjun.id, ChecklistKind.EXIT)
        db.flush()
        first_exit_item = db.scalar(
            select(ChecklistItem).where(ChecklistItem.employee_id == arjun.id, ChecklistItem.kind == "exit")
            .order_by(ChecklistItem.position)
        )
        first_exit_item.is_done = True
        first_exit_item.done_at = now_local()

        db.commit()
        print(f"Seed: created {len(PEOPLE)} users in {len(DEPARTMENTS)} departments")


if __name__ == "__main__":
    run()
