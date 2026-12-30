"""Dividend history, dividend-yield position and the next ex-dividend date. Pure functions."""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

import pandas as pd

from compute.valuation import percentile_rank, position_label


def cash_per_share(row: dict[str, Any]) -> float:
    return float(row.get("CashEarningsDistribution") or 0) + float(row.get("CashStatutorySurplus") or 0)


def stock_per_share(row: dict[str, Any]) -> float:
    return float(row.get("StockEarningsDistribution") or 0) + float(row.get("StockStatutorySurplus") or 0)


def history_by_year(rows: Iterable[dict[str, Any]], years: int, as_of: pd.Timestamp) -> list[dict[str, Any]]:
    """Cash and stock dividends per calendar year of the ex-date, most recent first.

    Amounts are NTD per share as announced (not adjusted for later splits).
    """
    by_year: dict[int, dict[str, Any]] = {}
    for r in rows:
        cash, stock = cash_per_share(r), stock_per_share(r)
        ex = r.get("CashExDividendTradingDate") or r.get("StockExDividendTradingDate")
        if not ex or (cash <= 0 and stock <= 0):
            continue
        year = pd.Timestamp(ex).year
        y = by_year.setdefault(year, {"year": year, "cash": 0.0, "stock": 0.0, "times": 0, "ex_dates": []})
        y["cash"] += cash
        y["stock"] += stock
        y["times"] += 1
        y["ex_dates"].append(ex)
    first = as_of.year - years + 1
    out = [v for k, v in by_year.items() if k >= first]
    for y in out:
        y["cash"], y["stock"] = round(y["cash"], 4), round(y["stock"], 4)
        y["ex_dates"].sort()
    for y in out:
        y["in_progress"] = y["year"] == as_of.year  # the year is not over: more payouts may follow
    return sorted(out, key=lambda y: y["year"], reverse=True)


def yield_position(yields: pd.Series, th: dict[str, Any]) -> dict[str, Any] | None:
    """Where today's dividend yield sits in its own history (same window as valuation).

    FinMind reports 0 when there is no dividend; those days are kept, they are real.
    """
    s = yields.dropna().sort_index()
    if s.empty:
        return None
    window = s[s.index >= s.index[-1] - pd.DateOffset(years=th["years"])]
    if len(window) < th["min_history_days"]:
        return None
    if not (window > 0).any():
        return None  # no cash dividend in the window (2646, 6919, 6949): there is no position to describe
    current = float(window.iloc[-1])
    pct = percentile_rank(window, current)
    # a high yield means a low price relative to dividends: the price position is the mirror image
    return {"current": current / 100, "percentile": pct, "zone": position_label(pct, th), "price_zone": position_label(1 - pct, th)}


def next_ex_dividend(preview: Iterable[dict[str, Any]], code: str, as_of: pd.Timestamp) -> dict[str, Any] | None:
    """Earliest announced ex-date on or after `as_of` for this stock."""
    upcoming = [r for r in preview if r["code"] == code and pd.Timestamp(r["ex_date"]) >= as_of]
    if not upcoming:
        return None
    r = min(upcoming, key=lambda x: x["ex_date"])
    return {"ex_date": r["ex_date"], "cash": r["cash"] or None, "kind": r["kind"]}


def dividend_events(rows: Iterable[dict[str, Any]], close: pd.Series, years: int, as_of: pd.Timestamp,
                    max_fill_days: int = 250) -> list[dict[str, Any]]:
    """One row per ex-date, most recent first: amounts, cash payment date, the ex-date reference
    price and how many trading days the close took to get back to the pre-ex-date close.

    `close`: raw (unadjusted) daily closes indexed by date. The reference price uses the exchange
    formula (previous close - cash) / (1 + stock / 10), stock dividend in NTD per share of par 10.
    `fill_days` is None while the close has not reached the previous close yet (or after
    `max_fill_days` trading days), and also when there is no close before the ex-date.
    """
    s = close.dropna().sort_index()
    first = as_of.year - years + 1
    by_date: dict[str, dict[str, Any]] = {}
    for r in rows:
        cash, stock = cash_per_share(r), stock_per_share(r)
        ex = r.get("CashExDividendTradingDate") or r.get("StockExDividendTradingDate")
        if not ex or (cash <= 0 and stock <= 0) or pd.Timestamp(ex).year < first:
            continue
        e = by_date.setdefault(ex, {"ex_date": ex, "cash": 0.0, "stock": 0.0, "pay_date": None})
        e["cash"] += cash
        e["stock"] += stock
        e["pay_date"] = e["pay_date"] or (r.get("CashDividendPaymentDate") or None)
    out = []
    for ex, e in by_date.items():
        t = pd.Timestamp(ex)
        before = s[s.index < t]
        after = s[s.index >= t]
        prev = float(before.iloc[-1]) if len(before) else None
        ref = (prev - e["cash"]) / (1 + e["stock"] / 10) if prev is not None else None
        fill_days = None
        if prev is not None and len(after):
            reached = after.iloc[:max_fill_days] >= prev
            if reached.any():
                fill_days = int(reached.to_numpy().argmax()) + 1
        out.append({
            "ex_date": ex,
            "cash": round(e["cash"], 4),
            "stock": round(e["stock"], 4),
            "pay_date": e["pay_date"],
            "prev_close": prev,
            "reference_price": round(ref, 2) if ref is not None else None,
            "fill_days": fill_days,
            "upcoming": t > as_of,
        })
    return sorted(out, key=lambda x: x["ex_date"], reverse=True)
