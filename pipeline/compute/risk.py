"""Risk tab facts: credit (borrowing) figures, a stress test against the market's worst stretches,
and the peer group's numbers. Pure functions; they report past figures only."""

from __future__ import annotations

import math
import statistics
from typing import Any, Iterable, Mapping

import pandas as pd

BORROWINGS = ("ShorttermBorrowings", "LongtermBorrowings", "BondsPayable")


def _val(row: pd.Series, key: str) -> float:
    v = row.get(key)
    return float(v) if v is not None and not pd.isna(v) else 0.0


def _period(label: Any) -> str:
    """2026-06-30 -> 2026Q2; other labels as they are."""
    try:
        t = pd.Timestamp(label)
    except (ValueError, TypeError):
        return str(label)
    return f"{t.year}Q{t.quarter}"


def credit_risk(balance: pd.DataFrame) -> dict[str, Any] | None:
    """From the latest balance sheet (NT$): interest-bearing borrowings (short- and long-term loans
    and bonds) against total assets, cash against short-term loans, and cash minus borrowings."""
    if balance.empty or "TotalAssets" not in balance.columns:
        return None
    row = balance.iloc[-1]
    assets = _val(row, "TotalAssets")
    if assets <= 0:
        return None
    borrowings = sum(_val(row, k) for k in BORROWINGS)
    short = _val(row, "ShorttermBorrowings")
    cash = _val(row, "CashAndCashEquivalents")
    return {
        "period": _period(balance.index[-1]),
        "total_assets": assets,
        "borrowings": borrowings,
        "borrowing_ratio": borrowings / assets,
        "short_borrowings": short,
        "cash": cash,
        # None when there are no short-term loans to cover
        "cash_to_short": cash / short if short > 0 else None,
        "net_cash": cash - borrowings,
    }


def credit_moods(credit: Mapping[str, Any] | None, th: Mapping[str, Any]) -> dict[str, str] | None:
    """偏正面 / 中性 / 偏負面 (green / yellow / red) for the three credit figures, from
    thresholds.yaml risk.credit. Describes the balance sheet only."""
    if not credit:
        return None
    br = th["borrowing_ratio"]
    ratio = credit["borrowing_ratio"]
    borrowing = "green" if ratio < br["good_below"] else "red" if ratio > br["bad_above"] else "yellow"
    cs = th["cash_to_short"]
    cover = credit["cash_to_short"]
    cash = "green" if cover is None or cover >= cs["good_at_least"] else "red" if cover < cs["bad_below"] else "yellow"
    net = credit["net_cash"]
    net_debt_share = -net / credit["total_assets"] if credit.get("total_assets") else 0.0
    net_mood = "green" if net >= 0 else "red" if net_debt_share > th["net_debt_to_assets_bad_above"] else "yellow"
    return {"borrowing_ratio": borrowing, "cash_to_short": cash, "net_cash": net_mood}


def stress_test(close: pd.Series, market: pd.Series, window: int = 20, episodes: int = 3,
                beta_days: int = 250, chart_days: int = 250) -> dict[str, Any] | None:
    """`close`: the stock's daily close on the current share basis; `market`: TAIEX close.
    Returns the market's worst non-overlapping `window`-day declines within the stock's history
    with the stock's change over the same days, the one-year beta, and the one-year drawdown path."""
    df = pd.concat({"s": close, "m": market}, axis=1, join="inner").dropna()
    df = df[(df["s"] > 0) & (df["m"] > 0)]
    if len(df) <= window + 1:
        return None
    m_ret = df["m"] / df["m"].shift(window) - 1
    s_ret = df["s"] / df["s"].shift(window) - 1
    picked: list[dict[str, Any]] = []
    taken: list[int] = []
    for end, v in m_ret.dropna().sort_values().items():
        i = df.index.get_loc(end)
        if any(abs(i - j) < window for j in taken):
            continue
        taken.append(i)
        picked.append({
            "start": df.index[i - window].strftime("%Y-%m-%d"),
            "end": end.strftime("%Y-%m-%d"),
            "market": float(v),
            "stock": float(s_ret.loc[end]),
        })
        if len(picked) == episodes:
            break
    daily = df.pct_change().dropna().tail(beta_days)
    var = float(daily["m"].var())
    beta = float(daily["s"].cov(daily["m"]) / var) if var > 0 and len(daily) > 20 else None
    year = df["s"].tail(chart_days)
    dd = year / year.cummax() - 1
    # one point a week keeps the file small; the deepest and the last day are always included
    keep = set(dd.index[::5]) | {dd.idxmin(), dd.index[-1]}
    points = dd[dd.index.isin(keep)]
    return {
        "window": window,
        "episodes": picked,
        "beta": beta if beta is None or math.isfinite(beta) else None,
        "drawdown": [{"date": d.strftime("%Y-%m-%d"), "value": round(float(v), 4)} for d, v in points.items()],
    }


def group_risk(code: str, members: Iterable[Mapping[str, Any]]) -> dict[str, Any] | None:
    """The peer group's medians next to this stock: revenue growth (latest quarter, year on year)
    and one-year price change. `members`: built stock documents of the group, this stock included."""
    def revenue(d: Mapping[str, Any]) -> float | None:
        for item in d.get("health") or []:
            if item.get("dimension") == "growth":
                return (item.get("values") or {}).get("revenue_yoy")
        return None

    def year(d: Mapping[str, Any]) -> float | None:
        return ((d.get("technical") or {}).get("returns") or {}).get("250")

    docs = list(members)
    if len(docs) < 2:
        return None
    me = next((d for d in docs if d["code"] == code), None)
    rev = [v for d in docs if (v := revenue(d)) is not None]
    ret = [v for d in docs if (v := year(d)) is not None]
    return {
        "count": len(docs),
        "revenue_yoy_median": statistics.median(rev) if rev else None,
        "return_250_median": statistics.median(ret) if ret else None,
        "revenue_yoy": revenue(me) if me else None,
        "return_250": year(me) if me else None,
    }
