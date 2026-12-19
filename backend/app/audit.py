import json

from sqlalchemy.orm import Session

from app.models import AuditLog, User


def log_action(db: Session, actor: User | None, action: str, entity: str, entity_id: int | None, details: dict | None = None):
    """Add an audit log row. The caller commits the session."""
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            action=action,
            entity=entity,
            entity_id=entity_id,
            details=json.dumps(details, default=str) if details else None,
        )
    )
