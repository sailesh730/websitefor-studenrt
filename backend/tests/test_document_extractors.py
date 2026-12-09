from pathlib import Path

import pymupdf
from docx import Document as WordDocument

from app.services.document_processing import extract_pages


def test_pdf_extraction_retains_page_numbers(tmp_path: Path):
    source = tmp_path / "lesson.pdf"
    pdf = pymupdf.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "A measured fact from the source document.")
    pdf.save(source)
    pdf.close()

    assert extract_pages(source, "pdf") == [(1, "A measured fact from the source document.")]


def test_docx_and_text_extraction_work(tmp_path: Path):
    word_source = tmp_path / "lesson.docx"
    word = WordDocument()
    word.add_paragraph("A paragraph in the Word file.")
    word.save(word_source)
    text_source = tmp_path / "lesson.txt"
    text_source.write_text("A UTF-8 text file.", encoding="utf-8")

    assert extract_pages(word_source, "docx") == [(None, "A paragraph in the Word file.")]
    assert extract_pages(text_source, "txt") == [(None, "A UTF-8 text file.")]
