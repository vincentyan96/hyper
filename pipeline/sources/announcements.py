"""Company material announcements (重大訊息) from the TWSE / TPEx OpenAPI daily summaries.

t187ap04_L (TWSE) and mopsfin_t187ap04_O (TPEx) list one day's announcements with
the full text (說明). Each feed only covers the latest day, so the history is built
by saving every fetch: .cache/announcements/{date}.json, one file per announcement day.
Government open data licence (docs/data-sources.md).
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from pathlib import Path
from typing import Any

import httpx

from sources.exchange import roc_to_iso
from sources.http import get_json

log = logging.getLogger(__name__)
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "announcements"
URLS = {
    "twse": "https://openapi.twse.com.tw/v1/opendata/t187ap04_L",
    "tpex": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap04_O",
}


def _field(row: dict[str, Any], *names: str) -> str:
    # field names differ between the feeds and some carry a trailing space ("主旨 ")
    stripped = {k.strip(): v for k, v in row.items()}
    for n in names:
        if stripped.get(n) is not None:
            return str(stripped[n]).strip()
    return ""


def _hms(raw: str) -> str:
    """'70003' -> '07:00:03' (leading zeros are dropped in the source)."""
    s = raw.strip().zfill(6)
    return f"{s[:2]}:{s[2:4]}:{s[4:6]}"


def normalize(rows: list[dict[str, Any]], market: str) -> list[dict[str, Any]]:
    out = []
    for r in rows:
        code = _field(r, "公司代號", "SecuritiesCompanyCode")
        day = _field(r, "發言日期")
        if not code or not day:
            continue
        date, time_ = roc_to_iso(day), _hms(_field(r, "發言時間"))
        subject = _field(r, "主旨").replace("\r\n", "\n")
        fact = _field(r, "事實發生日")
        out.append({
            # code + date + time identifies an announcement; the subject hash guards against two in the same second
            "id": f"{code}-{date}-{time_.replace(':', '')}-{hashlib.sha1(subject.encode()).hexdigest()[:6]}",
            "code": code,
            "name": _field(r, "公司名稱", "CompanyName"),
            "market": market,
            "date": date,
            "time": time_,
            "subject": subject,
            "clause": _field(r, "符合條款"),
            "fact_date": roc_to_iso(fact) if fact.isdigit() else None,
            "body": _field(r, "說明").replace("\r\n", "\n"),
        })
    return out


def fetch_announcements(timeout_s: float = 60.0) -> int:
    """Fetch both feeds and merge them into the per-day files; returns the number of new announcements.
    A feed that still fails after the retries is skipped (each holds the latest day until the next
    is out, so a later run picks it up); raises only when both fail."""
    rows: list[dict[str, Any]] = []
    errors: list[Exception] = []
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for market, url in URLS.items():
            try:
                rows += normalize(get_json(client, url), market)
            except (httpx.HTTPError, ValueError) as exc:
                log.warning("announcements of %s failed: %s", market, exc)
                errors.append(exc)
            time.sleep(3)
    if len(errors) == len(URLS):
        raise errors[-1]
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    added = 0
    for date in sorted({r["date"] for r in rows}):
        path = CACHE_DIR / f"{date}.json"
        saved = {a["id"]: a for a in json.loads(path.read_text(encoding="utf-8"))} if path.exists() else {}
        for r in rows:
            if r["date"] == date and r["id"] not in saved:
                saved[r["id"]] = r
                added += 1
        path.write_text(json.dumps(sorted(saved.values(), key=lambda a: (a["date"], a["time"], a["code"])), ensure_ascii=False), encoding="utf-8")
    return added


def load_announcements(since: str) -> list[dict[str, Any]]:
    """All saved announcements on or after `since` (YYYY-MM-DD), oldest first."""
    out: list[dict[str, Any]] = []
    for path in sorted(CACHE_DIR.glob("*.json")):
        if path.stem >= since:
            out += json.loads(path.read_text(encoding="utf-8"))
    return out
