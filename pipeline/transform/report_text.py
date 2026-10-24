"""Text of the annual report's letter to shareholders and its operations chapter (營運概況).

Many reports embed Chinese fonts without a Unicode map, so their text layer is unreadable; such
pages are read by OCR (RapidOCR, run locally) instead. The table of contents gives the chapter's
printed page numbers; printed and PDF page numbers differ, so the offset is found from the page
footers. The parsing helpers are pure functions; `chapter_text` does the PDF work."""

from __future__ import annotations

import logging
import re
from typing import Callable

# simplified forms that OCR returns for characters in the headings matched here
_TRAD = str.maketrans("营况东务财风险贰参业发计划产销运报书资状东亚战营则规顾问厂术", "營況東務財風險貳參業發計劃產銷運報書資狀東亞戰營則規顧問廠術")
_CHAPTER = re.compile(r"^\s*[壹貳參肆伍陸柒捌玖拾]、")
_PAGE = re.compile(r"(\d{1,3})\s*-?\s*$")
_LEAD = re.compile(r"^-?\s*(\d{1,3})\s*-?\s*\S")
_FOOTER = re.compile(r"^\s*-?\s*(\d{1,3})\s*-?\s*$")

OPERATIONS = "營運概況"
MAX_CHAPTER_PAGES = 30
LETTER_PAGES = 5


def normalize(text: str) -> str:
    return text.translate(_TRAD)


def readable(text: str) -> bool:
    """A text layer that is Chinese prose rather than mis-mapped glyphs: common function
    characters make up a fair share of the Han characters."""
    han = re.findall(r"[一-鿿]", text)
    common = re.findall(r"[的之及與為於本公司年度業務產品]", text)
    return len(han) >= 30 and len(common) / len(han) > 0.08


def toc_range(toc: str) -> tuple[int, int] | None:
    """Printed (first page, first page of the next chapter) of 營運概況 from the contents text."""
    lines = [normalize(x) for x in toc.splitlines()]
    def number_at(i: int) -> int | None:
        # the page number ends the heading's line, or ends or starts one of the next two lines
        # (some reports print it before the entry: "104 一、業務內容")
        m = _PAGE.search(lines[i].replace(" ", ""))
        if m:
            return int(m.group(1))
        for line in lines[i + 1:i + 3]:
            m = _PAGE.search(line.replace(" ", "")) or _LEAD.match(line.strip())
            if m:
                return int(m.group(1))
        return None
    start_i = next((i for i, x in enumerate(lines) if OPERATIONS in x), None)
    if start_i is None:
        return None
    start = number_at(start_i)
    end_i = next((i for i in range(start_i + 1, len(lines)) if _CHAPTER.search(lines[i])), None)
    end = number_at(end_i) if end_i is not None else None
    if start is None:
        return None
    if end is None or end <= start:
        end = start + 15
    return start, end


TOC_SEARCH = 14
NEXT_CHAPTER = "財務狀況"


def is_toc(text: str) -> bool:
    t = re.sub(r"\s", "", normalize(text))
    return "目錄" in t[:300]


def heading_page(text: str) -> bool:
    """The first page of the operations chapter: its heading near the top, not a contents line."""
    t = normalize(text)
    head = t[:200]
    return OPERATIONS in head and "業務內容" in t and "…" not in head and "..." not in head


def letter_page(text: str) -> bool:
    """The first page of the letter to shareholders (not a contents line)."""
    head = normalize(text)[:200]
    return "股東" in head and "報告書" in head and "…" not in head and "..." not in head


def footer_number(text: str) -> int | None:
    """The printed page number: a bare number (often as - 58 -) on one of the last lines."""
    for line in reversed([x for x in text.splitlines() if x.strip()][-4:]):
        m = _FOOTER.match(line)
        if m:
            return int(m.group(1))
    return None


def chapter_text(path: str, ocr: Callable | None = None, log: logging.Logger | None = None) -> dict[str, object] | None:
    """{letter, operations, pages, ocr_pages} for the report at `path`; None without a contents page."""
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(path)
    n = len(pdf)
    cache: dict[int, str] = {}
    ocr_pages: list[int] = []
    engine = [ocr]  # the OCR engine, created on the first unreadable page

    def page(i: int) -> str:
        if i not in cache:
            text = pdf[i].get_textpage().get_text_bounded()
            if not readable(text):
                if engine[0] is None:
                    from rapidocr_onnxruntime import RapidOCR
                    engine[0] = RapidOCR()
                result, _ = engine[0](pdf[i].render(scale=2).to_pil())
                text = "\n".join(r[1] for r in (result or []))
                ocr_pages.append(i)
            cache[i] = text
        return cache[i]

    toc_i = next((i for i in range(min(TOC_SEARCH, n)) if is_toc(page(i))), None)
    if toc_i is None:
        return None
    toc = "\n".join(page(i) for i in range(toc_i, min(n, toc_i + 3)))
    span = toc_range(toc)
    pages: list[int] = []
    if span:
        start, end = span
        # find the PDF index of the printed start page from the footers
        idx = min(n - 1, max(0, start + toc_i))
        for _ in range(5):
            f = footer_number(page(idx))
            if f is None or f == start:
                break
            idx = min(n - 1, max(0, idx + start - f))
        if OPERATIONS in normalize(page(idx)) or "業務內容" in normalize(page(idx)):
            pages = list(range(idx, min(n, idx + min(end - start, MAX_CHAPTER_PAGES))))
    if not pages:
        # no page numbers in the contents, or they did not lead to the chapter: look for its
        # heading in the text layer of the pages after the contents
        heads = [i for i in range(toc_i + 1, n) if heading_page(pdf[i].get_textpage().get_text_bounded())]
        if not heads:
            return None
        start_i = heads[0]
        stop = next((i for i in range(start_i + 1, min(n, start_i + MAX_CHAPTER_PAGES))
                     if NEXT_CHAPTER in normalize(pdf[i].get_textpage().get_text_bounded())[:200]), None)
        pages = list(range(start_i, stop or min(n, start_i + MAX_CHAPTER_PAGES)))
    operations = "\n".join(page(i) for i in pages)
    # the letter to shareholders follows the contents
    first = next((i for i in range(toc_i + 1, min(n, toc_i + 6)) if letter_page(page(i))), toc_i + 1)
    letter_pages = []
    for i in range(first, min(n, first + LETTER_PAGES)):
        text = normalize(page(i))
        if letter_pages and ("公司治理報告" in text or "公司簡介" in text):
            break
        letter_pages.append(i)
    if log:
        log.info("pages %s-%s (printed %s-%s), letter %s, OCR %d pages", pages[0], pages[-1], start, end - 1, letter_pages, len(ocr_pages))
    return {"letter": "\n".join(page(i) for i in letter_pages), "operations": operations,
            "pages": [p + 1 for p in pages], "ocr_pages": len(ocr_pages)}
