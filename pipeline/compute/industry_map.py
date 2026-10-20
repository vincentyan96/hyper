"""Industry map tiles (readability spec article 5): valuation position, quarterly revenue growth
and today's sector index change per official industry. Pure functions."""

from __future__ import annotations

import statistics
from typing import Any, Iterable, Mapping


def sector_name(industry: str) -> str:
    """TWSE sector index names drop the trailing 業 of the industry name (半導體業 -> 半導體)."""
    return industry[:-1] if industry.endswith("業") else industry


def revenue_yoy(doc: Mapping[str, Any]) -> float | None:
    for item in doc.get("health") or []:
        if item.get("dimension") == "growth":
            v = (item.get("values") or {}).get("revenue_yoy")
            return float(v) if v is not None else None
    return None


def industry_map(
    overview: Iterable[Mapping[str, Any]],
    stock_docs: Iterable[Mapping[str, Any]],
    sectors: Iterable[Mapping[str, Any]] | None,
    min_count: int,
    as_of: str,
) -> dict[str, Any]:
    """`overview`: industry_overview() rows; `stock_docs`: built stock documents (industry, health);
    `sectors`: attribution industries ({name, return}) or None when the attribution was not published."""
    growth: dict[str, list[float]] = {}
    for d in stock_docs:
        v = revenue_yoy(d)
        if v is not None:
            growth.setdefault(d["industry"], []).append(v)
    change = {s["name"]: s["return"] for s in sectors or []}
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
            "change": change.get(sector_name(row["industry"])),
        })
    return {"as_of": as_of, "min_count": min_count, "industries": tiles}
