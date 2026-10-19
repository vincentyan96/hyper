"""Market overview: index facts, valuation thermometer, industry overview. Pure functions.

Only facts and historical positions; no trend calls or technical indicators
(PLAN.md section 1 and 2).
"""

from __future__ import annotations

import statistics
from collections.abc import Iterable
from typing import Any

import pandas as pd

from compute.valuation import position_label


def _ret(now: float, before: float | None) -> float | None:
    return None if before is None or before <= 0 else now / before - 1


def index_summary(close: pd.Series, total_return: pd.Series, years: int) -> dict[str, Any]:
    """Level, period returns, distance from the 1-year high / low, and a weekly series."""
    close = close.dropna().sort_index()
    as_of = close.index[-1]
    last = float(close.iloc[-1])

    def on_or_before(s: pd.Series, ts: pd.Timestamp) -> float | None:
        prior = s[s.index <= ts]
        return float(prior.iloc[-1]) if len(prior) else None

    year_end = on_or_before(close, pd.Timestamp(as_of.year - 1, 12, 31))
    one_year = close[close.index > as_of - pd.DateOffset(years=1)]
    this_year = close[close.index.year == as_of.year]
    tr = total_return.dropna().sort_index()
    tr_window = tr[tr.index >= as_of - pd.DateOffset(years=years)]
    window = close[close.index >= as_of - pd.DateOffset(years=years)]
    weekly = window.groupby(window.index.to_period("W")).tail(1)
    return {
        "as_of": as_of.strftime("%Y-%m-%d"),
        "close": last,
        "change": last - float(close.iloc[-2]) if len(close) > 1 else None,
        "change_pct": _ret(last, float(close.iloc[-2])) if len(close) > 1 else None,
        "ytd": _ret(last, year_end),
        "one_year": _ret(last, on_or_before(close, as_of - pd.DateOffset(years=1))),
        "ytd_low": float(this_year.min()),
        "ytd_high": float(this_year.max()),
        "high_52w": float(one_year.max()),
        "low_52w": float(one_year.min()),
        "from_high_52w": last / float(one_year.max()) - 1,
        "from_low_52w": last / float(one_year.min()) - 1,
        "total_return_years": _ret(float(tr_window.iloc[-1]), float(tr_window.iloc[0])) if len(tr_window) > 1 else None,
        "years": years,
        "series": [{"date": d.strftime("%Y-%m-%d"), "close": round(float(v), 2)} for d, v in weekly.items()],
    }


def thermometer(percentiles: Iterable[float], th: dict[str, Any], bins: int = 10) -> dict[str, Any] | None:
    """Distribution of each stock's valuation percentile in its own history."""
    pct = [p for p in percentiles if p is not None]
    if not pct:
        return None
    median = statistics.median(pct)
    zones = {"low": 0, "mid": 0, "high": 0}
    for p in pct:
        zones[position_label(p, th)] += 1
    histogram = [0] * bins
    for p in pct:
        histogram[min(int(p * bins), bins - 1)] += 1
    return {"count": len(pct), "median": median, "zone": position_label(median, th), "zones": zones, "histogram": histogram}


def industry_overview(stocks: Iterable[dict[str, Any]], th: dict[str, Any]) -> list[dict[str, Any]]:
    """Per industry: number of stocks, median valuation percentile and zone counts.

    `stocks` items: {"industry", "percentile" (or None), "lights": [...]}.
    Sorted by median percentile, highest first; industries without any valuation last.
    """
    groups: dict[str, list[dict[str, Any]]] = {}
    for s in stocks:
        groups.setdefault(s["industry"], []).append(s)
    out = []
    for industry, members in groups.items():
        pct = [m["percentile"] for m in members if m["percentile"] is not None]
        zones = {"low": 0, "mid": 0, "high": 0}
        for p in pct:
            zones[position_label(p, th)] += 1
        median = statistics.median(pct) if pct else None
        out.append({
            "industry": industry,
            "count": len(members),
            "median": median,
            "zone": position_label(median, th) if median is not None else None,
            "zones": zones,
        })
    return sorted(out, key=lambda x: (x["median"] is None, -(x["median"] or 0), x["industry"]))
