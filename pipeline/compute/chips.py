"""Institutional net buying and margin balances per stock (籌碼面). Pure functions.

FinMind rows: institutional buy / sell are in shares, one row per investor type per day;
margin balances and limits are in lots (張). Output amounts are in lots."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

LOT = 1000
# FinMind investor names grouped into the three official categories
GROUPS = {
    "Foreign_Investor": "foreign",
    "Foreign_Dealer_Self": "foreign",
    "Investment_Trust": "trust",
    "Dealer_self": "dealer",
    "Dealer_Hedging": "dealer",
}
KINDS = ("foreign", "trust", "dealer")


def daily_net(inst_rows: list[dict]) -> dict[str, dict[str, float]]:
    """{date: {foreign, trust, dealer}} net buy (buy - sell) in lots."""
    out: dict[str, dict[str, float]] = defaultdict(lambda: dict.fromkeys(KINDS, 0.0))
    for r in inst_rows:
        g = GROUPS.get(r.get("name", ""))
        if g:
            out[r["date"]][g] += ((r.get("buy") or 0) - (r.get("sell") or 0)) / LOT
    return dict(out)


def streak(values: list[float]) -> int:
    """Consecutive days at the end with the same sign: +3 = three net-buy days, -2 = two net-sell days."""
    n = 0
    for v in reversed(values):
        if v == 0 or (n and (v > 0) != (n > 0)):
            break
        n += 1 if v > 0 else -1
    return n


def chip_summary(inst_rows: list[dict], margin_rows: list[dict], cfg: dict[str, Any]) -> dict[str, Any] | None:
    net = daily_net(inst_rows)
    margin = {r["date"]: r for r in margin_rows}
    dates = sorted(set(net) | set(margin))
    if not dates:
        return None
    inst_dates = sorted(net)
    sums = {k: {str(d): sum(net[x][k] for x in inst_dates[-d:]) if len(inst_dates) >= d else None for d in cfg["sum_days"]}
            for k in KINDS}
    m_dates = sorted(margin)

    def bal(i: int, field: str) -> float | None:
        return float(margin[m_dates[i]][field]) if len(m_dates) >= -i else None

    def change(field: str, d: int) -> float | None:
        a, b = bal(-1, field), bal(-1 - d, field)
        return a - b if a is not None and b is not None else None

    last_m = margin[m_dates[-1]] if m_dates else None
    limit = float(last_m.get("MarginPurchaseLimit") or 0) if last_m else 0
    return {
        "date": dates[-1],
        "net": sums,
        "streak": {k: streak([net[x][k] for x in inst_dates]) for k in KINDS},
        "margin": None if not last_m else {
            "date": m_dates[-1],
            "balance": float(last_m["MarginPurchaseTodayBalance"]),
            "short": float(last_m["ShortSaleTodayBalance"]),
            "usage": float(last_m["MarginPurchaseTodayBalance"]) / limit if limit > 0 else None,
            "change": {str(d): change("MarginPurchaseTodayBalance", d) for d in cfg["sum_days"]},
            "short_change": {str(d): change("ShortSaleTodayBalance", d) for d in cfg["sum_days"]},
        },
        "series": [
            {"date": d, **{k: round(net[d][k]) for k in KINDS},
             "margin": float(margin[d]["MarginPurchaseTodayBalance"]) if d in margin else None}
            for d in dates[-cfg["chart_days"]:] if d in net
        ],
    }
