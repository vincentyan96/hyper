"""Price facts for the technical tab and the watchlist views: moving averages, returns, volume
ratio, one-year range, volatility and drawdown. Pure functions; they describe positions and
changes only, never a signal."""

from __future__ import annotations

import math
from typing import Any

import pandas as pd

TRADING_DAYS = 250


def _ret(close: pd.Series, days: int) -> float | None:
    return float(close.iloc[-1] / close.iloc[-1 - days] - 1) if len(close) > days else None


def technical_summary(close: pd.Series, volume: pd.Series, cfg: dict[str, Any],
                      high: float | None = None, low: float | None = None, prev_raw: float | None = None) -> dict[str, Any] | None:
    """`close` and `volume` are daily and on the current share basis; `high`, `low` and `prev_raw`
    are the last day's raw high and low and the previous raw close, for the day's amplitude."""
    close = close.dropna().sort_index()
    close = close[close > 0]
    if len(close) < 2:
        return None
    last = float(close.iloc[-1])
    ma = []
    for d in cfg["ma_days"]:
        if len(close) >= d:
            value = float(close.tail(d).mean())
            ma.append({"days": d, "value": value, "gap": last / value - 1})
    vol = volume.dropna().sort_index()
    n = cfg["volume_avg_days"]
    ratio = None
    if len(vol) > n and float(vol.iloc[-1 - n:-1].mean()) > 0:
        ratio = float(vol.iloc[-1] / vol.iloc[-1 - n:-1].mean())
    year = close.tail(cfg["year_days"])
    hi, lo = float(year.max()), float(year.min())
    chart = close.tail(cfg["chart_days"])
    ma20 = close.rolling(20).mean().reindex(chart.index)
    ma60 = close.rolling(60).mean().reindex(chart.index)
    return {
        "date": close.index[-1].strftime("%Y-%m-%d"),
        "close": last,
        "ma": ma,
        "returns": {str(d): _ret(close, d) for d in cfg["return_days"]},
        "volume_lots": float(vol.iloc[-1]) / 1000 if len(vol) else None,
        "volume_ratio": ratio,
        "amplitude": (high - low) / prev_raw if high and low and prev_raw else None,
        "year_high": hi,
        "year_low": lo,
        "year_position": (last - lo) / (hi - lo) if hi > lo else None,
        "series": [
            {"date": d.strftime("%Y-%m-%d"), "close": round(float(c), 2),
             "ma20": None if pd.isna(a) else round(float(a), 2), "ma60": None if pd.isna(b) else round(float(b), 2)}
            for d, c, a, b in zip(chart.index, chart.values, ma20.values, ma60.values)
        ],
    }


def risk_summary(close: pd.Series, days: int) -> dict[str, Any] | None:
    """Annualised volatility, deepest drawdown and worst day over the last `days` closes."""
    close = close.dropna().sort_index()
    close = close[close > 0].tail(days + 1)
    if len(close) < 21:
        return None
    rets = close.pct_change().dropna()
    peak = close.cummax()
    dd = close / peak - 1
    trough = dd.idxmin()
    peak_date = close.loc[:trough].idxmax()
    worst = rets.idxmin()
    window = close.iloc[1:]  # the same `days` closes the returns cover
    hi, lo = window.idxmax(), window.idxmin()
    return {
        # one-year range on the current share basis, for the high / low / now bar
        "high": float(window.loc[hi]),
        "high_date": hi.strftime("%Y-%m-%d"),
        "low": float(window.loc[lo]),
        "low_date": lo.strftime("%Y-%m-%d"),
        "last": float(window.iloc[-1]),
        "days": len(rets),
        "volatility": float(rets.std() * math.sqrt(TRADING_DAYS)),
        "max_drawdown": float(dd.min()),
        "drawdown_from": peak_date.strftime("%Y-%m-%d"),
        "drawdown_to": trough.strftime("%Y-%m-%d"),
        "current_drawdown": float(dd.iloc[-1]),
        "worst_day": float(rets.min()),
        "worst_day_date": worst.strftime("%Y-%m-%d"),
    }
