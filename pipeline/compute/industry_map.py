"""Industry map tiles (readability spec article 5): valuation position, quarterly revenue growth
and today's sector index change per official industry. Pure functions."""

from __future__ import annotations

import statistics
from typing import Any, Iterable, Mapping

from compute.valuation import position_label


def sector_name(industry: str) -> str:
    """TWSE sector index names drop the trailing 業 of the industry name (半導體業 -> 半導體)."""
    return industry[:-1] if industry.endswith("業") else industry


def revenue_yoy(doc: Mapping[str, Any]) -> float | None:
    for item in doc.get("health") or []:
        if item.get("dimension") == "growth":
            v = (item.get("values") or {}).get("revenue_yoy")
            return float(v) if v is not None else None
    return None


def member_change(stock_docs: Iterable[Mapping[str, Any]]) -> dict[str, float]:
    """Median daily change per industry from its covered stocks, counting only stocks priced on the
    latest date. Used when the sector index return (attribution) was not published that day."""
    priced = [(d["industry"], d["price"]) for d in stock_docs
              if (d.get("price") or {}).get("change_pct") is not None and d["price"].get("date")]
    if not priced:
        return {}
    latest = max(p["date"] for _, p in priced)
    by: dict[str, list[float]] = {}
    for ind, p in priced:
        if p["date"] == latest:
            by.setdefault(ind, []).append(p["change_pct"])
    return {k: statistics.median(v) for k, v in by.items()}


def industry_map(
    overview: Iterable[Mapping[str, Any]],
    stock_docs: Iterable[Mapping[str, Any]],
    sectors: Iterable[Mapping[str, Any]] | None,
    min_count: int,
    as_of: str,
) -> dict[str, Any]:
    """`overview`: industry_overview() rows; `stock_docs`: built stock documents (industry, health);
    `sectors`: attribution industries ({name, return}) or None when the attribution was not published."""
    stock_docs = list(stock_docs)
    growth: dict[str, list[float]] = {}
    for d in stock_docs:
        v = revenue_yoy(d)
        if v is not None:
            growth.setdefault(d["industry"], []).append(v)
    change = {s["name"]: s["return"] for s in sectors or []}
    fallback = member_change(stock_docs)
    tiles = []
    for row in overview:
        if row["count"] < min_count:
            continue
        g = growth.get(row["industry"], [])
        tiles.append({
            "industry": row["industry"],
            "count": row["count"],
            "valuation_median": row["median"],
            "valuation_zone": row["zone"],
            "revenue_yoy_median": statistics.median(g) if g else None,
            "revenue_count": len(g),
            "change": change.get(sector_name(row["industry"]), fallback.get(row["industry"])),
        })
    return {"as_of": as_of, "min_count": min_count, "industries": tiles}


def theme_tiles(themes: Iterable[Mapping[str, Any]], stock_docs: Iterable[Mapping[str, Any]], th: Mapping[str, Any]) -> list[dict[str, Any]]:
    """AI theme tiles in the industry-tile shape, from the theme members covered by the site:
    median valuation percentile and zone, median quarterly revenue growth, median daily change.
    `th`: the valuation thresholds (low_below, high_above). Every member is listed with `covered`."""
    docs = {d["code"]: d for d in stock_docs}
    out = []
    for t in themes:
        covered = [docs[m["code"]] for m in t["members"] if m["code"] in docs]
        pct = [d["valuation"]["percentile"] for d in covered if (d.get("valuation") or {}).get("percentile") is not None]
        growth = [v for d in covered if (v := revenue_yoy(d)) is not None]
        change = [d["price"]["change_pct"] for d in covered if (d.get("price") or {}).get("change_pct") is not None]
        median = statistics.median(pct) if pct else None
        out.append({
            "industry": t["name"],
            "key": t["key"],
            "note": t.get("note"),
            "count": len(covered),
            "valuation_median": median,
            "valuation_zone": position_label(median, th) if median is not None else None,
            "revenue_yoy_median": statistics.median(growth) if growth else None,
            "revenue_count": len(growth),
            "change": statistics.median(change) if change else None,
            "members": [{"code": m["code"], "name": m["name"], "covered": m["code"] in docs} for m in t["members"]],
        })
    return out
