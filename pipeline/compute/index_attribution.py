"""Split the day's TAIEX point change into stock and industry contributions. Pure functions.

TAIEX is weighted by full market value, so a stock's contribution in points is
    previous index level x its share of yesterday's total market value x its return.
Only listed common stocks with a NT$ par value count: depositary receipts and
no-par shares are left out because their share count cannot be derived from
paid-in capital (checked against the official change in docs/data-sources.md).

Every figure is arithmetic on exchange data. The residual against the official
change is reported, and industries are kept only when their computed return
matches the official sector index, so nothing unverified reaches the page.
"""

from __future__ import annotations

import re
from typing import Any

from sources.exchange import roc_to_iso

_NTD_PAR = re.compile(r"新台幣\s*([\d.]+)\s*元")


def _num(value: Any) -> float | None:
    s = str(value or "").replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return None


def common_shares(company: dict[str, Any]) -> float | None:
    """Common shares = paid-in capital / NT$ par - preferred shares; None when not derivable."""
    m = _NTD_PAR.search(company.get("普通股每股面額", ""))
    capital = _num(company.get("實收資本額"))
    if not m or not capital:
        return None
    par = float(m.group(1))
    if par <= 0:
        return None
    shares = capital / par - (_num(company.get("特別股")) or 0.0)
    return shares if shares > 0 else None


def official_change(index_rows: list[dict[str, Any]], name: str) -> tuple[float, float, float] | None:
    """(close, signed point change, signed percent change) of one MI_INDEX row."""
    for r in index_rows:
        if r.get("指數") == name:
            close, pts, pct = _num(r.get("收盤指數")), _num(r.get("漲跌點數")), _num(r.get("漲跌百分比"))
            if close is None or pts is None or pct is None:
                return None
            sign = -1.0 if r.get("漲跌") == "-" else 1.0
            return close, sign * abs(pts), sign * abs(pct) / 100
    return None


def attribute(
    quotes: dict[str, dict[str, Any]],
    companies: list[dict[str, Any]],
    index_rows: list[dict[str, Any]],
    industries: dict[str, str],
    cfg: dict[str, Any],
) -> dict[str, Any] | None:
    """Stock and industry point contributions for the trading day of `quotes`.

    quotes: {code: {"date", "close", "change"}} from the TWSE daily table.
    cfg: top_n, sector_tolerance (return, e.g. 0.002), residual_points, residual_share.
    Returns None when the inputs are not the same day or the total does not reconcile.
    """
    taiex = official_change(index_rows, "發行量加權股價指數")
    dates = {r["date"] for r in quotes.values()}
    index_day = max((roc_to_iso(r["日期"]) for r in index_rows if r.get("日期")), default=None)
    if taiex is None or len(dates) != 1 or index_day not in dates:
        return None
    close_idx, change, change_pct = taiex
    prev_idx = close_idx - change

    rows = []
    excluded = 0
    for c in companies:
        code = str(c.get("公司代號", "")).strip()
        q = quotes.get(code)
        if not q or q.get("close") is None or q.get("change") is None:
            continue
        shares = common_shares(c)
        if shares is None:
            excluded += 1
            continue
        prev = q["close"] - q["change"]
        if prev <= 0:
            continue
        rows.append({"code": code, "name": str(c.get("公司簡稱", "")).strip(), "industry": str(c.get("產業別", "")).strip(),
                     "prev_value": prev * shares, "value": q["close"] * shares, "return": q["change"] / prev})
    total = sum(r["prev_value"] for r in rows)
    if not rows or total <= 0:
        return None
    for r in rows:
        r["weight"] = r["prev_value"] / total
        r["points"] = prev_idx * r["weight"] * r["return"]
    attributed = sum(r["points"] for r in rows)
    residual = change - attributed
    if abs(residual) > max(cfg["residual_points"], cfg["residual_share"] * abs(change)):
        return None

    def stock_out(r: dict[str, Any]) -> dict[str, Any]:
        return {k: r[k] for k in ("code", "name", "points", "return", "weight")}

    ranked = sorted(rows, key=lambda r: r["points"], reverse=True)
    n = cfg["top_n"]
    groups: dict[str, list[dict[str, Any]]] = {}
    for r in rows:
        groups.setdefault(r["industry"], []).append(r)
    industry_out, unverified = [], []
    for code, members in groups.items():
        name = industries.get(code)
        official = official_change(index_rows, f"{name}類指數") if name else None
        ret = sum(m["value"] for m in members) / sum(m["prev_value"] for m in members) - 1
        if official is None or abs(ret - official[2]) > cfg["sector_tolerance"]:
            unverified.append(name or code)
            continue
        industry_out.append({"name": name, "points": sum(m["points"] for m in members), "return": official[2],
                             "weight": sum(m["weight"] for m in members), "count": len(members)})
    industry_out.sort(key=lambda r: r["points"], reverse=True)
    largest = max(rows, key=lambda r: r["weight"])
    return {
        "as_of": index_day,
        "close": close_idx,
        "change": change,
        "change_pct": change_pct,
        "attributed": attributed,
        "residual": residual,
        "count": len(rows),
        "excluded": excluded,
        "advancers": sum(1 for r in rows if r["return"] > 0),
        "decliners": sum(1 for r in rows if r["return"] < 0),
        "up": [stock_out(r) for r in ranked[:n] if r["points"] > 0],
        "down": [stock_out(r) for r in reversed(ranked[-n:]) if r["points"] < 0],
        "industries": industry_out,
        "unverified_industries": sorted(unverified),
        "largest": stock_out(largest),
    }
