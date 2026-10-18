"""TWSE / TPEx OpenAPI: upcoming ex-rights / ex-dividend schedule.

FinMind's TaiwanStockDividend only lists dividends that already went ex, so the
next ex-dividend date comes from the exchanges' preview tables (one request per
market, government open data licence). Saved to the cache so build.py stays offline.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import httpx

CACHE = Path(__file__).resolve().parent.parent / ".cache" / "exchange" / "ex_dividend_preview.json"
TWSE_URL = "https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL"
TPEX_URL = "https://www.tpex.org.tw/openapi/v1/tpex_exright_prepost"


def roc_to_iso(roc: str) -> str:
    """'1151015' (ROC year 115) -> '2026-10-15'."""
    roc = roc.strip()
    return f"{int(roc[:-4]) + 1911}-{roc[-4:-2]}-{roc[-2:]}"


def _float(value: Any) -> float:
    try:
        return float(str(value).replace(",", "").strip() or 0)
    except ValueError:
        return 0.0


def normalize_twse(rows: list[dict]) -> list[dict]:
    return [
        {"code": r["Code"].strip(), "ex_date": roc_to_iso(r["Date"]), "kind": r.get("Exdividend", "").strip(),
         "cash": _float(r.get("CashDividend")), "market": "twse"}
        for r in rows if r.get("Code") and r.get("Date")
    ]


def normalize_tpex(rows: list[dict]) -> list[dict]:
    return [
        {"code": r["SecuritiesCompanyCode"].strip(), "ex_date": roc_to_iso(r["ExRrightsExDividendDate"]),
         "kind": r.get("ExRrightsExDividend", "").strip(), "cash": _float(r.get("CashDividend")), "market": "tpex"}
        for r in rows if r.get("SecuritiesCompanyCode") and r.get("ExRrightsExDividendDate")
    ]


def fetch_ex_dividend_preview(timeout_s: float = 60.0) -> list[dict]:
    """Fetch both markets and cache the normalized rows."""
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
        twse = client.get(TWSE_URL)
        twse.raise_for_status()
        time.sleep(3)
        tpex = client.get(TPEX_URL)
        tpex.raise_for_status()
    rows = normalize_twse(twse.json()) + normalize_tpex(tpex.json())
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({"fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "rows": rows}, ensure_ascii=False), encoding="utf-8")
    return rows


def load_ex_dividend_preview() -> tuple[str | None, list[dict]]:
    if not CACHE.exists():
        return None, []
    payload = json.loads(CACHE.read_text(encoding="utf-8"))
    return payload["fetched_at"], payload["rows"]
