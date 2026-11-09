"""Daily market report (spec 5.2) built only from data already on the site. Pure functions.

Six sections in a fixed order; every sentence states a value or a change that is in the
inputs, plus scheduled dates. No inference about what comes next (spec article 1).
Wording templates live in copy_zh_tw.yaml (report section).
"""

from __future__ import annotations

from typing import Any


def _pct(x: float) -> str:
    return f"{x * 100:+.1f}%"


def _abs_pct(x: float) -> str:
    return f"{abs(x) * 100:.1f}%"


def _yi(x: float) -> str:
    return f"{x / 1e8:,.1f}"


def build_report(m: dict[str, Any], tpex: dict[str, Any] | None, earnings: dict[str, Any] | None, copy: dict) -> dict[str, Any]:
    """m: the market document (market.json) before the report is added."""
    c = copy["report"]
    up = lambda x: c["up"] if x > 0 else c["down"] if x < 0 else c["flat"]  # noqa: E731
    sections: list[dict[str, Any]] = []

    def add(key: str, lines: list[str]) -> None:
        if lines:
            sections.append({"key": key, "title": c[f"title_{key}"], "lines": lines})

    # 1. trend
    lines = []
    idx = m.get("index")
    if idx and idx.get("change") is not None:
        lines.append(c["taiex"].format(close=f"{idx['close']:,.2f}", direction=up(idx["change"]), points=f"{abs(idx['change']):,.2f}",
                                       pct=_abs_pct(idx["change_pct"]), ytd=_pct(idx["ytd"])))
    periods = {p["days"]: p for p in (m.get("periods") or {}).get("items", [])}
    if 5 in periods and 20 in periods and 60 in periods:
        lines.append(c["taiex_periods"].format(d5=_pct(periods[5]["change"]), d20=_pct(periods[20]["change"]), d60=_pct(periods[60]["change"])))
    if idx and idx.get("from_high_52w") is not None and idx.get("from_low_52w") is not None:
        lines.append(c["taiex_high"].format(from_high=_pct(idx["from_high_52w"]), from_low=_pct(idx["from_low_52w"])))
    if tpex:
        lines.append(c["tpex"].format(close=f"{tpex['close']:,.2f}", direction=up(tpex["change"]), pct=_abs_pct(tpex["change_pct"])))
    add("trend", lines)

    # 2. US and global
    lines = [c["us_index"].format(name=u["name"], close=f"{u['close']:,.2f}", day=_pct(u["change_1d"]) if u.get("change_1d") is not None else "—",
                                  pct=_pct(u["change"])) for u in m.get("us", [])]
    if m.get("vix"):
        lines.append(c["vix"].format(close=f"{m['vix']['close']:.2f}", pct=_pct(m["vix"]["change"])))
    add("global", lines)

    # 3. fundamentals
    lines = []
    cy = m.get("cycle")
    if cy:
        lines.append(c["cycle"].format(month=cy["month"], signal=cy["signal"], score=f"{cy['score']:g}"))
    if earnings:
        lines.append(c["earnings"].format(period=earnings["period"], count=earnings["count"], revenue=_pct(earnings["revenue_yoy_median"]),
                                          share=f"{earnings['eps_growth_share'] * 100:.0f}%"))
    mv = m.get("valuation") or {}
    if mv.get("pe"):
        lines.append(c["valuation"].format(pe=f"{mv['pe']['current']:.2f}", pct=f"{mv['pe']['percentile'] * 100:.1f}%"))
    add("fundamentals", lines)

    # 4. flows
    lines = []
    f = m.get("foreign")
    if f:
        lines.append(c["foreign"].format(net=_yi(f["net"]), sum5=_yi(next((s["net"] for s in f["sums"] if s["days"] == 5), 0))))
    t = m.get("trust")
    if t:
        lines.append(c["trust"].format(net=_yi(t["net"])))
    d = m.get("dealer")
    if d:
        lines.append(c["dealer"].format(net=_yi(d["net"])))
    mg, sh = m.get("margin"), m.get("short")
    if mg:
        lines.append(c["margin"].format(balance=_yi(mg["balance"]), change=_yi(mg["balance"] - mg["prev"])))
    if sh:
        lines.append(c["short"].format(balance=f"{sh['balance']:,.0f}", change=f"{sh['balance'] - sh['prev']:+,.0f}"))
    fu = m.get("futures")
    if fu:
        fo = next((i for i in fu["investors"] if i["key"] == "foreign"), None)
        if fo and fo["change_1d"] is not None:
            lines.append(c["futures"].format(net=f"{fo['net']:+,.0f}", change=f"{fo['change_1d']:+,.0f}"))
    add("flows", lines)

    # 5. macro and policy: the next scheduled releases only
    events = [e for e in m.get("events_3m", []) if e["kind"] == "macro"]
    add("macro", [c["macro"].format(date=e["date"][5:].replace("-", "/"), weekday=e["weekday"], name=e["name"]) for e in events[:4]])

    # 6. this week's reminders: everything scheduled in the next 7 days
    soon = [e for e in m.get("events_3m", []) if e["soon"]]
    add("events", [c["event"].format(date=e["date"][5:].replace("-", "/"), weekday=e["weekday"], name=e["name"]) for e in soon[:8]]
        or [c["no_events"]])
    # the earnings snapshot as numbers too, for the page's tiles (the rest is already in m)
    return {"sections": sections, "earnings": earnings}


def earnings_snapshot(stocks: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Latest-quarter revenue growth median and the share of companies with rising TTM EPS (supported stocks)."""
    rev, eps, periods = [], [], []
    for s in stocks:
        g = next((h for h in s.get("health", []) if h["dimension"] == "growth"), None)
        if not g:
            continue
        if g["values"].get("revenue_yoy") is not None:
            rev.append(g["values"]["revenue_yoy"])
        if g["values"].get("eps_ttm_yoy") is not None:
            eps.append(g["values"]["eps_ttm_yoy"])
        if s.get("financials_period"):
            periods.append(s["financials_period"])
    if len(rev) < 10 or not eps:
        return None
    rev.sort()
    mid = len(rev) // 2
    median = rev[mid] if len(rev) % 2 else (rev[mid - 1] + rev[mid]) / 2
    return {"period": max(set(periods), key=periods.count), "count": len(rev), "revenue_yoy_median": median,
            "eps_growth_share": sum(1 for x in eps if x > 0) / len(eps)}
