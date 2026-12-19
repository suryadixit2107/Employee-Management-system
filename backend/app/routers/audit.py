from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_hr
from app.models import AuditLog, User
from app.schemas import AuditLogOut, AuditPage

router = APIRouter(prefix="/api/audit-logs", tags=["audit"])


@router.get("", response_model=AuditPage)
def list_audit_logs(
    action: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(require_hr),
):
    """Read-only. There is no endpoint to edit or delete audit logs."""
    query = select(AuditLog)
    if action:
        query = query.where(AuditLog.action == action)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(AuditLog.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    items = [
        AuditLogOut(
            id=r.id,
            actor_email=r.actor.email if r.actor else "system",
            action=r.action,
            entity=r.entity,
            entity_id=r.entity_id,
            details=r.details,
            created_at=r.created_at,
        )
        for r in rows
    ]
    return AuditPage(items=items, total=total, page=page, page_size=page_size)
