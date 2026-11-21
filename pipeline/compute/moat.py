"""Facts for the stock page's 產業面 tab, computed from statements (pure functions).

競爭護城河 (pricing power and bargaining position, from one company's statements):
- gross margin over the last quarters: level and how much it moved;
- gross margin through a cost-shock window set in thresholds.yaml (2021H2-2022H1 by default, when
  raw-material prices rose) against the four quarters before it;
- receivable, payable and inventory days now and a year earlier.

產業生命週期 (from the revenue of a whole group of companies):
- the group's revenue each full year on a constant set of companies, its compound growth and the
  latest trailing-year growth, and a stage by rules in thresholds.yaml.

Only past figures are reported; none of this is a forecast or a rating of the company."""

from __future__ import annotations

import statistics
from typing import Any, Iterable, Mapping

import pandas as pd

DAYS = 365


def _label(ts: pd.Timestamp) -> str:
    return f"{ts.year}Q{ts.quarter}"


def _col(df: pd.DataFrame, *names: str) -> pd.Series:
    """Sum of the named columns that exist (NaN counts as 0 unless every part is missing)."""
    parts = [df[n] for n in names if n in df.columns]
    if not parts:
        return pd.Series(float("nan"), index=df.index)
    return pd.concat(parts, axis=1).sum(axis=1, min_count=1)


def gross_margins(income: pd.DataFrame) -> pd.Series:
    """Single-quarter gross margin; NaN where revenue is not positive or gross profit is missing."""
    if income.empty or "Revenue" not in income.columns:
        return pd.Series(dtype="float64")
    gross = income["GrossProfit"] if "GrossProfit" in income.columns else income["Revenue"] - _col(income, "CostOfGoodsSold")
    rev = income["Revenue"].where(income["Revenue"] > 0)
    return (gross / rev).dropna().sort_index()


def margin_stability(income: pd.DataFrame, quarters: int = 12) -> dict[str, Any] | None:
    """Gross margin over the last `quarters` quarters: latest, mean, lowest, highest and standard
    deviation (in margin units). None with fewer than 8 quarters."""
    gm = gross_margins(income).tail(quarters)
    if len(gm) < 8:
        return None
    return {
        "from": _label(gm.index[0]),
        "to": _label(gm.index[-1]),
        "quarters": len(gm),
        "latest": float(gm.iloc[-1]),
        "mean": float(gm.mean()),
        "low": float(gm.min()),
        "high": float(gm.max()),
        "stdev": float(statistics.pstdev(gm.tolist())),
        "series": [{"period": _label(t), "value": round(float(v), 4)} for t, v in gm.items()],
    }


def _quarters(gm: pd.Series, start: str, end: str) -> pd.Series:
    """Margins of the quarters from `start` to `end` inclusive ('2021Q3')."""
    if gm.empty:
        return gm
    keys = gm.index.map(_label)
    return gm[(keys >= start) & (keys <= end)]


def cost_shock(income: pd.DataFrame, base: tuple[str, str], shock: tuple[str, str]) -> dict[str, Any] | None:
    """Average gross margin in the shock window against the base window (both need every quarter)."""
    gm = gross_margins(income)
    b, s = _quarters(gm, *base), _quarters(gm, *shock)
    need = lambda w: (int(w[1][:4]) - int(w[0][:4])) * 4 + int(w[1][-1]) - int(w[0][-1]) + 1  # noqa: E731
    if len(b) < need(base) or len(s) < need(shock):
        return None
    return {"base": list(base), "shock": list(shock), "base_margin": float(b.mean()),
            "shock_margin": float(s.mean()), "change": float(s.mean() - b.mean())}


def _days(stock: float | None, flow: float | None) -> float | None:
    if stock is None or flow is None or pd.isna(stock) or pd.isna(flow) or flow <= 0:
        return None
    return float(stock / flow * DAYS)


def working_days(income: pd.DataFrame, balance: pd.DataFrame) -> dict[str, Any] | None:
    """Receivable days (receivables / TTM revenue), payable and inventory days (/ TTM cost of goods
    sold), at the latest balance sheet and the one four quarters earlier. Related-party receivables
    and payables are included. None without four quarters of revenue."""
    if income.empty or balance.empty or "Revenue" not in income.columns:
        return None
    rev = income["Revenue"].rolling(4).sum()
    cogs = _col(income, "CostOfGoodsSold").rolling(4).sum()
    ar = _col(balance, "AccountsReceivableNet", "AccountsReceivableDuefromRelatedPartiesNet")
    ap = _col(balance, "AccountsPayable", "AccountsPayableToRelatedParties")
    inv = _col(balance, "Inventories")

    def at(ts: pd.Timestamp) -> dict[str, Any] | None:
        if ts not in rev.index or pd.isna(rev.get(ts)):
            return None
        r, c = rev[ts], cogs.get(ts)
        out = {"period": _label(ts), "receivable": _days(ar.get(ts), r),
               "payable": _days(ap.get(ts), c), "inventory": _days(inv.get(ts), c)}
        rd, pd_, idays = out["receivable"], out["payable"], out["inventory"]
        out["cycle"] = rd + idays - pd_ if None not in (rd, pd_, idays) else None
        return out

    dates = [ts for ts in balance.index if ts in rev.index and not pd.isna(rev[ts])]
    if not dates:
        return None
    now = at(dates[-1])
    year_ago = next((at(ts) for ts in dates if ts == dates[-1] - pd.DateOffset(years=1)
                     or _label(ts) == f"{dates[-1].year - 1}Q{dates[-1].quarter}"), None)
    return {"now": now, "year_ago": year_ago}


# 產業生命週期 ----------------------------------------------------------------------------------

def group_revenue(members: Iterable[str], annual: Mapping[int, Mapping[str, float | None]],
                  ttm: Mapping[str, float | None], ttm_ago: Mapping[str, float | None],
                  years: list[int]) -> dict[str, Any] | None:
    """Revenue of a group of companies by full year, on the companies with a positive figure in every
    year and in both trailing years (so entries and exits do not move the total)."""
    members = list(members)
    def ok(v: float | None) -> bool:
        return v is not None and v > 0
    same = [c for c in members
            if all(ok((annual.get(y) or {}).get(c)) for y in years) and ok(ttm.get(c)) and ok(ttm_ago.get(c))]
    if not same:
        return None
    total = {y: sum(annual[y][c] for c in same) for y in years}
    now, ago = sum(ttm[c] for c in same), sum(ttm_ago[c] for c in same)
    first, last = years[0], years[-1]
    span = last - first
    cagr = (total[last] / total[first]) ** (1 / span) - 1 if span > 0 else None
    return {"companies": len(same), "members": len(members), "years": [{"year": y, "revenue": total[y]} for y in years],
            "cagr": cagr, "cagr_from": first, "cagr_to": last, "ttm_yoy": now / ago - 1}


def lifecycle_stage(rev: Mapping[str, Any] | None, rules: Mapping[str, Any]) -> str | None:
    """growth / mature / decline from revenue growth (multi-year or trailing-year) (thresholds.yaml industry_outlook.lifecycle);
    None with too few companies. An introduction stage cannot be told from revenue alone."""
    if not rev or rev["cagr"] is None or rev["companies"] < rules["min_companies"]:
        return None
    if rev["cagr"] < rules["decline_below"] and rev["ttm_yoy"] < rules["decline_below"]:
        return "decline"
    # the base year may be a peak (2021): strong recent growth counts as well
    if rev["cagr"] >= rules["growth_at_least"] or rev["ttm_yoy"] >= rules["recent_growth_at_least"]:
        return "growth"
    return "mature"
