import re
import zipfile
from pathlib import Path

import pymupdf
from docx import Document as WordDocument


MAX_PDF_PAGES = 500
MAX_EXTRACTED_CHARACTERS = 2_000_000
MAX_DOCX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024
MAX_DOCX_MEMBERS = 5_000


class DocumentLimitExceeded(ValueError):
    pass


def validate_docx_archive(path: Path) -> None:
    if not zipfile.is_zipfile(path):
        raise ValueError("The DOCX file is not a valid Office document.")
    try:
        with zipfile.ZipFile(path) as archive:
            members = archive.infolist()
            if len(members) > MAX_DOCX_MEMBERS:
                raise DocumentLimitExceeded("DOCX contains too many internal files.")
            if sum(member.file_size for member in members) > MAX_DOCX_UNCOMPRESSED_BYTES:
                raise DocumentLimitExceeded("DOCX exceeds the expanded-file processing limit.")
            names = archive.namelist()
            if "[Content_Types].xml" not in names or "word/document.xml" not in names:
                raise ValueError("The DOCX file is missing required Office document data.")
    except zipfile.BadZipFile as exc:
        raise ValueError("The DOCX file is not a valid Office document.") from exc


def extract_pages(path: Path, file_type: str) -> list[tuple[int | None, str]]:
    if file_type == "pdf":
        try:
            with pymupdf.open(path) as pdf:
                if pdf.page_count > MAX_PDF_PAGES:
                    raise ValueError(f"PDF exceeds the {MAX_PDF_PAGES}-page processing limit.")
                pages = []
                extracted_characters = 0
                for index, page in enumerate(pdf):
                    text = page.get_text("text").strip()
                    extracted_characters += len(text)
                    if extracted_characters > MAX_EXTRACTED_CHARACTERS:
                        raise ValueError("Document text exceeds the processing limit.")
                    pages.append((index + 1, text))
        except Exception as exc:
            if isinstance(exc, ValueError):
                raise
            raise ValueError("This PDF could not be opened or is damaged.") from exc
        if not any(text for _, text in pages):
            raise ValueError("No extractable text was found. Scanned PDFs require OCR and are not supported yet.")
        return pages
    if file_type == "docx":
        try:
            validate_docx_archive(path)
            doc = WordDocument(path)
            content = "\n".join(paragraph.text for paragraph in doc.paragraphs).strip()
            content += "\n" + "\n".join(
                " | ".join(cell.text for cell in row.cells)
                for table in doc.tables
                for row in table.rows
            )
        except (ValueError, zipfile.BadZipFile):
            raise
        except Exception as exc:
            raise ValueError("This DOCX file could not be read.") from exc
        if not content.strip():
            raise ValueError("No extractable text was found in this DOCX.")
        if len(content) > MAX_EXTRACTED_CHARACTERS:
            raise ValueError("Document text exceeds the processing limit.")
        return [(None, content.strip())]
    if file_type == "txt":
        try:
            content = path.read_text(encoding="utf-8-sig").strip()
        except UnicodeDecodeError as exc:
            raise ValueError("TXT files must use UTF-8 encoding.") from exc
        if not content:
            raise ValueError("No text was found in this file.")
        if len(content) > MAX_EXTRACTED_CHARACTERS:
            raise ValueError("Document text exceeds the processing limit.")
        return [(None, content)]
    raise ValueError("Only PDF, DOCX, and TXT documents are supported.")


def chunk_pages(
    pages: list[tuple[int | None, str]],
    chunk_size: int = 1200,
    overlap: int = 180,
) -> list[tuple[int | None, str]]:
    if chunk_size <= 0 or overlap < 0 or overlap >= chunk_size:
        raise ValueError("Chunk size must be positive and overlap must be smaller than chunk size.")

    chunks: list[tuple[int | None, str]] = []
    for page_number, text in pages:
        text = re.sub(r"\s+", " ", text).strip()
        start = 0
        while start < len(text):
            end = min(start + chunk_size, len(text))
            if end < len(text):
                boundary = text.rfind(" ", start, end)
                if boundary > start + chunk_size // 2:
                    end = boundary
            value = text[start:end].strip()
            if value:
                chunks.append((page_number, value))
            if end >= len(text):
                break
            start = end - overlap
    return chunks
