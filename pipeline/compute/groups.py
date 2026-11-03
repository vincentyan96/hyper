"""Industry groups for the whole market: the stock-to-group table, each group's average P/E and the
peer lists of the industry map and the stock page. Pure functions.

A stock has one primary group and any number of secondary ones (the `stock_industry` rows, with
`is_primary`): its first AI theme in pipeline/config/themes.yaml, unless the theme lists it with
`transform: true` (a traditional company moving into the AI chain), in which case its official
industry stays primary and the theme, plus the AI-transformation group, are secondary.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

from transform.quarterly import ttm_from_ytd

TRANSFORM_KEY = "ai_transform"
KY_KEY = "ky"


def official_key(industry_code: str) -> str:
    return f"ind_{industry_code}"


def memberships(
    companies: Iterable[Mapping[str, Any]],
    themes: Iterable[Mapping[str, Any]],
) -> list[dict[str, Any]]:
    """`companies`: {code, name, industry_code}; returns {code, group, is_primary, basis, source} rows.
    Theme members outside `companies` (delisted, or not yet in the lists) are dropped."""
    listed = {c["code"]: c for c in companies}
    theme_rows: dict[str, list[dict[str, Any]]] = {}
    for t in themes:
        for m in t["members"]:
            if m["code"] in listed:
                theme_rows.setdefault(m["code"], []).append({"group": t["key"], **m})
    out = []
    for code, c in listed.items():
        mine = theme_rows.get(code, [])
        primary = next((m["group"] for m in mine if not m.get("transform")), None)
        rows = [{"code": code, "group": official_key(c["industry_code"]), "is_primary": primary is None}]
        for m in mine:
            rows.append({"code": code, "group": m["group"], "is_primary": m["group"] == primary,
                         "basis": m.get("basis"), "source": m.get("source")})
        transform = [m for m in mine if m.get("transform")]
        if transform:
            rows.append({"code": code, "group": TRANSFORM_KEY, "is_primary": False,
                         "basis": transform[0].get("basis"), "source": transform[0].get("source")})
        if "KY" in c["name"]:
            rows.append({"code": code, "group": KY_KEY, "is_primary": False})
        out.append(rows)
    # a stock listed twice in one theme would duplicate its row
    seen, flat = set(), []
    for rows in out:
        for r in rows:
            if (r["code"], r["group"]) not in seen:
                seen.add((r["code"], r["group"]))
                flat.append({k: v for k, v in r.items() if v is not None})
    return flat


def average_pe(pes: Iterable[float | None]) -> tuple[float | None, int]:
    """Arithmetic mean of the positive P/E ratios (losses and missing values left out), and how many."""
    used = [p for p in pes if p is not None and p > 0]
    return (sum(used) / len(used) if used else None), len(used)


def group_tiles(
    groups: Iterable[Mapping[str, Any]],
    rows: Iterable[Mapping[str, Any]],
    metrics: Mapping[str, Mapping[str, Any]],
) -> list[dict[str, Any]]:
    """One tile per group with members: average P/E, P/E count / member count, ordered by average P/E
    from high to low (groups without any P/E last). `metrics`: code -> {pe, ...}."""
    members: dict[str, list[str]] = {}
    for r in rows:
        members.setdefault(r["group"], []).append(r["code"])
    tiles = []
    for g in groups:
        codes = members.get(g["key"], [])
        if not codes:
            continue
        avg, n = average_pe((metrics.get(c) or {}).get("pe") for c in codes)
        tiles.append({**g, "avg_pe": avg, "pe_count": n, "count": len(codes)})
    return sorted(tiles, key=lambda t: (t["avg_pe"] is None, -(t["avg_pe"] or 0)))


def stock_groups(code: str, rows: Iterable[Mapping[str, Any]]) -> list[str]:
    """The groups of one stock, primary first (the stock page's peer-switch order)."""
    mine = [r for r in rows if r["code"] == code]
    return [r["group"] for r in sorted(mine, key=lambda r: not r["is_primary"])]


def ttm_metrics(
    current: Mapping[str, float | None],
    full_year: Mapping[str, float | None] | None,
    same_period: Mapping[str, float | None] | None,
    quarter: int,
) -> dict[str, float | None]:
    """Trailing-four-quarter EPS and gross margin from year-to-date summaries ({revenue, gross_profit, eps}).
    Gross margin is None for financials (no gross profit line) and when revenue is not positive."""
    def t(field: str) -> float | None:
        return ttm_from_ytd(current.get(field), (full_year or {}).get(field), (same_period or {}).get(field), quarter)

    revenue, gross = t("revenue"), t("gross_profit")
    return {"eps": t("eps"), "gross_margin": gross / revenue if gross is not None and revenue and revenue > 0 else None}
