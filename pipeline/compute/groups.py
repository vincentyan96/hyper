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


def own_figures(doc: Mapping[str, Any] | None, period: str | None = None) -> dict[str, float | None]:
    """P/E, trailing EPS, its growth, PEG and the annualised P/E of a stock the site covers, from its own page's document,
    so that the industry pages and the stock page show the same number. The own figures are also the
    right ones after a split or stock dividend: the MOPS summaries keep each quarter's EPS on the share
    count of its time. Empty for other stocks; a figure the document lacks is left out.
    `period` is the quarter the industry page names: while the document is still on another one (the two
    sources take in a new report on different days), only the P/E is taken."""
    out: dict[str, float | None] = {}
    if not doc:
        return out
    v = doc.get("valuation") or {}
    if v.get("available") and v.get("metric") == "pe" and v.get("current"):
        out["pe"] = round(v["current"], 2)
    if period and doc.get("financials_period") != period:
        return out
    if doc.get("eps_ttm") is not None:
        out["eps"] = round(doc["eps_ttm"], 2)
    health = {h["dimension"]: h for h in doc.get("health") or []}
    quarters = ((health.get("stability") or {}).get("history") or {}).get("points") or []
    if quarters and quarters[-1]["value"] is not None and doc.get("latest_close"):
        eps_q = quarters[-1]["value"]
        out["forward_pe"] = round(doc["latest_close"] / (eps_q * 4), 4) if eps_q > 0 else None
    growth = ((health.get("growth") or {}).get("values") or {}).get("eps_ttm_yoy")
    if growth is not None:
        out["eps_ttm_yoy"] = round(growth, 4)
        pe = out.get("pe")
        out["peg"] = round(pe / (growth * 100), 4) if pe and growth > 0 else None
    return out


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


def _growth(now: float | None, base: float | None) -> float | None:
    """Change against a positive base; None when the base is missing, zero or a loss (a % change
    from a loss means nothing)."""
    if now is None or base is None or base <= 0:
        return None
    return now / base - 1


def single_quarter(ytd: Mapping[tuple[int, int], Mapping[str, float | None] | None], field: str,
                   period: tuple[int, int]) -> float | None:
    """One quarter's figure from year-to-date tables: Q1 as is, Qn = YTD(n) - YTD(n-1)."""
    y, q = period
    now = (ytd.get(period) or {}).get(field)
    if now is None or q == 1:
        return now
    before = (ytd.get((y, q - 1)) or {}).get(field)
    return None if before is None else now - before


def on_one_share_count(eps_q: float | None, net_q: float | None, ytd: Mapping[str, float | None]) -> float | None:
    """The quarter's EPS, when the difference of two year-to-date figures cannot give it: after a split or
    stock dividend the newer figure is on the new share count and the older one on the old (6949 in 2026Q3:
    -0.20 less -2.54 gives +2.34 in a quarter with a loss). The quarter's net income on the share count of
    the newer figure replaces a difference that is clearly off; small rounding gaps are left alone."""
    eps, net = ytd.get("eps"), ytd.get("net_income")
    if eps_q is None or net_q is None or not eps or not net or abs(eps) < 0.1:
        return eps_q
    expected = net_q * eps / net
    return expected if abs(eps_q - expected) > 0.02 + 0.08 * abs(expected) else eps_q


def industry_metrics(
    ytd: Mapping[tuple[int, int], Mapping[str, float | None] | None],
    period: tuple[int, int],
    equity: float | None,
    close: float | None,
    fcf: float | None = None,
    fcf_period: tuple[int, int] | None = None,
) -> dict[str, float | None]:
    """The five industry-page metrics of one company from its year-to-date summaries.

    `ytd` maps (year, quarter) -> {revenue, operating_income, net_income, eps}; `period` is the
    company's latest filed quarter; `equity` is parent equity at that quarter end. Operating margin and
    ROE are trailing four quarters; growth is the latest single quarter against the same quarter a year
    earlier (YoY) and the quarter before (QoQ), for revenue and net income; the forward P/E is the close
    over the latest single-quarter EPS x 4 (an annualised figure, not a forecast) and None when that EPS
    is not positive; `fcf` (operating cash flow + capex, trailing four quarters ending `fcf_period`,
    default `period`) is passed through, and the FCF margin is it over the trailing revenue of the same
    four quarters. PEG is the trailing P/E (close / TTM EPS) over the TTM EPS growth in percent, against
    the TTM EPS a year earlier; None unless both TTM EPS and the growth are positive."""
    y, q = period
    prev = (y - 1, 4) if q == 1 else (y, q - 1)

    def ttm(field: str, at: tuple[int, int] = period) -> float | None:
        ay, aq = at
        return ttm_from_ytd((ytd.get(at) or {}).get(field), (ytd.get((ay - 1, 4)) or {}).get(field),
                            (ytd.get((ay - 1, aq)) or {}).get(field), aq)

    def one(field: str, p: tuple[int, int]) -> float | None:
        return single_quarter(ytd, field, p)

    revenue, op, net = ttm("revenue"), ttm("operating_income"), ttm("net_income")
    eps_q = on_one_share_count(one("eps", period), one("net_income", period), ytd.get(period) or {})
    eps_ttm, eps_ttm_ago = ttm("eps"), ttm("eps", (y - 1, q))
    eps_growth = _growth(eps_ttm, eps_ttm_ago)
    peg = (close / eps_ttm / (eps_growth * 100)
           if close and eps_ttm is not None and eps_ttm > 0 and eps_growth is not None and eps_growth > 0 else None)
    fcf_revenue = ttm("revenue", fcf_period or period) if fcf is not None else None
    return {
        "operating_margin": op / revenue if op is not None and revenue and revenue > 0 else None,
        "revenue_yoy": _growth(one("revenue", period), one("revenue", (y - 1, q))),
        "revenue_qoq": _growth(one("revenue", period), one("revenue", prev)),
        "profit_yoy": _growth(one("net_income", period), one("net_income", (y - 1, q))),
        "profit_qoq": _growth(one("net_income", period), one("net_income", prev)),
        "forward_pe": close / (eps_q * 4) if close and eps_q is not None and eps_q > 0 else None,
        "fcf": fcf,
        "fcf_margin": fcf / fcf_revenue if fcf is not None and fcf_revenue and fcf_revenue > 0 else None,
        "eps_ttm_yoy": eps_growth,
        "peg": peg,
        "roe": net / equity if net is not None and equity and equity > 0 else None,
    }
