import zipfile

import pymupdf
import pytest

import app.services.document_processing as document_processing
from app.services.document_processing import chunk_pages
from app.services.document_processing import validate_docx_archive


def test_chunk_pages_preserves_page_numbers_and_text():
    chunks = chunk_pages([(4, "alpha " * 120)], chunk_size=80, overlap=10)

    assert len(chunks) > 1
    assert all(page_number == 4 for page_number, _ in chunks)
    assert all(content for _, content in chunks)
    assert "alpha" in " ".join(content for _, content in chunks)


def test_chunk_pages_keeps_non_pdf_page_unknown():
    assert chunk_pages([(None, "A short document.")]) == [(None, "A short document.")]


def test_chunk_pages_rejects_invalid_overlap():
    try:
        chunk_pages([(1, "content")], chunk_size=10, overlap=10)
    except ValueError as exc:
        assert "overlap" in str(exc)
    else:
        raise AssertionError("Invalid overlap must fail explicitly.")


def test_extract_pdf_enforces_page_limit(tmp_path, monkeypatch):
    path = tmp_path / "source.pdf"
    pdf = pymupdf.open()
    pdf.new_page()
    pdf.new_page()
    pdf.save(path)
    pdf.close()
    monkeypatch.setattr(document_processing, "MAX_PDF_PAGES", 1)

    with pytest.raises(ValueError, match="page processing limit"):
        document_processing.extract_pages(path, "pdf")


def test_validate_docx_archive_rejects_expansion_over_limit(tmp_path, monkeypatch):
    path = tmp_path / "oversized.docx"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("[Content_Types].xml", "content")
        archive.writestr("word/document.xml", "document")
    monkeypatch.setattr(document_processing, "MAX_DOCX_UNCOMPRESSED_BYTES", 10)

    with pytest.raises(document_processing.DocumentLimitExceeded):
        validate_docx_archive(path)
