"""One-line Chinese descriptions of US government press releases (spec 6.4). Pure functions.

The sentence is written from fixed templates (copy_zh_tw.yaml, us_news section): it names the
agency, the release and the month or meeting it covers. Nothing is inferred from the content.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any

MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
          "October", "November", "December"]
TAIPEI = timezone(timedelta(hours=8))


def first_month(text: str) -> int | None:
    """Month number of the first English month name in the text."""
    m = re.search(r"\b(" + "|".join(MONTHS) + r")\b", text)
    return MONTHS.index(m.group(1)) + 1 if m else None


def meeting_dates(title: str) -> str | None:
    """'Minutes of the Federal Open Market Committee, September 15-16, 2026' -> '9/15–16'."""
    m = re.search(r"(" + "|".join(MONTHS) + r")\s+(\d{1,2})\s*[-–]\s*(\d{1,2})", title)
    if not m:
        return None
    return f"{MONTHS.index(m.group(1)) + 1}/{m.group(2)}–{m.group(3)}"


def fed_kind(title: str) -> str:
    t = title.lower()
    if "fomc statement" in t:
        return "fomc_statement"
    if t.startswith("minutes of the federal open market committee"):
        return "fomc_minutes"
    if "economic projections" in t:
        return "fomc_projections"
    if "discount rate" in t:
        return "discount_minutes"
    return "fed_other"


def describe(feed: str, title: str, content: str, copy: dict) -> str:
    """feed: 'fed' or a BLS release key (cpi, empsit, ppi)."""
    c = copy["us_news"]
    if feed == "fed":
        kind = fed_kind(title)
        dates = meeting_dates(title)
        if kind == "fomc_minutes" and dates:
            return c["fomc_minutes"].format(dates=dates)
        return c[kind if kind != "fomc_minutes" else "fed_other"]
    month = first_month(title) or first_month(content)
    name = c["bls_names"][feed]
    return c["bls_month"].format(month=month, name=name) if month else c["bls"].format(name=name)


def to_taipei(iso: str) -> str:
    """ISO time with any offset -> 'YYYY-MM-DDTHH:MM' in Taiwan time."""
    return datetime.fromisoformat(iso).astimezone(TAIPEI).strftime("%Y-%m-%dT%H:%M")


def recent(items: list[dict[str, Any]], now: str, days: int, limit: int) -> list[dict[str, Any]]:
    """Releases published within `days` before `now` (Taiwan time, ISO), newest first."""
    since = (datetime.fromisoformat(now) - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M")
    keep = [i for i in items if since <= i["published"] <= now]
    return sorted(keep, key=lambda i: i["published"], reverse=True)[:limit]
