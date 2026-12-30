"""Annual reports (股東會年報) from the TWSE electronic document server, one PDF per company a year.

List: GET doc.twse.com.tw/server-java/t57sb01?step=1&co_id=…&year=<ROC year>&mtype=F (Big5 HTML,
one row per shareholder-meeting document); the Chinese annual report is the row whose type is
股東會年報 (not 英文版). Download: POST step=9 with the file name returns a page linking to a
temporary /pdf/… copy, fetched next. Covers TWSE and TPEx companies (docs/data-sources.md A.14).
Requests are 3 seconds apart."""

from __future__ import annotations

import re
import time
from pathlib import Path

import httpx

BASE = "https://doc.twse.com.tw/server-java/t57sb01"
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "annual"
PAUSE_S = 3.0
_ROW = re.compile(r"<tr.*?</tr>", re.S)
_TAG = re.compile(r"<[^>]+>")


def parse_list(html: str) -> list[dict[str, str]]:
    """Rows of the document list: {year (ROC), kind, detail, filename}. Pure."""
    out = []
    for row in _ROW.findall(html):
        cells = [re.sub(r"\s+", " ", _TAG.sub("", c)).replace("&nbsp;", "").strip() for c in re.split(r"</td>", row)]
        name = next((c for c in cells if c.lower().endswith(".pdf")), None)
        if not name or len(cells) < 6:
            continue
        year = re.search(r"(\d+)\s*年", " ".join(cells))
        out.append({"year": year.group(1) if year else "", "detail": " ".join(cells), "filename": name})
    return out


def pick_report(rows: list[dict[str, str]]) -> dict[str, str] | None:
    """The newest Chinese annual report (股東會年報, not 英文版). File names start with the report's
    Western year, so the largest name prefix is the newest."""
    # 僅永續專章: a separate file with only the IFRS sustainability chapter (2412, 2884), not the report
    reports = [r for r in rows if "股東會年報" in r["detail"] and not any(w in r["detail"] for w in ("英文", "僅永續專章"))]
    return max(reports, key=lambda r: r["filename"]) if reports else None


def latest_report(client: httpx.Client, code: str, roc_year: int) -> dict[str, str] | None:
    """Look in this year's and last year's meeting documents."""
    rows: list[dict[str, str]] = []
    for i, year in enumerate((roc_year, roc_year - 1)):
        if i:
            time.sleep(PAUSE_S)
        r = client.get(BASE, params={"step": "1", "colorchg": "1", "co_id": code, "year": str(year), "mtype": "F"})
        r.raise_for_status()
        rows += parse_list(r.content.decode("big5", "replace"))
    return pick_report(rows)


def download(client: httpx.Client, code: str, filename: str) -> Path:
    """The report PDF, cached under .cache/annual/{code}/."""
    path = CACHE / code / filename
    if path.exists() and path.stat().st_size > 0:
        return path
    r = client.post(BASE, data={"step": "9", "kind": "F", "co_id": code, "filename": filename})
    r.raise_for_status()
    link = re.search(r"href='([^']+\.pdf)'", r.content.decode("big5", "replace"), re.I)
    if not link:
        raise ValueError(f"no download link for {filename}")
    time.sleep(PAUSE_S)
    pdf = client.get("https://doc.twse.com.tw" + link.group(1))
    pdf.raise_for_status()
    if not pdf.content.startswith(b"%PDF"):
        raise ValueError(f"{filename} is not a PDF")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(pdf.content)
    return path
