import pandas as pd
import yaml
from pathlib import Path

from compute.explain import explain_metrics, metric_status, quarterly_history, rules

ROOT = Path(__file__).resolve().parent.parent
TH = yaml.safe_load((ROOT / "config" / "thresholds.yaml").read_text(encoding="utf-8"))["health"]
COPY = yaml.safe_load((ROOT / "config" / "copy_zh_tw.yaml").read_text(encoding="utf-8"))


def test_status_and_gap_text():
    d = {e["key"]: e for e in explain_metrics({"revenue_yoy": -0.05, "eps_ttm_yoy": 0.1, "eps_ttm": 3.2}, TH, COPY)}
    assert d["revenue_yoy"]["status"] == "yellow"
    assert d["revenue_yoy"]["example"] == "最近一季營收比去年同一季減少 5.0%。"
    assert d["revenue_yoy"]["rules"][:2] == ["良好標準：高於 5.0%", "警示標準：低於 -10.0%"]
    assert "距離良好標準還差 10.0 個百分點。" in d["revenue_yoy"]["rules"]  # -5% -> above 5%
    assert d["eps_ttm_yoy"]["status"] == "green"
    assert d["eps_ttm"]["status"] is None  # only a red condition, not met


def test_lower_is_better_and_red():
    d = {e["key"]: e for e in explain_metrics({"debt_ratio": 0.75, "current_ratio": 0.9}, TH, COPY)}
    assert d["debt_ratio"]["status"] == "red" and "目前落在警示標準內。" in d["debt_ratio"]["rules"]
    assert "距離良好標準還差 25.0 個百分點。" in d["debt_ratio"]["rules"]
    assert d["debt_ratio"]["example"] == "每 100 元資產中，約 75 元是負債。"
    assert d["current_ratio"]["status"] == "red"


def test_boundaries_follow_the_light_rules():
    r = rules(TH)
    assert metric_status("ratio", 0.8, r["ratio"]) == "green"  # >= 0.8
    assert metric_status("ratio", 0.5, r["ratio"]) == "yellow"  # red only below 0.5
    assert metric_status("revenue_yoy", 0.05, r["revenue_yoy"]) == "yellow"  # green needs > 5%
    assert metric_status("positive_quarters", 6, r["positive_quarters"]) == "yellow"


def test_amounts_in_hundred_million():
    d = {e["key"]: e for e in explain_metrics({"ratio": 1.2, "ocf_ttm": 2.4e10, "net_income_ttm": 2e10}, TH, COPY)}
    assert d["ocf_ttm"]["example"] == "近四季營業活動現金流合計 240.00 億元。"
    assert d["ratio"]["example"] == "帳上每賺 100 元，本業實際收進約 120 元現金。"


def test_quarterly_history():
    q = pd.date_range("2023-03-31", periods=12, freq="QE")
    rev = pd.Series([100.0] * 4 + [110.0] * 8, index=q)
    eps = pd.Series(range(12), index=q, dtype=float)
    bal = pd.DataFrame({"Liabilities": [40.0] * 12, "TotalAssets": [100.0] * 12}, index=q)
    h = quarterly_history(eps, rev, pd.Series([10.0] * 12, index=q), pd.Series([12.0] * 12, index=q), bal)
    assert [p["value"] for p in h["growth"]] == [0.1] * 4 + [0.0] * 4
    assert h["growth"][0]["period"] == "2024Q1"
    assert [p["value"] for p in h["quality"]] == [1.2] * 8
    assert h["safety"][-1] == {"period": "2025Q4", "value": 0.4}
    assert len(h["stability"]) == 8 and h["stability"][-1]["value"] == 11.0
