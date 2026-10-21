"""Clean FinMind dividend rows before use. Pure functions.

FinMind's TaiwanStockDividend has two known defects (docs/data-sources.md A.11):
* the same distribution republished as a second row with the same ex-date, which a sum
  counts twice (e.g. 006208 2022-07-18, 00981A 2026-06-16);
* a row with 0 cash where the exchange published an amount (e.g. 00881 2026-01-20).
"""

from __future__ import annotations

from typing import Any

CASH = ("CashEarningsDistribution", "CashStatutorySurplus")
STOCK = ("StockEarningsDistribution", "StockStatutorySurplus")


def _cash(row: dict[str, Any]) -> float:
    return sum(float(row.get(k) or 0) for k in CASH)


def _stock(row: dict[str, Any]) -> float:
    return sum(float(row.get(k) or 0) for k in STOCK)


def dedupe_dividends(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """One row per (cash ex-date, stock ex-date): of repeated rows keep the one with the largest amounts."""
    best: dict[tuple[str, str], dict[str, Any]] = {}
    for r in rows:
        key = (r.get("CashExDividendTradingDate") or "", r.get("StockExDividendTradingDate") or "")
        if not any(key):
            best[(r.get("date", ""), str(id(r)))] = r  # no ex-date: nothing to match on, keep as is
            continue
        kept = best.get(key)
        if kept is None or (_cash(r), _stock(r)) > (_cash(kept), _stock(kept)):
            best[key] = r
    return sorted(best.values(), key=lambda r: r.get("date", ""))


def zero_cash_dates(rows: list[dict[str, Any]], through: str) -> list[str]:
    """Past cash ex-dates (<= through) whose row has neither cash nor stock dividend."""
    return sorted({
        d for r in rows
        if (d := r.get("CashExDividendTradingDate")) and d <= through and _cash(r) == 0 and _stock(r) == 0
    })


def fill_zero_cash(rows: list[dict[str, Any]], code: str, official: dict[tuple[str, str], float]) -> list[dict[str, Any]]:
    """Put the exchange's cash amount into rows that have 0 cash and 0 stock on a date it lists.

    official: {(code, ex-date): cash per share}, cash-only distributions from the exchange.
    """
    out = []
    for r in rows:
        d = r.get("CashExDividendTradingDate")
        cash = official.get((code, d)) if d else None
        if cash and _cash(r) == 0 and _stock(r) == 0:
            r = {**r, "CashEarningsDistribution": cash, "CashStatutorySurplus": 0.0, "filled_from": "TWSE TWT49U"}
        out.append(r)
    return out


def clean_dividends(rows: list[dict[str, Any]], code: str, official: dict[tuple[str, str], float]) -> list[dict[str, Any]]:
    return fill_zero_cash(dedupe_dividends(rows), code, official)
