import os
import uuid

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.audit import log_action
from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user, is_hr, require_hr
from app.errors import AppError
from app.models import ChecklistItem, ChecklistKind, Document, Employee, EmployeeStatus, User
from app.routers.employees import get_employee_or_404, to_out
from app.schemas import ChecklistItemOut, ChecklistToggle, DocumentOut, EmployeeOut, OnboardingRow
from app.services.checklists import get_checklist, is_complete
from app.timeutils import now_local

router = APIRouter(prefix="/api", tags=["onboarding"])
settings = get_settings()

# allowed uploads: content type -> first bytes of a real file of that type
ALLOWED_FILES = {
    "application/pdf": b"%PDF",
    "image/png": b"\x89PNG",
    "image/jpeg": b"\xff\xd8\xff",
}
DOC_TYPES = {"id_proof", "offer_letter", "other"}


def _own_or_hr(user: User, emp: Employee) -> None:
    if not is_hr(user) and emp.user_id != user.id:
        raise AppError(403, "You can only access your own records")


@router.get("/onboarding", response_model=list[OnboardingRow])
def open_onboardings(db: Session = Depends(get_db), _: User = Depends(require_hr)):
    employees = db.scalars(
        select(Employee).where(Employee.status == EmployeeStatus.ONBOARDING.value).order_by(Employee.date_of_joining)
    ).all()
    rows = []
    for emp in employees:
        items = get_checklist(db, emp.id, ChecklistKind.ONBOARDING)
        rows.append(OnboardingRow(employee=to_out(emp), done=sum(i.is_done for i in items), total=len(items)))
    return rows


@router.get("/employees/{employee_id}/checklist", response_model=list[ChecklistItemOut])
def employee_checklist(
    employee_id: int,
    kind: ChecklistKind = ChecklistKind.ONBOARDING,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    emp = get_employee_or_404(db, employee_id)
    _own_or_hr(user, emp)
    return get_checklist(db, emp.id, kind)


@router.patch("/checklist-items/{item_id}", response_model=ChecklistItemOut)
def toggle_checklist_item(
    item_id: int,
    data: ChecklistToggle,
    db: Session = Depends(get_db),
    actor: User = Depends(require_hr),
):
    item = db.get(ChecklistItem, item_id)
    if item is None:
        raise AppError(404, "Checklist item not found")
    item.is_done = data.is_done
    item.done_at = now_local() if data.is_done else None
    item.done_by_id = actor.id if data.is_done else None
    db.commit()
    return item


@router.post("/employees/{employee_id}/activate", response_model=EmployeeOut)
def complete_onboarding(employee_id: int, db: Session = Depends(get_db), actor: User = Depends(require_hr)):
    emp = get_employee_or_404(db, employee_id)
    if emp.status != EmployeeStatus.ONBOARDING.value:
        raise AppError(400, "Employee is not in onboarding")
    if not is_complete(get_checklist(db, emp.id, ChecklistKind.ONBOARDING)):
        raise AppError(400, "All onboarding checklist items must be done first")
    emp.status = EmployeeStatus.ACTIVE.value
    log_action(db, actor, "status_changed", "employee", emp.id, {"from": "onboarding", "to": "active"})
    db.commit()
    return to_out(emp)


# ---------- documents ----------

@router.get("/employees/{employee_id}/documents", response_model=list[DocumentOut])
def list_documents(employee_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    emp = get_employee_or_404(db, employee_id)
    _own_or_hr(user, emp)
    return db.scalars(select(Document).where(Document.employee_id == emp.id).order_by(Document.uploaded_at.desc())).all()


@router.post("/employees/{employee_id}/documents", response_model=DocumentOut, status_code=201)
async def upload_document(
    employee_id: int,
    doc_type: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    emp = get_employee_or_404(db, employee_id)
    _own_or_hr(user, emp)

    if doc_type not in DOC_TYPES:
        raise AppError(422, f"doc_type must be one of: {', '.join(sorted(DOC_TYPES))}")
    if file.content_type not in ALLOWED_FILES:
        raise AppError(415, "Only PDF, PNG or JPG files are allowed")

    max_bytes = settings.max_upload_mb * 1024 * 1024
    content = await file.read(max_bytes + 1)  # read one byte more than allowed to detect big files
    if len(content) > max_bytes:
        raise AppError(413, f"File is larger than {settings.max_upload_mb} MB")
    if len(content) == 0:
        raise AppError(422, "File is empty")
    # don't trust the content type from the browser, check the file header too
    if not content.startswith(ALLOWED_FILES[file.content_type]):
        raise AppError(415, "File content does not match its type")

    extension = os.path.splitext(file.filename or "")[1].lower()[:10]
    stored_name = f"{uuid.uuid4().hex}{extension}"
    os.makedirs(settings.upload_dir, exist_ok=True)
    with open(os.path.join(settings.upload_dir, stored_name), "wb") as f:
        f.write(content)

    doc = Document(
        employee_id=emp.id,
        doc_type=doc_type,
        original_name=(file.filename or "document")[:255],
        stored_name=stored_name,
        content_type=file.content_type,
        size_bytes=len(content),
        uploaded_by_id=user.id,
    )
    db.add(doc)
    db.commit()
    return doc


@router.get("/documents/{document_id}/download")
def download_document(document_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    doc = db.get(Document, document_id)
    if doc is None:
        raise AppError(404, "Document not found")
    _own_or_hr(user, get_employee_or_404(db, doc.employee_id))
    path = os.path.join(settings.upload_dir, doc.stored_name)
    if not os.path.exists(path):
        raise AppError(404, "File is missing on the server")
    return FileResponse(path, media_type=doc.content_type, filename=doc.original_name)
