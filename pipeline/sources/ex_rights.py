"""TWSE ex-right / ex-dividend results (TWT49U), used to fill gaps in FinMind dividends.

Queried one month at a time (a whole year times out, docs/data-sources.md), 3 s apart, and
cached per month in .cache/exchange/twt49u/ so build.py stays offline. TWT49U gives only
the combined right + dividend value, so only cash-only rows (權/息 = 息) are used.
"""

from __future__ import annotations

import calendar
import json
import logging
import time
from datetime import date
from pathlib import Path
from typing import Any

import httpx

log = logging.getLogger(__name__)
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "exchange" / "twt49u"
URL = "https://www.twse.com.tw/rwd/zh/exRight/TWT49U?startDate={start}&endDate={end}&response=json"


def roc_slash_to_iso(roc: str) -> str:
    """'115年01月20日' -> '2026-01-20'."""
    y, rest = roc.split("年")
    m, rest = rest.split("月")
    return f"{int(y) + 1911}-{int(m):02d}-{int(rest.rstrip('日')):02d}"


def parse(payload: dict[str, Any]) -> dict[str, float]:
    """{'code|date': cash} for cash-only rows of one TWT49U response."""
    fields = payload.get("fields") or []
    out: dict[str, float] = {}
    for row in payload.get("data") or []:
        r = dict(zip(fields, row))
        if r.get("權/息") != "息":
            continue
        try:
            cash = float(str(r.get("權值+息值", "")).replace(",", ""))
        except ValueError:
            continue
        if cash > 0:
            out[f"{r['股票代號'].strip()}|{roc_slash_to_iso(r['資料日期'])}"] = cash
    return out


def _path(month: str) -> Path:
    return CACHE_DIR / f"{month}.json"


def fetch_months(ex_dates: list[str], timeout_s: float = 30.0) -> int:
    """Fetch the months of these ex-dates unless the cached month was saved after the ex-date.

    Returns the number of months fetched.
    """
    need: dict[str, str] = {}
    for d in ex_dates:
        month = d[:7]
        need[month] = max(need.get(month, ""), d)
    todo = []
    for month, latest in sorted(need.items()):
        p = _path(month)
        if p.exists() and date.fromtimestamp(p.stat().st_mtime).isoformat() > latest:
            continue
        todo.append(month)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for n, month in enumerate(todo):
            if n:
                time.sleep(3)
            y, m = int(month[:4]), int(month[5:])
            start, end = f"{y}{m:02d}01", f"{y}{m:02d}{calendar.monthrange(y, m)[1]:02d}"
            for attempt in range(3):
                try:
                    resp = client.get(URL.format(start=start, end=end))
                    resp.raise_for_status()
                    _path(month).write_text(json.dumps(parse(resp.json()), ensure_ascii=False), encoding="utf-8")
                    break
                except (httpx.HTTPError, ValueError) as exc:
                    log.warning("TWT49U %s attempt %d: %s", month, attempt + 1, exc)
                    time.sleep(3)
    return len(todo)


def load_official_cash() -> dict[tuple[str, str], float]:
    """{(code, ex-date): cash per share} from every cached month."""
    out: dict[tuple[str, str], float] = {}
    for p in sorted(CACHE_DIR.glob("*.json")):
        for key, cash in json.loads(p.read_text(encoding="utf-8")).items():
            code, d = key.split("|")
            out[(code, d)] = cash
    return out
