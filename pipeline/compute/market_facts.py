"""Facts for the top of the market page: multi-period history positions, US indices and VIX,
the week's economic calendar, and plain fact sentences about the latest week. Pure functions.

Only what happened and where it sits in history; no forecasts, scores or judgments
(PLAN.md section 2). Sentences are built from copy templates passed in.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import pandas as pd

WEEKDAYS = "一二三四五六日"


def period_positions(close: pd.Series, periods: list[int], years: int) -> list[dict[str, Any]]:
    """For each N trading days: the latest N-day change and how it ranks among all N-day changes
    ending in the last `years` years (overlapping windows, current one included)."""
    close = close.dropna().sort_index()
    if close.empty:
        return []
    start = close.index[-1] - pd.DateOffset(years=years)
    out = []
    for n in periods:
        if len(close) <= n:
            continue
        rets = (close / close.shift(n) - 1).dropna()
        rets = rets[rets.index >= start]
        current = float(rets.iloc[-1])
        out.append({
            "days": n,
            "change": current,
            "higher": float((rets > current).mean()),  # share of periods that rose more
            "lower": float((rets < current).mean()),  # share of periods that fell more / rose less
            "percentile": float((rets <= current).mean()),
            "count": int(len(rets)),
            "since": rets.index[0].strftime("%Y-%m-%d"),
        })
    return out


def _week_bounds(d: pd.Timestamp) -> tuple[pd.Timestamp, pd.Timestamp]:
    monday = d.normalize() - pd.Timedelta(days=d.weekday())
    return monday, monday + pd.Timedelta(days=6)


def week_change(close: pd.Series) -> dict[str, Any] | None:
    """Change over the calendar week of the last data point, vs the previous week's last close."""
    close = close.dropna().sort_index()
    if len(close) < 2:
        return None
    monday, sunday = _week_bounds(close.index[-1])
    before = close[close.index < monday]
    week = close[(close.index >= monday) & (close.index <= sunday)]
    if before.empty or week.empty:
        return None
    a, b = float(before.iloc[-1]), float(week.iloc[-1])
    return {"from": a, "to": b, "change": b / a - 1, "start": week.index[0].strftime("%Y-%m-%d"), "end": week.index[-1].strftime("%Y-%m-%d")}


def recent_change(close: pd.Series, days: int) -> dict[str, Any] | None:
    close = close.dropna().sort_index()
    if len(close) <= days:
        return None
    return {"close": float(close.iloc[-1]), "change": float(close.iloc[-1] / close.iloc[-1 - days] - 1),
            "change_1d": float(close.iloc[-1] / close.iloc[-2] - 1),
            "as_of": close.index[-1].strftime("%Y-%m-%d")}


def streak(net: pd.Series) -> dict[str, Any] | None:
    """Consecutive trading days at the end with the same sign of net buying."""
    net = net.dropna().sort_index()
    net = net[net != 0]
    if net.empty:
        return None
    sign = 1 if net.iloc[-1] > 0 else -1
    n = 0
    for v in reversed(net.tolist()):
        if (v > 0) != (sign > 0):
            break
        n += 1
    tail = net.iloc[-n:]
    return {"days": n, "side": "buy" if sign > 0 else "sell", "total": float(tail.sum()), "end": net.index[-1].strftime("%Y-%m-%d")}


def week_calendar(events: list[dict[str, Any]], today: date) -> dict[str, Any]:
    """Calendar events in today's Monday–Sunday week, plus the next event after this week."""
    monday = today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=6)

    def as_date(e: dict[str, Any]) -> date:
        d = e["date"]
        return d if isinstance(d, date) else date.fromisoformat(str(d))

    def out(e: dict[str, Any]) -> dict[str, Any]:
        d = as_date(e)
        return {"date": d.isoformat(), "weekday": WEEKDAYS[d.weekday()], "time": e.get("time"), "name": e["name"], "source": e.get("source")}

    ordered = sorted(events, key=as_date)
    this_week = [out(e) for e in ordered if monday <= as_date(e) <= sunday]
    later = [out(e) for e in ordered if as_date(e) > sunday]
    return {"week_start": monday.isoformat(), "week_end": sunday.isoformat(), "events": this_week, "next": later[0] if later else None}


def _md(iso: str) -> str:
    return f"{int(iso[5:7])}/{int(iso[8:10])}"


def _range(w: dict) -> str:
    """'10/12–10/16', or one date when the week so far has a single trading day."""
    return _md(w["start"]) if w["start"] == w["end"] else f"{_md(w['start'])}–{_md(w['end'])}"


def week_facts(*, taiex_week: dict | None, vix_week: dict | None, spx_week: dict | None,
               foreign_streak: dict | None, streak_min: int, others: dict[str, dict | None] | None = None) -> dict[str, Any]:
    """The same facts as fact_sentences, as numbers for the page's tiles; a short streak is left out.
    `others`: further indices the reader can put in a tile (TPEx, Dow, Nasdaq, PHLX Semiconductor)."""
    return {"taiex": taiex_week, "spx": spx_week, "vix": vix_week, **(others or {}),
            "foreign_streak": foreign_streak if foreign_streak and foreign_streak["days"] >= streak_min else None}


def fact_sentences(*, taiex_week: dict | None, vix_week: dict | None, spx_week: dict | None,
                   foreign_streak: dict | None, calendar: dict, streak_min: int, copy: dict) -> list[str]:
    """Plain sentences about what happened; templates in copy (events section)."""
    c = copy["events"]
    pct = lambda x: f"{abs(x) * 100:,.1f}%"  # noqa: E731
    up = lambda x: c["up"] if x > 0 else c["down"] if x < 0 else c["flat"]  # noqa: E731
    out = []
    for key, w in (("taiex_week", taiex_week), ("spx_week", spx_week)):
        if w:
            out.append(c[key].format(range=_range(w), direction=up(w["change"]), pct=pct(w["change"])))
    if vix_week:
        rise = c["rise"] if vix_week["change"] > 0 else c["fall"] if vix_week["change"] < 0 else c["flat"]
        out.append(c["vix_week"].format(range=_range(vix_week), direction=rise,
                                        pct=pct(vix_week["change"]), a=f"{vix_week['from']:.2f}", b=f"{vix_week['to']:.2f}"))
    if foreign_streak and foreign_streak["days"] >= streak_min:
        out.append(c["foreign_streak"].format(days=foreign_streak["days"], side=c[foreign_streak["side"]], end=_md(foreign_streak["end"]),
                                              amount=f"{abs(foreign_streak['total']) / 1e8:,.1f}"))
    for e in calendar["events"]:
        out.append(c["calendar"].format(weekday=e["weekday"], md=_md(e["date"]), name=e["name"]))
    return out


def preset_alerts(*, pe: dict | None, pb: dict | None, margin: dict | None, short: dict | None, vix_pct: float | None,
                  vix_value: float | None, vix_since: str | None, foreign_streak: dict | None, periods: list[dict],
                  cfg: dict, rules: dict, copy: dict) -> list[dict[str, Any]]:
    """Fixed, published conditions about historical position (spec 5.4). Each carries a level from
    indicator_status.alert_status (spec 4.4): threshold alerts by how far past the threshold they are,
    yes/no alerts as "on" when they hold. Wording in copy (alerts section)."""
    from compute.indicator_status import alert_status

    c, w, out = copy["alerts"], rules["words"], []
    pct = lambda x: f"{x * 100:,.1f}%"  # noqa: E731

    def add(key: str, ok: bool, level: dict | None = None, **fields: Any) -> None:
        lv = level or ({"level": "mid", "badge": w["alert_on"]} if ok else {"level": "low", "badge": w["alert_low"]})
        # module colour: green not met, yellow just past the threshold, red met or clearly past
        tone = "green" if not ok else "yellow" if lv["badge"] in (w["alert_low"], w["alert_mid"]) else "red"
        out.append({"key": key, "on": bool(ok), "level": lv["level"], "badge": lv["badge"], "tone": tone,
                    "rule": c[f"{key}_rule"].format(**fields), "text": c[f"{key}_text"].format(**fields)})

    for key, pos in (("pe_high", pe), ("pb_high", pb)):
        if pos:
            lv = alert_status(pos["percentile"], cfg["valuation_percentile"], rules)
            add(key, pos["percentile"] >= cfg["valuation_percentile"], lv, limit=pct(cfg["valuation_percentile"]),
                value=f"{pos['current']:.2f}", pct=pct(pos["percentile"]))
    if margin:
        add("margin_high", margin["balance"] >= margin["high"], value=f"{margin['balance'] / 1e8:,.1f}",
            high=f"{margin['high'] / 1e8:,.1f}", date=margin["high_date"], years=f"{margin['years']:g}")
    if short:
        add("short_extreme", short["balance"] >= short["high"] or short["balance"] <= short["low"],
            value=f"{short['balance']:,.0f}", high=f"{short['high']:,.0f}", high_date=short["high_date"],
            low=f"{short['low']:,.0f}", low_date=short["low_date"], years=f"{short['years']:g}")
    if vix_pct is not None:
        add("vix_high", vix_pct >= cfg["vix_percentile"], alert_status(vix_pct, cfg["vix_percentile"], rules),
            value=f"{vix_value:.2f}", pct=pct(vix_pct), limit=pct(cfg["vix_percentile"]), since=vix_since)
    if foreign_streak:
        add("foreign_sell", foreign_streak["side"] == "sell" and foreign_streak["days"] >= cfg["foreign_sell_days"],
            days=foreign_streak["days"], limit=cfg["foreign_sell_days"], side=c[foreign_streak["side"]])
    p5 = next((p for p in periods if p["days"] == cfg["move_days"]), None)
    if p5:
        share = min(p5["higher"], p5["lower"])
        add("fast_move", share <= cfg["move_share"], alert_status(1 - share, 1 - cfg["move_share"], rules), days=p5["days"],
            limit=pct(cfg["move_share"]), change=f"{p5['change'] * 100:+.1f}%", share=pct(share))
    return out


def upcoming_events(calendar: list[dict[str, Any]], ex_dividends: list[dict[str, Any]], names: dict[str, str],
                    today: date, days: int, soon_days: int) -> list[dict[str, Any]]:
    """Scheduled events in the next `days` days: official data releases and ex-dividend dates of
    covered stocks. Only dates and names (spec 5.3); `soon` marks those within `soon_days`."""
    end = today + timedelta(days=days)

    def as_date(v: Any) -> date:
        return v if isinstance(v, date) else date.fromisoformat(str(v))

    out = [{"date": as_date(e["date"]), "name": e["name"], "time": e.get("time"), "kind": "macro", "code": None, "source": e.get("source")}
           for e in calendar]
    out += [{"date": as_date(x["ex_date"]), "name": f"{names[x['code']]}（{x['code']}）除息" if x.get("kind") != "權" else f"{names[x['code']]}（{x['code']}）除權",
             "time": None, "kind": "dividend", "code": x["code"], "source": None}
            for x in ex_dividends if x.get("code") in names]
    out = sorted((e for e in out if today <= e["date"] <= end), key=lambda e: (e["date"], e["kind"], e["name"]))
    return [{**e, "date": e["date"].isoformat(), "weekday": WEEKDAYS[e["date"].weekday()],
             "soon": (e["date"] - today).days <= soon_days} for e in out]
