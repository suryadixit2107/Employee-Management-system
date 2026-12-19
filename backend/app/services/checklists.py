"""Default checklist templates for onboarding and exit."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ChecklistItem, ChecklistKind

ONBOARDING_TEMPLATE = [
    "Documents submitted (ID proof, offer letter)",
    "Laptop issued",
    "Company email created",
    "Policy acknowledged",
    "Manager introduction done",
]

EXIT_TEMPLATE = [
    "Assets returned",
    "Access revoked",
    "Knowledge transfer done",
    "Final settlement noted",
]


def create_checklist(db: Session, employee_id: int, kind: ChecklistKind) -> None:
    template = ONBOARDING_TEMPLATE if kind == ChecklistKind.ONBOARDING else EXIT_TEMPLATE
    for position, title in enumerate(template):
        db.add(ChecklistItem(employee_id=employee_id, kind=kind.value, title=title, position=position))


def get_checklist(db: Session, employee_id: int, kind: ChecklistKind) -> list[ChecklistItem]:
    return list(
        db.scalars(
            select(ChecklistItem)
            .where(ChecklistItem.employee_id == employee_id, ChecklistItem.kind == kind.value)
            .order_by(ChecklistItem.position)
        )
    )


def is_complete(items: list[ChecklistItem]) -> bool:
    return len(items) > 0 and all(item.is_done for item in items)
