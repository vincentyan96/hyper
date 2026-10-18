"""ETF facts: total return with distributions reinvested, trailing yield, payout frequency. Pure functions.

Prices and cash distributions must be on the current unit basis (splits applied),
the same series written for the DCA backtest.
"""

from __future__ import annotations

from typing import Any

import pandas as pd

PERIODS = {"ytd": None, "one_year": 1, "three_year": 3, "five_year": 5}


def _dated(s: pd.Series) -> pd.Series:
    """An empty Series has a non-datetime index; comparing it with timestamps fails."""
    return pd.Series(s.values, index=pd.DatetimeIndex(s.index), dtype=float).sort_index()


def total_return_index(prices: pd.Series, cash: pd.Series) -> pd.Series:
    """Value of one unit bought at the first price, distributions reinvested at the ex-date close."""
    prices = prices.dropna().sort_index()
    units = 1.0
    values = []
    cash = _dated(cash)
    for ts, price in prices.items():
        if ts in cash.index:
            units *= 1 + float(cash[ts]) / price
        values.append(units * price)
    return pd.Series(values, index=prices.index)


def period_returns(tr: pd.Series) -> dict[str, float | None]:
    """Total return over each period ending at the last date; None when history is too short."""
    as_of = tr.index[-1]
    last = float(tr.iloc[-1])
    out: dict[str, float | None] = {}
    for key, years in PERIODS.items():
        start = pd.Timestamp(as_of.year - 1, 12, 31) if years is None else as_of - pd.DateOffset(years=years)
        prior = tr[tr.index <= start]
        out[key] = last / float(prior.iloc[-1]) - 1 if len(prior) else None
    return out


def trailing_yield(prices: pd.Series, cash: pd.Series) -> float | None:
    """Cash distributed with ex-dates in the last 12 months / latest price."""
    prices = prices.dropna().sort_index()
    if prices.empty:
        return None
    as_of = prices.index[-1]
    cash = _dated(cash)
    recent = cash[(cash.index > as_of - pd.DateOffset(years=1)) & (cash.index <= as_of)]
    return float(recent.sum()) / float(prices.iloc[-1])


def payout_frequency(cash: pd.Series, as_of: pd.Timestamp) -> int:
    """Number of cash distributions with ex-dates in the last 12 months."""
    cash = _dated(cash)
    return int(((cash.index > as_of - pd.DateOffset(years=1)) & (cash.index <= as_of)).sum())


def frequency_key(times: int) -> str:
    """monthly / quarterly / semiannual / annual / none / other (copy keys)."""
    if times >= 11:
        return "monthly"
    return {0: "none", 1: "annual", 2: "semiannual", 4: "quarterly"}.get(times, "other")


def etf_summary(prices: pd.Series, cash: pd.Series, years: int) -> dict[str, Any]:
    tr = total_return_index(prices, cash)
    as_of = prices.index[-1]
    window = prices[prices.index >= as_of - pd.DateOffset(years=years)]
    weekly = window.groupby(window.index.to_period("W")).tail(1)
    times = payout_frequency(cash, as_of)
    return {
        "as_of": as_of.strftime("%Y-%m-%d"),
        "close": float(prices.iloc[-1]),
        "listed_since": prices.index[0].strftime("%Y-%m-%d"),
        "returns": period_returns(tr),
        "trailing_yield": trailing_yield(prices, cash),
        "payouts_12m": times,
        "frequency": frequency_key(times),
        "series": [{"date": d.strftime("%Y-%m-%d"), "close": round(float(v), 2)} for d, v in weekly.items()],
    }
