"""Industry peer comparison (PLAN.md 4.2). Pure functions.

For each health metric: the industry median and the share of peers whose value
is lower than this company's. Financials are excluded by the caller; industries
with fewer than MIN_PEERS companies get no comparison.

The rank is reported as "higher than X% of peers", without saying whether
higher is better: for some metrics (debt ratio) it is not.
"""

from __future__ import annotations

import statistics
from collections.abc import Iterable, Mapping
from typing import Any

MIN_PEERS = 5
# metrics where a lower value is the green-light direction (thresholds.yaml); all others: higher is better
LOWER_IS_BETTER = {"debt_ratio"}
# at or above this share of ties, describe the company as "same as most peers" instead of ranking it
TIED_SHARE = 0.5

# metric shown on each health card, plus the other values compared in its details
PRIMARY_METRIC = {"growth": "revenue_yoy", "quality": "ratio", "safety": "debt_ratio", "stability": "positive_quarters"}


def peer_groups(themes: Iterable[Mapping[str, Any]]) -> dict[str, dict[str, Any]]:
    """code -> its peer group {key, name, codes}: the first theme (pipeline/config/themes.yaml) listing it,
    except as a traditional company moving into AI (`transform`), which is compared within its industry."""
    out: dict[str, dict[str, Any]] = {}
    for t in themes:
        group = {"key": t["key"], "name": t["name"], "codes": [m["code"] for m in t["members"]]}
        for code in (m["code"] for m in t["members"] if not m.get("transform")):
            out.setdefault(code, group)
    return out


def peer_key(doc: Mapping[str, Any], groups: Mapping[str, Mapping[str, Any]], group_sizes: Mapping[str, int]) -> str:
    """The comparison set of a stock: its peer group when the group has at least MIN_PEERS supported
    stocks with data, otherwise its official industry."""
    g = groups.get(doc["code"])
    return g["name"] if g and group_sizes.get(g["name"], 0) >= MIN_PEERS else doc["industry"]


def peer_values(docs: Iterable[Mapping[str, Any]], groups: Mapping[str, Mapping[str, Any]] | None = None) -> dict[str, dict[str, dict[str, float]]]:
    """comparison set -> metric -> {code: value}, from built stock documents (supported stocks only).
    Each stock is counted in its official industry and, when it has one, in its peer group."""
    out: dict[str, dict[str, dict[str, float]]] = {}
    for doc in docs:
        if not doc.get("supported"):
            continue
        g = (groups or {}).get(doc["code"])
        keys = [doc["industry"]] + ([g["name"]] if g else [])
        for item in doc.get("health", []):
            for metric, value in item["values"].items():
                if value is None:
                    continue
                for key in keys:
                    out.setdefault(key, {}).setdefault(metric, {})[doc["code"]] = float(value)
    return out


def compare(code: str, metric_values: Mapping[str, float], metric: str = "") -> dict[str, Any] | None:
    """Median of the industry and this company's rank; None when it has no value or too few peers."""
    if code not in metric_values or len(metric_values) < MIN_PEERS:
        return None
    mine = metric_values[code]
    others = [v for c, v in metric_values.items() if c != code]
    return {
        "count": len(metric_values),
        "median": statistics.median(metric_values.values()),
        "above_share": sum(1 for v in others if v < mine) / len(others),
        # share of peers this company does better than, in the direction the lights use
        "better_share": sum(1 for v in others if (v > mine if metric in LOWER_IS_BETTER else v < mine)) / len(others),
        # discrete metrics (positive quarters) tie a lot; "higher than 0%" would read as last place
        "equal_share": sum(1 for v in others if v == mine) / len(others),
    }
