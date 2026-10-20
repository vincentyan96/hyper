from pathlib import Path

import numpy as np
import pandas as pd
import pytest
import yaml

from compute.indicator_status import load_rules

from compute.valuation import available_from, daily_per_share, percentile_rank, position_label, valuation

TH = yaml.safe_load((Path(__file__).resolve().parent.parent / "config" / "thresholds.yaml").read_text(encoding="utf-8"))["valuation"]
TH.update(load_rules()["percentile_levels"])  # cut-offs live in indicator_rules.yaml


def test_available_from_filing_deadlines():
    assert available_from(pd.Timestamp("2025-03-31")) == pd.Timestamp("2025-05-15")
    assert available_from(pd.Timestamp("2025-06-30")) == pd.Timestamp("2025-08-14")
    assert available_from(pd.Timestamp("2025-09-30")) == pd.Timestamp("2025-11-14")
    assert available_from(pd.Timestamp("2025-12-31")) == pd.Timestamp("2026-03-31")


def test_daily_per_share_uses_value_only_after_filing():
    q = pd.Series([4.0, 5.0], index=pd.to_datetime(["2025-03-31", "2025-06-30"]))
    days = pd.to_datetime(["2025-05-14", "2025-05-15", "2025-08-13", "2025-08-14"])
    out = daily_per_share(q, pd.DatetimeIndex(days))
    assert np.isnan(out.iloc[0])
    assert out.tolist()[1:] == [4.0, 4.0, 5.0]


def test_percentile_rank_and_label():
    h = pd.Series(range(1, 101), dtype=float)
    assert percentile_rank(h, 85) == 0.85
    # 20% / 80% cut-offs (indicator_rules.yaml)
    assert position_label(0.1999, TH) == "low"
    assert position_label(0.20, TH) == "mid"
    assert position_label(0.80, TH) == "mid"
    assert position_label(0.8001, TH) == "high"


def trading_days(years: float, end="2026-10-16") -> pd.DatetimeIndex:
    return pd.bdate_range(end=end, periods=int(years * 250))


def test_pe_valuation_bands_and_current():
    days = trading_days(6)
    prices = pd.Series(np.linspace(50, 150, len(days)), index=days)
    eps = pd.Series(5.0, index=days)
    out = valuation(prices, eps, pd.Series(0.0, index=days), TH)
    assert out["available"] and out["metric"] == "pe"
    assert out["current"] == pytest.approx(150 / 5)
    assert out["percentile"] == 1.0 and out["label"] == "high"
    assert not out["short_history"]
    # P/E rises linearly over the window, so the median band equals the median P/E
    pe_window = (prices[prices.index >= days[-1] - pd.DateOffset(years=5)] / 5)
    assert out["band_levels"][2] == pytest.approx(float(pe_window.median()))
    last = out["series"][-1]
    assert last["date"] == "2026-10-16" and last["price"] == 150.0
    assert last["bands"][2] == pytest.approx(out["band_levels"][2] * 5, abs=0.01)


def test_negative_eps_switches_to_pb():
    days = trading_days(6)
    prices = pd.Series(100.0, index=days)
    eps = pd.Series(-1.0, index=days)
    pbr = pd.Series(np.linspace(1.0, 2.0, len(days)), index=days)
    out = valuation(prices, eps, pbr, TH)
    assert out["metric"] == "pb"
    assert out["current"] == pytest.approx(2.0)


def test_short_history_is_flagged():
    days = trading_days(2)
    out = valuation(pd.Series(100.0, index=days), pd.Series(5.0, index=days), pd.Series(0.0, index=days), TH)
    assert out["available"] and out["short_history"]
    assert out["years"] == pytest.approx(2.0, abs=0.15)  # 500 business days ~ 1.9 years


def test_insufficient_history_is_unavailable():
    days = trading_days(0.2)
    out = valuation(pd.Series(100.0, index=days), pd.Series(5.0, index=days), pd.Series(0.0, index=days), TH)
    assert out == {"available": False, "reason": "insufficient_history", "metric": "pe"}


def test_missing_eps_days_are_excluded_from_history():
    days = trading_days(6)
    eps = pd.Series(5.0, index=days)
    eps.iloc[:300] = np.nan  # no TTM EPS yet at the start
    out = valuation(pd.Series(100.0, index=days), eps, pd.Series(0.0, index=days), TH)
    assert out["available"]
    assert out["series"][0]["bands"] == [None] * 5


def test_no_prices():
    assert valuation(pd.Series(dtype=float), pd.Series(dtype=float), pd.Series(dtype=float), TH)["available"] is False
