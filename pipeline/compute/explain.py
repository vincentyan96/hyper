"""Plain-language explanations for the health metrics: what each one is, what this
company's number means, the light thresholds and the distance to them, and an
8-quarter history per light. Pure functions; thresholds from thresholds.yaml,
wording from copy_zh_tw.yaml (glossary / explain sections).
"""

from __future__ import annotations

import operator
from typing import Any

import pandas as pd

from transform.quarterly import quarter_of, ttm

OPS = {">": operator.gt, ">=": operator.ge, "<": operator.lt, "<=": operator.le}
OP_WORDS = {">": "高於", ">=": "至少", "<": "低於", "<=": "不超過"}
# display kind per metric: pct = percentage, times, eps (NTD), count
KIND = {"revenue_yoy": "pct", "eps_ttm_yoy": "pct", "debt_ratio": "pct", "current_ratio": "pct",
        "ratio": "times", "eps_ttm": "eps", "positive_quarters": "count", "ocf_ttm": "amount", "net_income_ttm": "amount"}


def rules(th: dict[str, Any]) -> dict[str, dict[str, tuple[str, float] | None]]:
    """Per metric: the green and red condition as (operator, threshold), from the health thresholds."""
    g, q, s, st = th["growth"], th["quality"], th["safety"], th["stability"]
    return {
        "revenue_yoy": {"green": (">", g["green"]["revenue_yoy_above"]), "red": ("<", g["red"]["revenue_yoy_below"])},
        "eps_ttm_yoy": {"green": (">", g["green"]["eps_ttm_yoy_above"]), "red": ("<", g["red"]["eps_ttm_yoy_below"])},
        "eps_ttm": {"green": None, "red": ("<", g["red"]["eps_ttm_below"])},
        "ratio": {"green": (">=", q["green_at_least"]), "red": ("<", q["yellow_at_least"])},
        "debt_ratio": {"green": ("<", s["green"]["debt_ratio_below"]), "red": (">", s["red"]["debt_ratio_above"])},
        "current_ratio": {"green": (">", s["green"]["current_ratio_above"]), "red": ("<", s["red"]["current_ratio_below"])},
        "positive_quarters": {"green": (">=", st["green_positive_quarters"]), "red": ("<", st["yellow_positive_quarters_at_least"])},
    }


def fmt(kind: str, x: float) -> str:
    if kind == "pct":
        return f"{x * 100:,.1f}%"
    if kind == "times":
        return f"{x:,.2f} 倍"
    if kind == "eps":
        return f"{x:,.2f} 元"
    if kind == "amount":
        return f"{x / 1e8:,.2f} 億元"
    return f"{x:g} 季"


def gap(kind: str, a: float, b: float) -> str:
    d = abs(a - b)
    if kind == "pct":
        return f"{d * 100:,.1f} 個百分點"
    return fmt(kind, d)


def metric_status(key: str, value: float, rule: dict[str, tuple[str, float] | None]) -> str | None:
    """green / yellow / red for this metric alone; None for a metric with only a red condition that is not met."""
    if rule["green"] and OPS[rule["green"][0]](value, rule["green"][1]):
        return "green"
    if rule["red"] and OPS[rule["red"][0]](value, rule["red"][1]):
        return "red"
    return "yellow" if rule["green"] else None


def _example_fields(key: str, value: float) -> dict[str, str]:
    fields = {"value": fmt(KIND[key], value) if key in KIND else f"{value}", "abs": fmt("pct", abs(value))}
    fields["direction"] = "增加" if value > 0 else "減少" if value < 0 else "沒有變化"
    fields["per100"] = f"{value * 100:,.0f}"
    fields["value_plain"] = f"{value:,.2f}" if key != "positive_quarters" else f"{value:g}"
    return fields


def explain_metrics(values: dict[str, Any], th: dict[str, Any], copy: dict[str, Any]) -> list[dict[str, Any]]:
    """One entry per metric of a light that has a value and a glossary entry."""
    gl, ex = copy["glossary"], copy["explain"]
    all_rules = rules(th)
    out = []
    for key, value in values.items():
        if value is None or key not in gl:
            continue
        entry: dict[str, Any] = {"key": key, "what": gl[key]["what"],
                                 "example": gl[key]["example"].format(**_example_fields(key, float(value)))}
        rule = all_rules.get(key)
        if rule:
            kind = KIND[key]
            status = metric_status(key, float(value), rule)
            texts = [ex[f"rule_{c}"].format(rule=f"{OP_WORDS[op]} {fmt(kind, x)}") for c in ("green", "red") if rule[c] for op, x in [rule[c]]]
            if status == "green":
                texts.append(ex["met_green"])
            elif rule["green"]:
                texts.append(ex["gap_green"].format(gap=gap(kind, float(value), rule["green"][1])))
            if status == "red":
                texts.append(ex["in_red"])
            entry.update(status=status, rules=texts)
        out.append(entry)
    return out


# history ------------------------------------------------------------------------


def _label(ts: pd.Timestamp) -> str:
    y, q = quarter_of(ts)
    return f"{y}Q{q}"


def _tail(s: pd.Series, n: int) -> list[dict[str, Any]]:
    s = s.dropna().sort_index().tail(n)
    return [{"period": _label(ts), "value": round(float(v), 6)} for ts, v in s.items()]


def quarterly_history(eps_q: pd.Series, revenue_q: pd.Series, ni_q: pd.Series, ocf_q: pd.Series,
                      balance: pd.DataFrame, n: int = 8) -> dict[str, list[dict[str, Any]]]:
    """Per light, the metric behind it for the last n quarters (single-quarter or TTM as the light uses)."""
    rev = revenue_q.dropna().sort_index()
    rev_yoy = (rev / rev.shift(4) - 1).where(rev.shift(4) > 0)
    # only where the quarter four rows back is exactly a year earlier
    rev_yoy = rev_yoy[[i >= 4 and (rev.index[i] - rev.index[i - 4]).days in range(360, 370) for i in range(len(rev))]]
    ni_ttm, ocf_ttm = ttm(ni_q.dropna()), ttm(ocf_q.dropna())
    ratio = (ocf_ttm / ni_ttm).where(ni_ttm > 0).dropna()
    debt = (balance.get("Liabilities", pd.Series(dtype=float)) / balance.get("TotalAssets", pd.Series(dtype=float))).dropna()
    return {
        "growth": _tail(rev_yoy, n),
        "quality": _tail(ratio, n),
        "safety": _tail(debt, n),
        "stability": _tail(eps_q, n),
    }
