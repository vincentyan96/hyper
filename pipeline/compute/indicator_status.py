"""Indicator status (HYPER spec article 4). Pure functions; rules in config/indicator_rules.yaml.

Every page shows the result of `status` or `alert_status`; no other code decides a level.
The result also carries the explanation for the ⓘ: what the indicator is, how it is computed,
the thresholds, and where the current value falls.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

RULES = Path(__file__).resolve().parent.parent / "config" / "indicator_rules.yaml"


def load_rules(path: Path = RULES) -> dict[str, Any]:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def _pct(x: float) -> str:
    return f"{x * 100:g}%"


def status(indicator: str, value: float | None, rules: dict[str, Any]) -> dict[str, Any]:
    """Level (low / mid / high / none), badge words and the ⓘ text for one indicator value.

    percentile indicators take a 0–1 percentile; band indicators take the raw score.
    """
    r = rules["indicators"][indicator]
    words = rules["words"]
    base = {"indicator": indicator, "name": r["name"], "what": r["direction"], "calc": r["calc"], "period": r["period"]}
    if value is None:
        return {**base, "level": "none", "badge": words["none"], "rule": "", "now": words["none"]}
    if r["kind"] == "percentile":
        lv = rules["percentile_levels"]
        level = "low" if value < lv["low_below"] else "high" if value > lv["high_above"] else "mid"
        rule = f"低於 {_pct(lv['low_below'])} 為{words['low']}；{_pct(lv['low_below'])}–{_pct(lv['high_above'])} 為{words['mid']}；高於 {_pct(lv['high_above'])} 為{words['high']}。"
        now = f"目前高於{r['period']} {value * 100:.1f}% 的交易日，屬於「{words[level]}」。"
        return {**base, "level": level, "badge": words[level], "rule": rule, "now": now}
    if r["kind"] == "bands":
        band = next(b for b in r["bands"] if value <= b["max"])
        rule = "；".join(f"{b['max']} 分以下：{b['word']}" for b in r["bands"]) + "。"
        return {**base, "level": band["level"], "badge": band["word"].split("（")[0], "rule": rule, "now": f"目前 {value:g} 分，屬於「{band['word']}」。"}
    raise ValueError(f"unknown indicator kind {r['kind']}")


def alert_status(value: float, threshold: float, rules: dict[str, Any], above: bool = True) -> dict[str, str]:
    """History-position alert level (spec 4.4), distances in percentage points of the percentile."""
    words, near = rules["words"], rules["alert_levels"]["near_pp"]
    over = value - threshold if above else threshold - value
    level = "low" if over <= 0 else "mid" if over <= near else "high"
    return {"level": level, "badge": words[f"alert_{level}"]}
