"""MOPS income statement summaries (ajax_t163sb04): one quarter, every company of one market.

Figures are year-to-date (Q4 = full year), in thousand NTD; stored here in NTD. One request is
~1.6 MB and takes about four minutes, so every quarter is cached for good except the one still
being filed, which is fetched again once a day until a week after its deadline.
Run: uv run python -m sources.mops_summary
"""

from __future__ import annotations

import io
import json
import logging
import time
from datetime import date, datetime
from pathlib import Path
from typing import Any

import httpx
import pandas as pd

log = logging.getLogger(__name__)

URL = "https://mopsov.twse.com.tw/mops/web/ajax_t163sb04"
CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "mops_summary"
MARKETS = {"twse": "sii", "tpex": "otc"}
# filing deadlines (month, day) of each quarter's report, Q4 in the following year
DEADLINES = {1: (5, 15), 2: (8, 14), 3: (11, 14), 4: (3, 31)}
REFILE_DAYS = 7
REQUEST_GAP_S = 3
REVENUE_COLUMNS = ("營業收入", "收益", "淨收益")
GROSS_COLUMNS = ("營業毛利（毛損）淨額", "營業毛利（毛損）")
EPS_COLUMN = "基本每股盈餘（元）"
THOUSAND = 1000


def _num(value: Any) -> float | None:
    try:
        v = float(str(value).replace(",", ""))
    except ValueError:
        return None
    return None if pd.isna(v) else v


def parse(html: str) -> dict[str, dict[str, float | None]]:
    """code -> {revenue, gross_profit, eps} (year-to-date, NTD), from every industry-format table."""
    out: dict[str, dict[str, float | None]] = {}
    for t in pd.read_html(io.StringIO(html)):
        if "公司 代號" not in t.columns:
            continue
        rev = next((c for c in REVENUE_COLUMNS if c in t.columns), None)
        gross = next((c for c in GROSS_COLUMNS if c in t.columns), None)
        for _, r in t.iterrows():
            code = str(r["公司 代號"]).strip()
            if not code.isdigit():
                continue
            revenue = _num(r[rev]) if rev else None
            gp = _num(r[gross]) if gross else None
            out[code] = {"revenue": revenue * THOUSAND if revenue is not None else None,
                         "gross_profit": gp * THOUSAND if gp is not None else None,
                         "eps": _num(r.get(EPS_COLUMN))}
    return out


def last_ended_quarter(today: date) -> tuple[int, int]:
    q = (today.month - 1) // 3
    return (today.year - 1, 4) if q == 0 else (today.year, q)


def previous(period: tuple[int, int]) -> tuple[int, int]:
    y, q = period
    return (y - 1, 4) if q == 1 else (y, q - 1)


def deadline(period: tuple[int, int]) -> date:
    y, q = period
    m, d = DEADLINES[q]
    return date(y + 1 if q == 4 else y, m, d)


def periods_needed(today: date) -> list[tuple[int, int]]:
    """The quarter being filed and the one before (companies that have not filed yet), each with the
    full year and the same period of the year before: what trailing-four-quarter figures need."""
    out: list[tuple[int, int]] = []
    for y, q in (last_ended_quarter(today), previous(last_ended_quarter(today))):
        for p in ((y, q), (y - 1, 4), (y - 1, q)):
            if p not in out:
                out.append(p)
    return out


def cache_path(market: str, period: tuple[int, int]) -> Path:
    return CACHE_DIR / f"{market}_{period[0]}Q{period[1]}.json"


def is_stale(path: Path, period: tuple[int, int], today: date) -> bool:
    if not path.exists():
        return True
    if (today - deadline(period)).days > REFILE_DAYS:
        return False
    return datetime.fromtimestamp(path.stat().st_mtime).date() < today


def fetch(today: date | None = None, timeout_s: float = 420.0, attempts: int = 3) -> int:
    """Fetch the missing or still-filing quarters; returns how many tables were downloaded."""
    today = today or date.today()
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    done = 0
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for period in periods_needed(today):
            for market, typek in MARKETS.items():
                path = cache_path(market, period)
                if not is_stale(path, period, today):
                    continue
                form = {"encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, "isQuery": "Y",
                        "TYPEK": typek, "year": period[0] - 1911, "season": f"{period[1]:02d}"}
                for attempt in range(1, attempts + 1):
                    try:
                        resp = client.post(URL, data=form)
                        resp.raise_for_status()
                        rows = parse(resp.text)
                        break
                    except (httpx.HTTPError, ValueError) as exc:
                        log.warning("%s %s attempt %d: %s", market, period, attempt, exc)
                        if attempt == attempts:
                            raise
                        time.sleep(30 * attempt)
                # an unfiled quarter returns no table; keep the cache empty rather than failing
                path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
                log.info("%s %dQ%d: %d companies", market, *period, len(rows))
                done += 1
                time.sleep(REQUEST_GAP_S)
    return done


def load(period: tuple[int, int]) -> dict[str, dict[str, float | None]]:
    """Both markets of one quarter from the cache (empty when not fetched)."""
    out: dict[str, dict[str, float | None]] = {}
    for market in MARKETS:
        path = cache_path(market, period)
        if path.exists():
            out.update(json.loads(path.read_text(encoding="utf-8")))
    return out


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    print(fetch(), "tables fetched")
