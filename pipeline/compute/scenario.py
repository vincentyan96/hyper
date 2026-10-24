"""Inputs of the watchlist's valuation scenarios (估值定價): three EPS figures from the company's
own reported results and three P/E multiples from its own five-year history. Pure function.
The page multiplies the pair the reader picks; nothing here is a forecast or a target price."""

from __future__ import annotations

from typing import Any


def scenario_inputs(quarter_eps: list[float], band_levels: list[float] | None) -> dict[str, Any] | None:
    """`quarter_eps`: single-quarter EPS, oldest first (current share basis); `band_levels`: P/E at
    the 10/25/50/75/90th percentiles of the last five years. Low / base / high EPS: the lowest
    four-quarter total of the last two years, the latest four-quarter total, and the larger of
    that and the latest quarter × 4. P/E: the 25th, 50th and 75th percentiles."""
    if len(quarter_eps) < 4 or not band_levels or len(band_levels) != 5:
        return None
    ttm = [sum(quarter_eps[i - 3:i + 1]) for i in range(3, len(quarter_eps))]
    base = ttm[-1]
    if base <= 0:
        return None
    return {
        "eps": {"low": min(ttm[-5:]), "base": base, "high": max(base, quarter_eps[-1] * 4)},
        "pe": {"low": band_levels[1], "base": band_levels[2], "high": band_levels[3]},
    }
