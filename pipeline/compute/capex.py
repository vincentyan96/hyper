"""Capital spending by year for the stock page's 研發擴產 chart (pure function).

From single-quarter cash flows: purchases of property, plant and equipment (FinMind reports them as
negative; shown positive) against depreciation, and capex as a share of revenue. Full years need all
four quarters; the latest year is included year-to-date with its quarter count. Past figures only."""

from __future__ import annotations

from typing import Any

import pandas as pd

CAPEX = "PropertyAndPlantAndEquipment"
DEPRECIATION = "Depreciation"


def capex_by_year(cash: pd.DataFrame, income: pd.DataFrame) -> list[dict[str, Any]]:
    if cash.empty or CAPEX not in cash.columns:
        return []
    df = pd.DataFrame({"capex": -cash[CAPEX]})
    df["depreciation"] = cash[DEPRECIATION] if DEPRECIATION in cash.columns else float("nan")
    rev = income["Revenue"] if not income.empty and "Revenue" in income.columns else pd.Series(dtype="float64")
    df["revenue"] = rev.reindex(df.index)
    df = df.dropna(subset=["capex"])
    if df.empty:
        return []
    out = []
    years = sorted({ts.year for ts in df.index})
    for y in years:
        part = df[df.index.year == y]
        quarters = len(part)
        if quarters < 4 and y != years[-1]:
            continue  # an incomplete earlier year (data starts mid-year)
        dep = part["depreciation"]
        revenue = part["revenue"]
        capex = float(part["capex"].sum())
        out.append({
            "year": y,
            "quarters": quarters,
            "capex": capex,
            "depreciation": float(dep.sum()) if dep.notna().all() else None,
            "capex_to_revenue": capex / float(revenue.sum()) if revenue.notna().all() and revenue.sum() > 0 else None,
        })
    return out
