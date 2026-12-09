import logging
import tempfile
from pathlib import Path

from app.ai.models import embed_documents
from app.models.study import Document, DocumentChunk, Embedding, UsageRecord
from app.services.document_processing import chunk_pages, extract_pages
from app.services.storage import download_private_document


logger = logging.getLogger(__name__)


def process_document(document_id: str, owner_id: str) -> None:
    from app.database import SessionLocal

    with SessionLocal() as db:
        db.info["supabase_user_id"] = owner_id
        document = db.query(Document).filter(
            Document.id == document_id,
            Document.owner_id == owner_id,
        ).first()
        if document is None:
            return
        path: Path | None = None
        try:
            content = download_private_document(document.storage_path)
            with tempfile.NamedTemporaryFile(suffix=Path(document.name).suffix, delete=False) as temporary_file:
                path = Path(temporary_file.name)
                temporary_file.write(content)
            pages = extract_pages(path, document.file_type)
            chunks = chunk_pages(pages)
            vectors = embed_documents([content for _, content in chunks])
            if len(vectors) != len(chunks):
                raise RuntimeError("Embedding service returned an unexpected number of vectors.")
            for index, ((page_number, content), vector) in enumerate(zip(chunks, vectors, strict=True)):
                chunk = DocumentChunk(
                    document_id=document.id,
                    chunk_index=index,
                    page_number=page_number,
                    content=content,
                )
                db.add(chunk)
                db.flush()
                db.add(Embedding(chunk_id=chunk.id, vector=vector))
            document.page_count = len(pages) if document.file_type == "pdf" else 0
            document.status = "Ready"
            document.processing_error = None
            db.add(UsageRecord(user_id=document.owner_id, feature="document_upload"))
            db.commit()
        except Exception as exc:
            db.rollback()
            document = db.query(Document).filter(Document.id == document_id).first()
            if document is not None:
                document.status = "Failed"
                document.processing_error = "Text extraction or indexing failed. See backend logs for details."
                db.commit()
            logger.exception("Document processing failed for document %s", document_id, exc_info=exc)
        finally:
            if path is not None:
                path.unlink(missing_ok=True)
