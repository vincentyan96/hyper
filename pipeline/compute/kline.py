"""Daily candles for the stock page's K-line chart. Pure function.

Prices are put on the current share basis (split, reduction and stock dividend events divided
out, as for every other price on the site) so the chart has no jumps; volume is in lots on the
same basis. Weekly and monthly candles and the indicators are computed in the browser
(web/lib/kline/)."""

from __future__ import annotations

from typing import Any

import pandas as pd

LOT = 1000


def kline_payload(rows: list[dict], factor: pd.Series, foreign: dict[str, float]) -> dict[str, list[Any]]:
    """`rows`: FinMind daily prices (open / max / min / close in NT$, Trading_Volume in shares);
    `factor`: cumulative share-event factor by date (transform.adjust.cumulative_factor);
    `foreign`: {date: foreign net buy in lots, put on the same share basis as the volume}.
    Days without a full price are left out."""
    out: dict[str, list[Any]] = {k: [] for k in ("date", "open", "high", "low", "close", "volume", "vwap", "foreign")}
    for r in rows:
        prices = [r.get(k) for k in ("open", "max", "min", "close")]
        if any(not p or p <= 0 for p in prices):
            continue
        day = r["date"]
        f = float(factor.get(pd.Timestamp(day), 1.0))
        o, h, low, c = (round(p / f, 2) for p in prices)
        # FinMind's open of some stocks before they listed on TWSE lies outside the day's range
        # (docs/data-sources.md A.16); keep the candle consistent. No indicator uses the open.
        o = min(max(o, low), h)
        out["date"].append(day)
        out["open"].append(o)
        out["high"].append(h)
        out["low"].append(low)
        out["close"].append(c)
        shares = r.get("Trading_Volume") or 0
        out["volume"].append(round(shares * f / LOT))
        # the day's volume-weighted average price: turnover ÷ shares traded, on the same basis
        money = r.get("Trading_money") or 0
        out["vwap"].append(round(money / shares / f, 2) if shares > 0 and money > 0 else None)
        net = foreign.get(day)
        out["foreign"].append(round(net * f) if net is not None else None)
    return out


def index_kline_payload(rows: list[dict], foreign: dict[str, float]) -> dict[str, list[Any]]:
    """Daily TAIEX candles for the index detail page. `rows`: FinMind TAIEX daily prices
    (Trading_money in NT$); `foreign`: {date: foreign net buy in NT$}. Volume and foreign
    net buy are written in 億元 (one decimal), as everywhere else on the market page."""
    out: dict[str, list[Any]] = {k: [] for k in ("date", "open", "high", "low", "close", "volume", "foreign")}
    for r in rows:
        prices = [r.get(k) for k in ("open", "max", "min", "close")]
        if any(not p or p <= 0 for p in prices):
            continue
        day = r["date"]
        o, h, low, c = (round(p, 2) for p in prices)
        out["date"].append(day)
        out["open"].append(o)
        out["high"].append(h)
        out["low"].append(low)
        out["close"].append(c)
        out["volume"].append(round((r.get("Trading_money") or 0) / 1e8, 1))
        net = foreign.get(day)
        out["foreign"].append(round(net / 1e8, 1) if net is not None else None)
    return out
