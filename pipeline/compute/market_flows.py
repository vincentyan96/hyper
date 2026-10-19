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


def _by_name(rows: list[dict[str, Any]], name: str, field: str) -> pd.Series:
    pts = {pd.Timestamp(r["date"]): float(r[field]) for r in rows if r.get("name") == name and r.get(field) is not None}
    return pd.Series(pts, dtype=float).sort_index()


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
    return {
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


def foreign_summary(rows: list[dict[str, Any]], days: int, sums: tuple[int, ...]) -> dict[str, Any] | None:
    """Daily net buy (buy - sell, NTD) of foreign and mainland investors."""
    net = None
    for name in FOREIGN:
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
        "sums": [{"days": n, "net": float(net.iloc[-n:].sum())} for n in sums if len(net) >= n],
        "ytd": float(ytd.sum()),
        "buy_days": int((recent > 0).sum()),
        "sell_days": int((recent < 0).sum()),
        "days": len(recent),
        "series": [{"date": d.strftime("%Y-%m-%d"), "value": round(float(v) / 1e8, 2)} for d, v in recent.items()],
    }
