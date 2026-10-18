"""Valuation position: historical P/E percentile and the P/E river chart.

Pure functions. Prices and EPS must already be on the current share basis.

A quarter's EPS only becomes known after it is published, so a day's TTM EPS
uses the latest quarter whose statutory filing deadline has passed
(Q1 May 15, Q2 Aug 14, Q3 Nov 14, Q4 Mar 31 of the next year). Using the
quarter-end date instead would leak future information into history.

When the current TTM EPS is not positive, the price-to-book ratio is used:
FinMind's daily PBR is a ratio, so it is unaffected by splits, and book value
per share on each day is price / PBR.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from transform.quarterly import quarter_of

FILING_DEADLINE = {1: (5, 15), 2: (8, 14), 3: (11, 14)}


def available_from(period_end: pd.Timestamp) -> pd.Timestamp:
    year, q = quarter_of(period_end)
    if q == 4:
        return pd.Timestamp(year + 1, 3, 31)
    month, day = FILING_DEADLINE[q]
    return pd.Timestamp(year, month, day)


def daily_per_share(quarterly: pd.Series, dates: pd.DatetimeIndex) -> pd.Series:
    """Map a quarterly per-share series (e.g. TTM EPS) onto trading days by availability."""
    q = quarterly.dropna().sort_index()
    known = pd.Series(q.values, index=[available_from(ts) for ts in q.index]).sort_index()
    known = known[~known.index.duplicated(keep="last")]
    return known.reindex(known.index.union(dates)).ffill().reindex(dates)


def percentile_rank(history: pd.Series, value: float) -> float:
    """Share of historical values at or below `value`, in [0, 1]."""
    h = history.dropna()
    return float((h <= value).mean()) if len(h) else float("nan")


def position_label(percentile: float, th: dict[str, Any]) -> str:
    if percentile < th["low_below"]:
        return "low"
    if percentile > th["high_above"]:
        return "high"
    return "mid"


def valuation(
    prices: pd.Series,
    eps_ttm_daily: pd.Series,
    pbr_daily: pd.Series,
    th: dict[str, Any],
) -> dict[str, Any]:
    """Compute the valuation block.

    prices, eps_ttm_daily and pbr_daily are indexed by trading day. PBR values of
    0 are treated as missing (FinMind uses 0 for "not available").
    """
    prices = prices.dropna().sort_index()
    if prices.empty:
        return {"available": False, "reason": "no_prices"}
    as_of = prices.index[-1]
    start = as_of - pd.DateOffset(years=th["years"])
    window = prices[prices.index >= start]
    short_history = prices.index[0] > start + pd.Timedelta(days=7)
    years = round((window.index[-1] - window.index[0]).days / 365.25, 1)

    eps = eps_ttm_daily.reindex(window.index)
    current_eps = eps.iloc[-1]
    if pd.notna(current_eps) and current_eps > 0:
        metric = "pe"
        per_share = eps.where(eps > 0)
    else:
        metric = "pb"
        pbr = pbr_daily.reindex(window.index).where(lambda s: s > 0)
        per_share = window / pbr

    ratio = (window / per_share).replace([np.inf, -np.inf], np.nan)
    history = ratio.dropna()
    if len(history) < th["min_history_days"] or pd.isna(ratio.iloc[-1]):
        return {"available": False, "reason": "insufficient_history", "metric": metric}

    current = float(ratio.iloc[-1])
    pct = percentile_rank(history, current)
    levels = np.percentile(history.values, th["band_percentiles"])
    bands = pd.DataFrame({p: per_share * lv for p, lv in zip(th["band_percentiles"], levels)})

    return {
        "available": True,
        "metric": metric,
        "as_of": as_of,
        "current": current,
        "percentile": pct,
        "label": position_label(pct, th),
        "band_levels": [float(v) for v in levels],
        "years": years,
        "short_history": bool(short_history),
        "series": _weekly_series(window, bands),
    }


def _weekly_series(prices: pd.Series, bands: pd.DataFrame) -> list[dict[str, Any]]:
    """Last trading day of each week, to keep the JSON small for the chart."""
    df = bands.copy()
    df["price"] = prices
    weekly = df.groupby(df.index.to_period("W")).tail(1)
    out = []
    for ts, row in weekly.iterrows():
        band_values = [None if pd.isna(row[p]) else round(float(row[p]), 2) for p in bands.columns]
        out.append({"date": ts.strftime("%Y-%m-%d"), "price": round(float(row["price"]), 2), "bands": band_values})
    return out
