"""Listed-market margin balance and foreign investor net buying. Pure functions.

Facts only: levels, changes and sums over fixed windows; no labels such as
"overheated" (PLAN.md section 2).
"""

from __future__ import annotations

from typing import Any

import pandas as pd

from compute.valuation import percentile_rank

# FinMind names; 外資及陸資合計 = 外資及陸資（不含外資自營商）+ 外資自營商, as the exchange reports it
FOREIGN = ("Foreign_Investor", "Foreign_Dealer_Self")
TRUST = ("Investment_Trust",)
# 自營商合計 = 自行買賣 + 避險, as the exchange reports it
DEALER = ("Dealer_self", "Dealer_Hedging")
# TaiwanFuturesInstitutionalInvestors names
FUTURES_INVESTORS = {"foreign": "外資", "trust": "投信", "dealer": "自營商"}


def _by_name(rows: list[dict[str, Any]], name: str, field: str) -> pd.Series:
    pts = {pd.Timestamp(r["date"]): float(r[field]) for r in rows if r.get("name") == name and r.get(field) is not None}
    return pd.Series(pts, dtype=float).sort_index()


def week_days(values: pd.Series) -> dict[str, Any] | None:
    """Daily amounts in the calendar week of the last data day, with their total."""
    s = values.dropna().sort_index()
    if s.empty:
        return None
    monday = s.index[-1].normalize() - pd.Timedelta(days=s.index[-1].weekday())
    week = s[s.index >= monday]
    return {"days": [{"date": d.strftime("%Y-%m-%d"), "value": float(v)} for d, v in week.items()], "total": float(week.sum())}


def year_ends(values: pd.Series) -> list[dict[str, Any]]:
    """The last value of each finished year (every year before the latest data day's)."""
    s = values.dropna().sort_index()
    if s.empty:
        return []
    done = s[s.index.year < s.index[-1].year]
    # a year whose data stops before December has no year-end value
    last = [part for _, part in done.groupby(done.index.year) if part.index[-1].month == 12]
    return [{"year": int(p.index[-1].year), "date": p.index[-1].strftime("%Y-%m-%d"), "value": round(float(p.iloc[-1]), 2)} for p in last]


def margin_summary(rows: list[dict[str, Any]], years: int, recent_days: int) -> dict[str, Any] | None:
    """Margin purchase balance in NTD (MarginPurchaseMoney.TodayBalance)."""
    bal = _by_name(rows, "MarginPurchaseMoney", "TodayBalance")
    bal = bal[bal > 0]
    if len(bal) <= recent_days:
        return None
    as_of = bal.index[-1]
    window = bal[bal.index >= as_of - pd.DateOffset(years=years)]
    current = float(bal.iloc[-1])
    before = float(bal.iloc[-1 - recent_days])
    weekly = window.groupby(window.index.to_period("W")).tail(1)
    margin_lots = _by_name(rows, "MarginPurchase", "TodayBalance")
    short_lots = _by_name(rows, "ShortSale", "TodayBalance")
    lots_day = margin_lots.index[-1] if len(margin_lots) else None
    short = float(short_lots.get(lots_day)) if lots_day is not None and lots_day in short_lots.index else None
    short_prev = float(short_lots.iloc[-2]) if len(short_lots) > 1 else None
    return {
        "margin_lots": float(margin_lots.iloc[-1]) if len(margin_lots) else None,
        "short_lots": short,
        "short_change_1d": short - short_prev if short is not None and short_prev is not None else None,
        # 券資比 = short balance / margin balance, both in lots
        "short_ratio": short / float(margin_lots.iloc[-1]) if short is not None and len(margin_lots) and margin_lots.iloc[-1] else None,
        "as_of": as_of.strftime("%Y-%m-%d"),
        "balance": current,
        "change_1d": current - float(bal.iloc[-2]),
        "change_recent": current - before,
        "change_recent_pct": current / before - 1,
        "recent_days": recent_days,
        "percentile": percentile_rank(window, current),
        "high": float(window.max()),
        "high_date": window.idxmax().strftime("%Y-%m-%d"),
        "low": float(window.min()),
        "low_date": window.idxmin().strftime("%Y-%m-%d"),
        "years": round((window.index[-1] - window.index[0]).days / 365.25, 1),
        "series": [{"date": d.strftime("%Y-%m-%d"), "value": round(float(v) / 1e8, 2)} for d, v in weekly.items()],
    }


def foreign_summary(rows: list[dict[str, Any]], days: int, sums: tuple[int, ...], names: tuple[str, ...] = FOREIGN,
                    periods: tuple[int, ...] = (), years: int = 5) -> dict[str, Any] | None:
    """Daily net buy (buy - sell, NTD) of one investor group: foreign and mainland investors by default, TRUST or DEALER.
    `net` is the latest trading day, `prev` the one before. Each of `periods` (trading days) carries the
    period's total and its buy / sell days, with the range of every same-length total in the last `years`
    years, laid out like the margin balance periods."""
    net = None
    for name in names:
        s = _by_name(rows, name, "buy") - _by_name(rows, name, "sell")
        net = s if net is None else net.add(s, fill_value=0)
    if net is None or net.empty:
        return None
    net = net.dropna().sort_index()
    as_of = net.index[-1]
    ytd = net[net.index.year == as_of.year]
    recent = net.iloc[-days:]
    return {
        "as_of": as_of.strftime("%Y-%m-%d"),
        "net": float(net.iloc[-1]),
        "prev": float(net.iloc[-2]) if len(net) > 1 else None,
        "sums": [{"days": n, "net": float(net.iloc[-n:].sum())} for n in sums if len(net) >= n],
        "ytd": float(ytd.sum()),
        "buy_days": int((recent > 0).sum()),
        "sell_days": int((recent < 0).sum()),
        "days": len(recent),
        "series": [{"date": d.strftime("%Y-%m-%d"), "value": round(float(v) / 1e8, 2)} for d, v in recent.items()],
        "years": years,
        "week": week_days(net),
        "periods": _net_periods(net[net.index >= as_of - pd.DateOffset(years=years)], periods),
    }


def _net_periods(net: pd.Series, periods: tuple[int, ...]) -> list[dict[str, Any]]:
    out = []
    for n in periods:
        if len(net) < n:
            continue
        totals = net.rolling(n).sum().dropna()
        cur = float(totals.iloc[-1])
        last = net.iloc[-n:]
        out.append({"days": n, "net": cur, "buy_days": int((last > 0).sum()), "sell_days": int((last < 0).sum()),
                    "low": float(totals.min()), "high": float(totals.max()),
                    "percentile": float((totals < cur).mean())})
    return out


def futures_summary(rows: list[dict[str, Any]], days: int, recent_days: int, periods: tuple[int, ...] = ()) -> dict[str, Any] | None:
    """Net open interest (long - short contracts) in TAIEX futures per institutional investor type.
    For foreign investors also the change over each of `periods` (trading days), the range since the
    first saved day, and the whole history for a line chart (like the margin balance)."""
    by: dict[str, dict[pd.Timestamp, float]] = {k: {} for k in FUTURES_INVESTORS}
    for r in rows:
        for key, name in FUTURES_INVESTORS.items():
            if name in str(r.get("institutional_investors", "")):
                d = pd.Timestamp(r["date"])
                by[key][d] = by[key].get(d, 0.0) + float(r["long_open_interest_balance_volume"]) - float(r["short_open_interest_balance_volume"])
    series = {k: pd.Series(v, dtype=float).sort_index() for k, v in by.items() if v}
    if "foreign" not in series or len(series["foreign"]) <= recent_days:
        return None
    out: dict[str, Any] = {"as_of": series["foreign"].index[-1].strftime("%Y-%m-%d"), "recent_days": recent_days, "investors": []}
    for key, s in series.items():
        out["investors"].append({
            "key": key,
            "net": float(s.iloc[-1]),
            "change_1d": float(s.iloc[-1] - s.iloc[-2]) if len(s) > 1 else None,
            "change_recent": float(s.iloc[-1] - s.iloc[-1 - recent_days]) if len(s) > recent_days else None,
        })
    whole = series["foreign"]
    f = whole.iloc[-days:]
    out["series"] = [{"date": d.strftime("%Y-%m-%d"), "value": float(v)} for d, v in f.items()]
    now = float(whole.iloc[-1])
    out["periods"] = [{"days": n, "change": now - float(whole.iloc[-1 - n])} for n in periods if len(whole) > n]
    out["low"], out["high"] = float(whole.min()), float(whole.max())
    out["week"] = week_days(whole.diff())  # daily changes of the foreign net position
    out["since"] = whole.index[0].strftime("%Y-%m-%d")
    out["history"] = [{"date": d.strftime("%Y-%m-%d"), "value": float(v)} for d, v in whole.items()]
    return out


def balance_summary(balance: pd.Series, years: int, periods: list[int]) -> dict[str, Any] | None:
    """Level, 5-year position and N-day changes of a balance (margin NTD or short lots).

    Each period's change is ranked among all changes of the same length in the window,
    so a 20-day rise can be read against past 20-day moves (spec 5.6).
    """
    s = balance.dropna()
    s = s[s > 0].sort_index()
    if len(s) < 2:
        return None
    as_of = s.index[-1]
    window = s[s.index >= as_of - pd.DateOffset(years=years)]
    weekly = window.groupby(window.index.to_period("W")).tail(1)
    out_periods = []
    for n in periods:
        if len(window) <= n:
            continue
        changes = (window / window.shift(n) - 1).dropna()
        cur = float(changes.iloc[-1])
        out_periods.append({
            "days": n,
            "change": float(window.iloc[-1] - window.iloc[-1 - n]),
            "pct": cur,
            "percentile": percentile_rank(changes, cur),
        })
    return {
        "as_of": as_of.strftime("%Y-%m-%d"),
        "balance": float(s.iloc[-1]),
        "prev": float(s.iloc[-2]),
        "percentile": percentile_rank(window, float(s.iloc[-1])),
        "high": float(window.max()),
        "high_date": window.idxmax().strftime("%Y-%m-%d"),
        "low": float(window.min()),
        "low_date": window.idxmin().strftime("%Y-%m-%d"),
        "years": round((window.index[-1] - window.index[0]).days / 365.25, 1),
        "series": [{"date": d.strftime("%Y-%m-%d"), "value": float(v)} for d, v in weekly.items()],
        "periods": out_periods,
        "week": week_days(s.diff()),
    }


def margin_and_short(rows: list[dict[str, Any]], years: int, periods: list[int]) -> tuple[dict | None, dict | None]:
    """Margin purchase balance (NTD) and short sale balance (lots) of the listed market."""
    return (balance_summary(_by_name(rows, "MarginPurchaseMoney", "TodayBalance"), years, periods),
            balance_summary(_by_name(rows, "ShortSale", "TodayBalance"), years, periods))
