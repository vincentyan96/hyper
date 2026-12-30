"""TWSE / TPEx OpenAPI inputs: index closes and the listed company tables.

MI_INDEX gives the official TAIEX and sector index closes and changes; t187ap03_L
gives each listed company's paid-in capital, par value, preferred shares and
industry code, from which the common share count is derived. Saved to the cache
so build.py stays offline (government open data licence, docs/data-sources.md).
"""

from __future__ import annotations

import json
import logging
from datetime import date
from pathlib import Path
from typing import Any

import httpx

from sources import exchange_web
from sources.exchange import roc_to_iso
from sources.http import get_json

log = logging.getLogger(__name__)

CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "exchange"
INDEX_CACHE = CACHE_DIR / "twse_mi_index.json"
COMPANIES_CACHE = CACHE_DIR / "twse_companies.json"
INDEX_URL = "https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX"
COMPANIES_URL = "https://openapi.twse.com.tw/v1/opendata/t187ap03_L"
TPEX_COMPANIES_CACHE = CACHE_DIR / "tpex_companies.json"
TPEX_COMPANIES_URL = "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O"


def _get(url: str, timeout_s: float) -> list[dict]:
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
        return get_json(client, url)


def index_date(rows: list[dict]) -> str | None:
    """Trading day of an MI_INDEX table."""
    dates = [roc_to_iso(r["日期"]) for r in rows if r.get("日期")]
    return max(dates) if dates else None


def fetch_index(timeout_s: float = 60.0, today: date | None = None) -> str | None:
    """Fetch and cache MI_INDEX; returns its trading day. Today's table comes from the TWSE website
    (published right after the close); before that, or when it fails, from the OpenAPI (a day later).

    An older table never replaces a newer saved one: after midnight the website has nothing for the
    new day and the OpenAPI is still a day behind, which used to drop the TAIEX attribution
    (2026-12-28 and 12-29)."""
    rows: list[dict] = []
    try:
        rows = exchange_web.fetch_index(today or date.today(), timeout_s)
    except (httpx.HTTPError, ValueError) as exc:
        log.warning("TWSE website index failed, using the OpenAPI: %s", exc)
    saved = index_date(load_index())
    if not rows:
        try:
            rows = _get(INDEX_URL, timeout_s)
        except (httpx.HTTPError, ValueError) as exc:
            if saved is None:
                raise
            log.warning("OpenAPI index failed, keeping the saved table of %s: %s", saved, exc)
            return saved
    day = index_date(rows)
    if saved is not None and (day is None or day < saved):
        log.info("index table of %s is older than the saved %s; keeping the saved one", day, saved)
        return saved
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    INDEX_CACHE.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return day


def fetch_companies(timeout_s: float = 120.0) -> int:
    """Fetch and cache the listed company table; returns the number of companies."""
    rows = _get(COMPANIES_URL, timeout_s)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    COMPANIES_CACHE.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return len(rows)


def fetch_tpex_companies(timeout_s: float = 120.0) -> int:
    """Fetch and cache the TPEx company table (same fields in English); returns the number of companies."""
    rows = _get(TPEX_COMPANIES_URL, timeout_s)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    TPEX_COMPANIES_CACHE.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return len(rows)


def load_tpex_companies() -> list[dict[str, Any]]:
    return json.loads(TPEX_COMPANIES_CACHE.read_text(encoding="utf-8")) if TPEX_COMPANIES_CACHE.exists() else []


def load_index() -> list[dict[str, Any]]:
    return json.loads(INDEX_CACHE.read_text(encoding="utf-8")) if INDEX_CACHE.exists() else []


def load_companies() -> list[dict[str, Any]]:
    return json.loads(COMPANIES_CACHE.read_text(encoding="utf-8")) if COMPANIES_CACHE.exists() else []
