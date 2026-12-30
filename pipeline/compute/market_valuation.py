"""Aggregate market P/E and P/B and their historical position. Pure functions.

There is no official open-data history of the market P/E, so two aggregates are built:

* universe_valuation: the stocks in config/universe.yaml over the valuation window,
  from the same current-basis prices and filing-date TTM EPS as the stock pages.
* full_market_day: every TWSE-listed common stock on one day, from the exchange's
  own per-stock P/E and P/B; accumulated daily until it has enough history.

Both use one definition:
  P/E = total market value of companies with positive TTM EPS / their total TTM net income
  P/B = total market value / total book value (companies with a P/B)
Market value = price x current common shares; with split-adjusted prices this stays
correct across splits and stock dividends.
"""

from __future__ import annotations

from typing import Any

import pandas as pd

from compute.market_flows import year_ends
from compute.valuation import percentile_rank, position_label

MIN_MEMBER_SHARE = 0.8


def _ratio(numerator: pd.DataFrame, denominator: pd.DataFrame, mask: pd.DataFrame) -> pd.Series:
    num = numerator.where(mask).sum(axis=1, min_count=1)
    den = denominator.where(mask).sum(axis=1, min_count=1)
    return (num / den).where(den > 0)


def _windows(series: pd.Series, windows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Position of the latest value within each look-back window (trading days or years).

    The percentile is the share of the window's earlier days strictly below the latest value, as the
    copy says ("higher than X% of the days"): the window's lowest value is 0%, its highest 100%.
    """
    s = series.dropna()
    out = []
    for w in windows:
        part = s.iloc[-w["days"]:] if "days" in w else s[s.index >= s.index[-1] - pd.DateOffset(years=w["years"])]
        if len(part) < 2:
            continue
        cur = float(part.iloc[-1])
        out.append({"key": w["key"], "percentile": float((part.iloc[:-1] < cur).mean()), "low": float(part.min()), "high": float(part.max()),
                    "count": len(part), "since": part.index[0].strftime("%Y-%m-%d")})
    return out


def _position(series: pd.Series, th: dict[str, Any]) -> dict[str, Any] | None:
    s = series.dropna()
    if len(s) < th["min_history_days"]:
        return None
    current = float(s.iloc[-1])
    pct = percentile_rank(s, current)
    weekly = s.groupby(s.index.to_period("W")).tail(1)
    return {
        "current": current,
        "percentile": pct,
        "zone": position_label(pct, th),
        "median": float(s.median()),
        "p25": float(s.quantile(0.25)),
        "p75": float(s.quantile(0.75)),
        "low": float(s.min()),
        "high": float(s.max()),
        "series": [{"date": d.strftime("%Y-%m-%d"), "value": round(float(v), 2)} for d, v in weekly.items()],
        "windows": _windows(s, th.get("windows", [])),
        "year_ends": year_ends(s),
    }


def universe_valuation(stocks: list[dict[str, Any]], th: dict[str, Any]) -> dict[str, Any] | None:
    """stocks: [{code, shares, prices, eps_ttm, pbr}] with daily Series on the current share basis.

    Only stocks with data from the start of the window to the last day are used, so the
    composition does not change inside the window. th: the valuation thresholds.
    "years" in the result is the window actually covered.
    """
    usable = [s for s in stocks if s.get("shares") and len(s["prices"].dropna())]
    if not usable:
        return None
    # the latest day on which nearly all stocks have a price: one market can publish a day
    # earlier than the other (TPEx before TWSE), and that partial day must not be the base
    last_dates = pd.Series([s["prices"].dropna().index[-1] for s in usable])
    as_of = max(d for d in last_dates.unique() if (last_dates >= d).mean() >= 0.9)
    usable = [{**s, "prices": s["prices"][s["prices"].index <= as_of]} for s in usable]
    # shorter data than the window: use all of it (as the stock pages do) and report the years
    start = max(as_of - pd.DateOffset(years=th["years"]), min(s["prices"].dropna().index[0] for s in usable))
    grace = pd.Timedelta(days=7)
    members = [
        s for s in usable
        if s["prices"].dropna().index[0] <= start + grace and s["prices"].dropna().index[-1] == as_of
    ]
    # too few stocks with a full history: the aggregate would not represent the market
    if len(members) < MIN_MEMBER_SHARE * len(usable):
        return None
    codes = [s["code"] for s in members]
    shares = pd.Series({s["code"]: s["shares"] for s in members})
    prices = pd.DataFrame({s["code"]: s["prices"] for s in members})
    prices = prices[prices.index >= start].sort_index()
    # trading days: when nearly every member has a price; suspended stocks keep their last price
    prices = prices[prices.notna().mean(axis=1) >= 0.9].ffill()
    days = prices.index
    eps = pd.DataFrame({s["code"]: s["eps_ttm"].reindex(days) for s in members})[codes]
    pbr = pd.DataFrame({s["code"]: s["pbr"].where(s["pbr"] > 0).reindex(days) for s in members})[codes]

    value = prices[codes] * shares[codes]
    pe = _ratio(value, eps * shares[codes], eps > 0)
    pb = _ratio(value, value / pbr, pbr > 0)

    all_value = sum(float(s["prices"].dropna().iloc[-1]) * s["shares"] for s in usable)
    member_value = float(value.iloc[-1].sum())
    return {
        "as_of": as_of.strftime("%Y-%m-%d"),
        "years": round((days[-1] - days[0]).days / 365.25, 1),
        "count": len(members),
        "universe_count": len(usable),
        "value_share": member_value / all_value if all_value else None,
        "profitable": int((eps.iloc[-1] > 0).sum()),
        "pe": _position(pe, th),
        "pb": _position(pb, th),
    }


def full_market_day(quotes: dict[str, dict[str, Any]], shares: dict[str, float]) -> dict[str, Any] | None:
    """One day's aggregate for the stocks in `shares` from the exchange's per-stock P/E and P/B.

    quotes: {code: {date, close, per, pbr}} (per is None for losses or zero EPS).
    """
    value = pe_value = earnings = pb_value = book = 0.0
    n_pe = n_pb = n = 0
    dates = set()
    for code, sh in shares.items():
        q = quotes.get(code)
        if not q or not q.get("close"):
            continue
        dates.add(q["date"])
        v = q["close"] * sh
        value += v
        n += 1
        if q.get("per") and q["per"] > 0:
            pe_value += v
            earnings += v / q["per"]
            n_pe += 1
        if q.get("pbr") and q["pbr"] > 0:
            pb_value += v
            book += v / q["pbr"]
            n_pb += 1
    if len(dates) != 1 or not earnings or not book:
        return None
    return {"date": dates.pop(), "pe": pe_value / earnings, "pb": pb_value / book, "count": n, "count_pe": n_pe, "count_pb": n_pb}
