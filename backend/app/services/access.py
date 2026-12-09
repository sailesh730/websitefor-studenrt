from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.study import Document, User


def get_owned_document(db: Session, user: User, document_id: str) -> Document:
    document = db.query(Document).filter(
        Document.id == document_id,
        Document.owner_id == user.id,
    ).first()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    if document.status == "Failed":
        raise HTTPException(status_code=409, detail="Document processing failed. Upload it again to try another extraction.")
    if document.status != "Ready":
        raise HTTPException(status_code=409, detail="This document is still processing.")
    return document
