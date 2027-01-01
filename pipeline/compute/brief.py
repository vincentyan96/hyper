"""Daily holdings brief for the AI assistant page: per stock, the facts of the latest trading day
(close, new material announcements, an ex-dividend date coming up, institutional buying or
selling streaks, closing near the one-year high or low). Pure functions.

Only what happened; no reading of good or bad (PLAN.md section 2). Sentences come from the
copy templates passed in (copy_zh_tw.yaml `brief`), thresholds from thresholds.yaml `brief`.
"""

from __future__ import annotations

import re
from datetime import date, timedelta
from typing import Any

KINDS = ("foreign", "trust", "dealer")


def fmt_price(x: float) -> str:
    """2385.0 -> "2,385"; 106.9 -> "106.9"."""
    return f"{x:,.2f}".rstrip("0").rstrip(".")


def fmt_cash(x: float) -> str:
    """Dividend per share, up to 4 decimals as announced: 0.866 -> "0.866"."""
    return f"{x:.4f}".rstrip("0").rstrip(".")


def fmt_pct(x: float) -> str:
    return f"{abs(x) * 100:.1f}%"


def price_text(close: float | None, change_pct: float | None, copy: dict[str, Any]) -> str | None:
    if close is None:
        return None
    if change_pct is None:
        return copy["price_only"].format(close=fmt_price(close))
    key = "price_up" if change_pct > 0 else "price_down" if change_pct < 0 else "price_flat"
    return copy[key].format(close=fmt_price(close), pct=fmt_pct(change_pct))


def ex_event(ex: dict[str, Any] | None, today: date, th: dict[str, Any], copy: dict[str, Any]) -> dict[str, Any] | None:
    """The announced ex-dividend date when it falls within the next `ex_days` days."""
    if not ex:
        return None
    day = date.fromisoformat(ex["date"])
    if not today <= day <= today + timedelta(days=th["ex_days"]):
        return None
    md = f"{day.month}/{day.day}"
    text = copy["ex_cash"].format(date=md, cash=fmt_cash(ex["cash"])) if ex.get("cash") else copy["ex_stock"].format(date=md)
    return {"kind": "ex", "text": text}


def news_events(news: list[dict[str, Any]], since: str, copy: dict[str, Any]) -> list[dict[str, Any]]:
    """Material announcements dated on or after `since` (the latest trading day), with the AI summary
    lines when the summary passed its checks."""
    return [
        {"kind": "news", "text": copy["news"].format(subject=re.sub(r"\s*\n\s*", "", n["subject"])), "summary": n.get("summary")}
        for n in news
        if n["date"] >= since
    ]


def chip_events(chips: dict[str, Any] | None, th: dict[str, Any], copy: dict[str, Any]) -> list[dict[str, Any]]:
    """Institutional buying or selling streaks of at least `streak_days` trading days."""
    if not chips:
        return []
    out = []
    for k in KINDS:
        n = chips.get("streak", {}).get(k, 0)
        if abs(n) >= th["streak_days"]:
            key = "streak_buy" if n > 0 else "streak_sell"
            out.append({"kind": "chips", "text": copy[key].format(who=copy["who"][k], days=abs(n))})
    return out


def range_event(technical: dict[str, Any] | None, th: dict[str, Any], copy: dict[str, Any]) -> dict[str, Any] | None:
    """Closing in the top or bottom `year_edge` of the one-year range."""
    pos = (technical or {}).get("year_position")
    if pos is None:
        return None
    if pos >= 1 - th["year_edge"]:
        return {"kind": "range", "text": copy["near_high"].format(high=fmt_price(technical["year_high"]))}
    if pos <= th["year_edge"]:
        return {"kind": "range", "text": copy["near_low"].format(low=fmt_price(technical["year_low"]))}
    return None


def recent_closes(history: dict[str, Any] | None, days: list[str]) -> list[float | None]:
    """Closes on the given trading days, on the current share basis; a day without trading carries the
    close before it, and days before the first price stay empty."""
    if not history:
        return [None] * len(days)
    by_day = dict(zip(history["dates"], history["close"]))
    last = next((c for d, c in zip(reversed(history["dates"]), reversed(history["close"])) if days and d < days[0]), None)
    out: list[float | None] = []
    for d in days:
        last = by_day.get(d, last)
        out.append(None if last is None else round(last, 2))
    return out


def chart_facts(doc: dict[str, Any], history: dict[str, Any] | None, days: list[str]) -> dict[str, Any]:
    """Numbers the home page draws for one holding: recent closes, where the close stands between the
    one-year low (0) and high (1), and each institution's net buy over five trading days in lots."""
    net = (doc.get("chips") or {}).get("net") or {}
    chips = {k: round(net[k]["5"]) for k in KINDS if (net.get(k) or {}).get("5") is not None}
    return {
        "closes": recent_closes(history, days),
        "year": (doc.get("technical") or {}).get("year_position"),
        "chips": chips or None,
    }


def stock_brief(doc: dict[str, Any], ex: dict[str, Any] | None, today: date, th: dict[str, Any], copy: dict[str, Any]) -> dict[str, Any]:
    """Brief for one stock document (web/public/data/{code}.json before writing)."""
    price = doc.get("price") or {}
    as_of = price.get("date") or doc.get("as_of")
    events = news_events(doc.get("news", []), as_of, copy) if as_of else []
    events += [e for e in [ex_event(ex, today, th, copy)] if e]
    events += chip_events(doc.get("chips"), th, copy)
    events += [e for e in [range_event(doc.get("technical"), th, copy)] if e]
    return {
        "name": doc["name"],
        "href": f"/stock/{doc['code']}/",
        "date": as_of,
        "price": price_text(price.get("close", doc.get("latest_close")), price.get("change_pct"), copy),
        "events": events,
    }


def etf_brief(doc: dict[str, Any], ex: dict[str, Any] | None, today: date, th: dict[str, Any], copy: dict[str, Any]) -> dict[str, Any]:
    """Brief for one ETF document: close and ex-dividend only (no announcements or chips for ETFs)."""
    return {
        "name": doc["name"],
        "href": None,  # ETF detail pages were removed
        "date": doc.get("as_of"),
        "price": price_text(doc.get("close"), None, copy),
        "events": [e for e in [ex_event(ex, today, th, copy)] if e],
    }
