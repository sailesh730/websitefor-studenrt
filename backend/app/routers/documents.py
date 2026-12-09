import logging
import tempfile
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, Request, UploadFile, status

from app.config import get_settings
from app.models.study import Document
from app.schemas.api import DocumentResponse
from app.services.document_processing import DocumentLimitExceeded, validate_docx_archive
from app.services.document_service import process_document
from app.services.storage import delete_private_document, upload_private_document
from app.utils.dependencies import CurrentUser, DbSession
from app.utils.rate_limit import limiter


logger = logging.getLogger(__name__)
router = APIRouter(prefix="/documents", tags=["documents"])
SUPPORTED_EXTENSIONS = {"pdf", "docx", "txt"}
READ_SIZE = 1024 * 1024
CONTENT_TYPES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "txt": "text/plain",
}


def serialize_document(document: Document) -> DocumentResponse:
    return DocumentResponse(
        id=document.id,
        name=document.name,
        type=document.file_type.upper(),
        pages=document.page_count,
        uploaded_at=document.created_at.isoformat(),
        status=document.status,
        processing_error=document.processing_error,
    )


@router.get("", response_model=list[DocumentResponse])
def list_documents(user: CurrentUser, db: DbSession) -> list[DocumentResponse]:
    records = db.query(Document).filter(Document.owner_id == user.id).order_by(Document.created_at.desc()).all()
    return [serialize_document(record) for record in records]


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("10/minute")
async def upload_document(
    background_tasks: BackgroundTasks,
    request: Request,
    user: CurrentUser,
    db: DbSession,
    file: UploadFile = File(...),
) -> DocumentResponse:
    settings = get_settings()
    original_name = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    extension = Path(original_name).suffix.lower().lstrip(".")
    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Choose a PDF, DOCX, or TXT file.")
    if not original_name or len(original_name) > 255:
        raise HTTPException(status_code=422, detail="File name is empty or too long.")

    with tempfile.NamedTemporaryFile(suffix=f".{extension}", delete=False) as temporary_file:
        target = Path(temporary_file.name)
    total_bytes = 0
    object_path = f"{user.id}/{uuid4()}.{extension}"
    uploaded = False
    try:
        with target.open("wb") as destination:
            while content := await file.read(READ_SIZE):
                total_bytes += len(content)
                if total_bytes > settings.max_upload_bytes:
                    raise HTTPException(status_code=413, detail="File exceeds the 20 MB upload limit.")
                destination.write(content)
        if total_bytes == 0:
            raise HTTPException(status_code=422, detail="This file is empty.")

        with target.open("rb") as source:
            signature = source.read(8)
        if extension == "pdf" and not signature.startswith(b"%PDF-"):
            raise HTTPException(status_code=415, detail="The selected file is not a valid PDF.")
        if extension == "docx":
            try:
                validate_docx_archive(target)
            except DocumentLimitExceeded as exc:
                raise HTTPException(status_code=413, detail=str(exc)) from exc
            except ValueError as exc:
                raise HTTPException(status_code=415, detail=str(exc)) from exc
        if extension == "txt":
            try:
                target.read_text(encoding="utf-8-sig")
            except UnicodeDecodeError as exc:
                raise HTTPException(status_code=415, detail="TXT files must use UTF-8 encoding.") from exc

        try:
            upload_private_document(object_path, target.read_bytes(), CONTENT_TYPES[extension])
            uploaded = True
        except Exception as exc:
            logger.exception("Could not upload a private document to Supabase Storage.")
            try:
                delete_private_document(object_path)
            except Exception:
                logger.exception("Could not clean up a partially uploaded Supabase Storage object.")
            raise HTTPException(status_code=502, detail="Private document storage is unavailable.") from exc

        document = Document(
            owner_id=user.id,
            name=original_name,
            file_type=extension,
            storage_path=object_path,
            status="Processing",
        )
        db.add(document)
        db.commit()
        db.refresh(document)
    except HTTPException:
        raise
    except OSError as exc:
        db.rollback()
        logger.exception("Could not save an uploaded document.")
        raise HTTPException(status_code=500, detail="The document could not be stored.") from exc
    except Exception:
        db.rollback()
        if uploaded:
            try:
                delete_private_document(object_path)
            except Exception:
                logger.exception("Could not clean up an unreferenced Supabase Storage object.")
        raise
    finally:
        target.unlink(missing_ok=True)
        await file.close()

    background_tasks.add_task(process_document, document.id, user.id)
    return serialize_document(document)


@router.get("/{document_id}", response_model=DocumentResponse)
def get_document(document_id: str, user: CurrentUser, db: DbSession) -> DocumentResponse:
    document = db.query(Document).filter(Document.id == document_id, Document.owner_id == user.id).first()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return serialize_document(document)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: str, user: CurrentUser, db: DbSession) -> None:
    document = db.query(Document).filter(Document.id == document_id, Document.owner_id == user.id).first()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    if not document.storage_path.startswith(f"{user.id}/") or len(document.storage_path.split("/")) != 2:
        logger.error("Refusing to delete a document with an unexpected storage key: %s", document.id)
        raise HTTPException(status_code=500, detail="The document could not be deleted safely.")
    try:
        delete_private_document(document.storage_path)
    except Exception as exc:
        logger.exception("Could not remove private document object %s from Supabase Storage.", document.id)
        raise HTTPException(status_code=502, detail="The document could not be deleted from private storage.") from exc
    db.delete(document)
    db.commit()
    return None
