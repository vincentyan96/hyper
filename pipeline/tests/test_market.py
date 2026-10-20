from pathlib import Path

import pandas as pd
import pytest
import yaml

from compute.indicator_status import load_rules

from compute.market import index_summary, industry_overview, thermometer

TH = yaml.safe_load((Path(__file__).resolve().parent.parent / "config" / "thresholds.yaml").read_text(encoding="utf-8"))["valuation"]
TH.update(load_rules()["percentile_levels"])  # cut-offs live in indicator_rules.yaml


def test_index_summary_returns_and_range():
    days = pd.bdate_range("2024-12-02", "2026-10-16")
    close = pd.Series(100.0, index=days)
    close[close.index >= "2025-06-02"] = 150.0
    close[close.index >= "2026-01-02"] = 120.0
    close.iloc[-1] = 132.0
    out = index_summary(close, close * 2, years=5)
    assert out["as_of"] == "2026-10-16"
    assert out["change"] == pytest.approx(12.0)
    assert out["ytd"] == pytest.approx(132 / 150 - 1)  # last close of 2025 was 150
    assert out["one_year"] == pytest.approx(132 / 150 - 1)
    assert out["high_52w"] == 150.0 and out["low_52w"] == 120.0
    assert out["from_high_52w"] == pytest.approx(132 / 150 - 1)
    assert out["total_return_years"] == pytest.approx(1.32 - 1)  # window shorter than 5 years: from first point
    assert out["series"][-1] == {"date": "2026-10-16", "close": 132.0}


def test_thermometer_counts_and_histogram():
    out = thermometer([0.05, 0.2, 0.5, 0.6, 0.8, 0.99, 1.0, None], TH)
    assert out["count"] == 7
    assert out["zones"] == {"low": 1, "mid": 4, "high": 2}  # 20% / 80% cut-offs
    assert out["median"] == 0.6 and out["zone"] == "mid"
    assert sum(out["histogram"]) == 7 and out["histogram"][-1] == 2  # 0.99 and 1.0 in the top bin
    assert thermometer([None], TH) is None


def test_industry_overview_sorted_by_median():
    stocks = [
        {"industry": "半導體業", "percentile": 0.9},
        {"industry": "半導體業", "percentile": 0.7},
        {"industry": "金融保險業", "percentile": 0.2},
        {"industry": "其他業", "percentile": None},
    ]
    out = industry_overview(stocks, TH)
    assert [o["industry"] for o in out] == ["半導體業", "金融保險業", "其他業"]
    assert out[0]["median"] == pytest.approx(0.8) and out[0]["zone"] == "mid" and out[0]["count"] == 2  # high is above 80%
    assert out[2]["median"] is None and out[2]["zone"] is None
