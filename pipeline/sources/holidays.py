"""TWSE market holiday schedule (OpenAPI holidaySchedule): days the market is closed.

The feed lists the current year, including rows for the first and last trading days around
holidays; rows whose name mentions 交易 are trading days and are left out.
Saved to .cache/holidays.json (ISO dates, merged across years). Government open data licence.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx

from sources.exchange import roc_to_iso

URL = "https://openapi.twse.com.tw/v1/holidaySchedule/holidaySchedule"
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "holidays.json"


def closed_days(rows: list[dict[str, Any]]) -> list[str]:
    return sorted({roc_to_iso(r["Date"]) for r in rows if r.get("Date") and "交易" not in r.get("Name", "")})


def fetch_holidays(timeout_s: float = 30.0) -> int:
    resp = httpx.get(URL, timeout=timeout_s)
    resp.raise_for_status()
    days = set(load_holidays()) | set(closed_days(resp.json()))
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(sorted(days)), encoding="utf-8")
    return len(days)


def load_holidays() -> list[str]:
    return json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else []
