"""MOPS statement summaries: income statements (ajax_t163sb04) and balance sheets (ajax_t163sb05),
one quarter, every company of one market.

Income figures are year-to-date (Q4 = full year); balance sheets are point-in-time. Both in thousand
NTD, stored here in NTD. One request is 1.4-1.6 MB and takes up to four minutes, so every quarter is
cached for good except the one still being filed, which is fetched again once a day until a week
after its deadline. There is no full-market cash flow summary (2026-11-13: ajax_t163sb20 times out,
ajax_t164sb05 needs a company code), so free cash flow comes from FinMind for covered stocks only.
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

URLS = {"income": "https://mopsov.twse.com.tw/mops/web/ajax_t163sb04",
        "balance": "https://mopsov.twse.com.tw/mops/web/ajax_t163sb05"}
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
# income rows saved before these fields were parsed lack them and are fetched again
INCOME_FIELDS = ("revenue", "gross_profit", "operating_income", "net_income", "eps")


def _column(columns: Any, *must: str, avoid: tuple[str, ...] = ()) -> str | None:
    """First column whose name contains every `must` part and none of `avoid` (names differ by industry format)."""
    return next((c for c in columns if all(m in c for m in must) and not any(a in c for a in avoid)), None)


def _thousand(r: Any, col: str | None) -> float | None:
    v = _num(r[col]) if col else None
    return v * THOUSAND if v is not None else None


def _num(value: Any) -> float | None:
    try:
        v = float(str(value).replace(",", ""))
    except ValueError:
        return None
    return None if pd.isna(v) else v


def parse(html: str) -> dict[str, dict[str, float | None]]:
    """code -> {revenue, gross_profit, operating_income, net_income, eps} (year-to-date, NTD), from every
    industry-format table. Net income is the part attributable to owners of the parent."""
    out: dict[str, dict[str, float | None]] = {}
    for t in pd.read_html(io.StringIO(html)):
        if "公司 代號" not in t.columns:
            continue
        cols = [str(c) for c in t.columns]
        rev = next((c for c in REVENUE_COLUMNS if c in cols), None)
        gross = next((c for c in GROSS_COLUMNS if c in cols), None)
        op = _column(cols, "營業利益")
        net = _column(cols, "歸屬於母公司業主", avoid=("綜合",))
        net_all = _column(cols, "本期淨利", avoid=("綜合", "歸屬"))
        for _, r in t.iterrows():
            code = str(r["公司 代號"]).strip()
            if not code.isdigit():
                continue
            out[code] = {"revenue": _thousand(r, rev), "gross_profit": _thousand(r, gross),
                         "operating_income": _thousand(r, op),
                         # "--" for the parent's share when there are no subsidiaries: all of it is its own
                         "net_income": _thousand(r, net) if _thousand(r, net) is not None else _thousand(r, net_all),
                         "eps": _num(r.get(EPS_COLUMN))}
    return out


def parse_balance(html: str) -> dict[str, dict[str, float | None]]:
    """code -> {equity}: equity attributable to owners of the parent (NTD) at the quarter end."""
    out: dict[str, dict[str, float | None]] = {}
    for t in pd.read_html(io.StringIO(html)):
        if "公司 代號" not in t.columns:
            continue
        cols = [str(c) for c in t.columns]
        eq = _column(cols, "歸屬於母公司業主", "權益")
        total = _column(cols, "權益總")
        for _, r in t.iterrows():
            code = str(r["公司 代號"]).strip()
            if code.isdigit():
                # a company without subsidiaries shows "--" for the parent's share: all equity is its own
                v = _thousand(r, eq)
                out[code] = {"equity": v if v is not None else _thousand(r, total)}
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
    """Income statements: the quarter being filed and the one before (companies that have not filed
    yet), each with the quarters before it this year and the same quarters, plus the full year, of the
    year before: what trailing-four-quarter figures and single-quarter growth need; plus the same
    quarter and full year two years back, for the year-earlier trailing EPS behind PEG."""
    out: list[tuple[int, int]] = []
    for y, q in (last_ended_quarter(today), previous(last_ended_quarter(today))):
        for p in ((y, q), (y, q - 1), (y, q - 2), (y - 1, 4), (y - 1, q), (y - 1, q - 1), (y - 2, 4), (y - 2, q)):
            if p[1] >= 1 and p not in out:
                out.append(p)
    return out


HISTORY_YEARS = 5  # full years of revenue behind the 產業生命週期 growth


def history_years(today: date) -> list[int]:
    """The last HISTORY_YEARS full years whose annual reports are due (Q4 deadline passed)."""
    last = today.year - 1 if today >= deadline((today.year - 1, 4)) else today.year - 2
    return list(range(last - HISTORY_YEARS + 1, last + 1))


def balance_periods_needed(today: date) -> list[tuple[int, int]]:
    """Balance sheets: the quarter being filed and the one before."""
    latest = last_ended_quarter(today)
    return [latest, previous(latest)]


def cache_path(market: str, period: tuple[int, int], kind: str = "income") -> Path:
    prefix = "" if kind == "income" else f"{kind}_"
    return CACHE_DIR / f"{prefix}{market}_{period[0]}Q{period[1]}.json"


def _outdated(path: Path, kind: str) -> bool:
    """An income table saved before the operating and net income fields were added."""
    if kind != "income":
        return False
    rows = json.loads(path.read_text(encoding="utf-8"))
    return bool(rows) and any(f not in next(iter(rows.values())) for f in INCOME_FIELDS)


def is_stale(path: Path, period: tuple[int, int], today: date, kind: str = "income") -> bool:
    if not path.exists() or _outdated(path, kind):
        return True
    if (today - deadline(period)).days > REFILE_DAYS:
        return False
    return datetime.fromtimestamp(path.stat().st_mtime).date() < today


def fetch(today: date | None = None, timeout_s: float = 420.0, attempts: int = 3) -> int:
    """Fetch the missing or still-filing quarters; returns how many tables were downloaded."""
    today = today or date.today()
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    done = 0
    income = periods_needed(today) + [(y, 4) for y in history_years(today) if (y, 4) not in periods_needed(today)]
    jobs = [("income", p) for p in income] + [("balance", p) for p in balance_periods_needed(today)]
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for kind, period in jobs:
            for market, typek in MARKETS.items():
                path = cache_path(market, period, kind)
                if not is_stale(path, period, today, kind):
                    continue
                form = {"encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, "isQuery": "Y",
                        "TYPEK": typek, "year": period[0] - 1911, "season": f"{period[1]:02d}"}
                for attempt in range(1, attempts + 1):
                    try:
                        resp = client.post(URLS[kind], data=form)
                        resp.raise_for_status()
                        rows = (parse if kind == "income" else parse_balance)(resp.text)
                        break
                    except (httpx.HTTPError, ValueError) as exc:
                        log.warning("%s %s %s attempt %d: %s", kind, market, period, attempt, exc)
                        if attempt == attempts:
                            raise
                        time.sleep(30 * attempt)
                # an unfiled quarter returns no table; keep the cache empty rather than failing
                path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
                log.info("%s %s %dQ%d: %d companies", kind, market, *period, len(rows))
                done += 1
                time.sleep(REQUEST_GAP_S)
    return done


def load(period: tuple[int, int], kind: str = "income") -> dict[str, dict[str, float | None]]:
    """Both markets of one quarter from the cache (empty when not fetched)."""
    out: dict[str, dict[str, float | None]] = {}
    for market in MARKETS:
        path = cache_path(market, period, kind)
        if path.exists():
            out.update(json.loads(path.read_text(encoding="utf-8")))
    return out


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    print(fetch(), "tables fetched")
