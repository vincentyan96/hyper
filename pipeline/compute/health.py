"""Financial health check: four dimensions, each green / yellow / red / na.

Pure functions. `metrics_from_statements` derives the inputs from quarterly
tables; the `*_light` functions apply thresholds (pipeline/config/thresholds.yaml);
`render_text` fills the copy templates (pipeline/config/copy_zh_tw.yaml).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import pandas as pd

from transform.quarterly import next_quarter, quarter_of, ttm

GREEN, YELLOW, RED, NA = "green", "yellow", "red", "na"


@dataclass
class Result:
    dimension: str
    light: str
    values: dict[str, float | int | None]
    copy_key: str  # key under copy.health.<dimension>
    text: str = ""
    extra: dict[str, Any] = field(default_factory=dict)


def _ok(x: float | None) -> bool:
    return x is not None and not (isinstance(x, float) and math.isnan(x))


def _yoy(now: float | None, before: float | None) -> float | None:
    """Growth rate; undefined when the base is missing or not positive."""
    if not _ok(now) or not _ok(before) or before <= 0:
        return None
    # round so that exactly 5% is not 0.05000000000000004 when compared with a threshold
    return round(now / before - 1, 6)


# metrics -----------------------------------------------------------------------


def metrics_from_statements(
    eps_q: pd.Series,
    revenue_q: pd.Series,
    net_income_q: pd.Series,
    ocf_q: pd.Series,
    balance: pd.DataFrame,
) -> dict[str, Any]:
    """Inputs for the four lights, using the latest quarter with income data.

    eps_q must already be on the current share basis (transform.adjust).
    All series are single-quarter values indexed by quarter-end dates.
    """
    eps_q = eps_q.dropna().sort_index()
    if eps_q.empty:
        return {"period": None}
    latest = eps_q.index[-1]
    year_ago = latest - pd.DateOffset(years=1)
    year_ago = pd.Timestamp(year_ago.year, year_ago.month, 1) + pd.offsets.MonthEnd(0)

    eps_ttm = ttm(eps_q)
    ni_ttm = ttm(net_income_q.dropna())
    ocf_ttm = ttm(ocf_q.dropna())

    def at(s: pd.Series, ts: pd.Timestamp) -> float | None:
        return float(s[ts]) if ts in s.index and pd.notna(s[ts]) else None

    last8 = eps_q[eps_q.index <= latest].tail(8)
    year, q = quarter_of(latest)
    return {
        "period": f"{year}Q{q}",
        "period_end": latest,
        "revenue": at(revenue_q, latest),
        "revenue_year_ago": at(revenue_q, year_ago),
        "eps_ttm": at(eps_ttm, latest),
        "eps_ttm_year_ago": at(eps_ttm, year_ago),
        "net_income_ttm": at(ni_ttm, latest),
        "ocf_ttm": at(ocf_ttm, latest),
        "total_assets": at(balance.get("TotalAssets", pd.Series(dtype=float)), latest),
        "total_liabilities": at(balance.get("Liabilities", pd.Series(dtype=float)), latest),
        "current_assets": at(balance.get("CurrentAssets", pd.Series(dtype=float)), latest),
        "current_liabilities": at(balance.get("CurrentLiabilities", pd.Series(dtype=float)), latest),
        "last8_eps": [float(v) for v in last8.tolist()] if _consecutive(last8.index) else [],
    }


def _consecutive(index: pd.Index) -> bool:
    periods = [quarter_of(ts) for ts in index]
    return all(next_quarter(a) == b for a, b in zip(periods, periods[1:]))


# lights ------------------------------------------------------------------------


def growth_light(m: dict[str, Any], th: dict[str, Any]) -> Result:
    revenue_yoy = _yoy(m.get("revenue"), m.get("revenue_year_ago"))
    eps_ttm = m.get("eps_ttm")
    eps_ttm_yoy = _yoy(eps_ttm, m.get("eps_ttm_year_ago"))
    values = {"revenue_yoy": revenue_yoy, "eps_ttm_yoy": eps_ttm_yoy, "eps_ttm": eps_ttm}
    if revenue_yoy is None or not _ok(eps_ttm):
        return Result("growth", NA, values, "na")
    red, green = th["red"], th["green"]
    if eps_ttm < red["eps_ttm_below"]:
        return Result("growth", RED, values, "red_loss")
    if revenue_yoy < red["revenue_yoy_below"] or (eps_ttm_yoy is not None and eps_ttm_yoy < red["eps_ttm_yoy_below"]):
        return Result("growth", RED, values, "red")
    if revenue_yoy > green["revenue_yoy_above"] and eps_ttm_yoy is not None and eps_ttm_yoy > green["eps_ttm_yoy_above"]:
        return Result("growth", GREEN, values, "green")
    return Result("growth", YELLOW, values, "yellow")


def quality_light(m: dict[str, Any], th: dict[str, Any]) -> Result:
    ni, ocf = m.get("net_income_ttm"), m.get("ocf_ttm")
    if _ok(ni) and ni <= 0:
        return Result("quality", NA, {"ratio": None}, "na")
    if not _ok(ni) or not _ok(ocf):
        return Result("quality", NA, {"ratio": None}, "na_missing")
    ratio = round(ocf / ni, 6)
    values = {"ratio": ratio, "ocf_ttm": ocf, "net_income_ttm": ni}
    if ocf < 0:
        return Result("quality", RED, values, "red_negative_cash")
    if ratio >= th["green_at_least"]:
        return Result("quality", GREEN, values, "green")
    if ratio >= th["yellow_at_least"]:
        return Result("quality", YELLOW, values, "yellow")
    return Result("quality", RED, values, "red")


def safety_light(m: dict[str, Any], th: dict[str, Any]) -> Result:
    assets, liabilities = m.get("total_assets"), m.get("total_liabilities")
    ca, cl = m.get("current_assets"), m.get("current_liabilities")
    if not all(_ok(v) for v in (assets, liabilities, ca, cl)) or assets <= 0 or cl <= 0:
        return Result("safety", NA, {"debt_ratio": None, "current_ratio": None}, "na")
    values = {"debt_ratio": round(liabilities / assets, 6), "current_ratio": round(ca / cl, 6)}
    red, green = th["red"], th["green"]
    if values["debt_ratio"] > red["debt_ratio_above"]:
        return Result("safety", RED, values, "red")
    if values["current_ratio"] < red["current_ratio_below"]:
        return Result("safety", RED, values, "red_liquidity")
    if values["debt_ratio"] < green["debt_ratio_below"] and values["current_ratio"] > green["current_ratio_above"]:
        return Result("safety", GREEN, values, "green")
    return Result("safety", YELLOW, values, "yellow")


def stability_light(m: dict[str, Any], th: dict[str, Any]) -> Result:
    eps = m.get("last8_eps") or []
    if len(eps) < th["quarters"]:
        return Result("stability", NA, {"positive_quarters": None, "quarters": len(eps)}, "na")
    positive = sum(1 for v in eps if v > 0)
    values = {"positive_quarters": positive, "quarters": len(eps)}
    if positive >= th["green_positive_quarters"]:
        return Result("stability", GREEN, values, "green")
    if positive >= th["yellow_positive_quarters_at_least"]:
        return Result("stability", YELLOW, values, "yellow")
    return Result("stability", RED, values, "red")


def health_check(m: dict[str, Any], thresholds: dict[str, Any]) -> list[Result]:
    th = thresholds["health"]
    return [
        growth_light(m, th["growth"]),
        quality_light(m, th["quality"]),
        safety_light(m, th["safety"]),
        stability_light(m, th["stability"]),
    ]


# text --------------------------------------------------------------------------


def light_mood(light: str) -> str | None:
    """The face shown next to an item: its light, or none when the item does not apply."""
    return None if light == NA else light


def overall_mood(lights: list[str], th: dict[str, Any]) -> str | None:
    """財報健康: 偏正面 (green) with at least `good_green_at_least` greens and no red, 偏負面 (red)
    with at least `bad_red_at_least` reds, otherwise 中性 (yellow). None without any light."""
    if not lights:
        return None
    greens, reds = lights.count(GREEN), lights.count(RED)
    if reds >= th["bad_red_at_least"]:
        return RED
    if greens >= th["good_green_at_least"] and reds == 0:
        return GREEN
    return YELLOW


def fmt_pct(x: float | None) -> str:
    return "無法計算" if x is None else f"{x * 100:,.1f}%"


def fmt_times(x: float | None) -> str:
    return "無法計算" if x is None else f"{x:,.2f} 倍"


FORMATTERS = {
    "revenue_yoy": fmt_pct,
    "eps_ttm_yoy": fmt_pct,
    "debt_ratio": fmt_pct,
    "current_ratio": fmt_pct,
    "ratio": lambda x: "無法計算" if x is None else f"{x:,.2f}",
    "eps_ttm": lambda x: "無法計算" if x is None else f"{x:,.2f}",
    "positive_quarters": lambda x: "—" if x is None else str(x),
}


def render_text(result: Result, copy: dict[str, Any]) -> str:
    template = copy["health"][result.dimension][result.copy_key]
    fields = {k: FORMATTERS.get(k, str)(v) for k, v in result.values.items()}
    return template.format(**fields)
