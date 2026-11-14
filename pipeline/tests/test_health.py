from pathlib import Path

import pandas as pd
import pytest
import yaml

from compute.health import (
    growth_light,
    health_check,
    metrics_from_statements,
    quality_light,
    render_text,
    safety_light,
    stability_light,
)

CONFIG = Path(__file__).resolve().parent.parent / "config"
TH = yaml.safe_load((CONFIG / "thresholds.yaml").read_text(encoding="utf-8"))
COPY = yaml.safe_load((CONFIG / "copy_zh_tw.yaml").read_text(encoding="utf-8"))
G, Q, S, ST = (TH["health"][k] for k in ("growth", "quality", "safety", "stability"))


def growth_m(rev_now, rev_before, eps_now, eps_before):
    return {"revenue": rev_now, "revenue_year_ago": rev_before, "eps_ttm": eps_now, "eps_ttm_year_ago": eps_before}


# growth ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("revenue", "eps_now", "eps_before", "light"),
    [
        (105.01, 11.0, 10.0, "green"),
        (105.0, 11.0, 10.0, "yellow"),  # revenue growth must be strictly above 5%
        (120.0, 10.0, 10.0, "yellow"),  # EPS growth must be strictly above 0
        (90.0, 10.0, 10.0, "yellow"),  # -10% is not below -10%
        (89.99, 10.0, 10.0, "red"),
        (110.0, 8.0, 10.0, "yellow"),  # -20% is not below -20%
        (110.0, 7.99, 10.0, "red"),
    ],
)
def test_growth_boundaries(revenue, eps_now, eps_before, light):
    r = growth_light(growth_m(revenue, 100.0, eps_now, eps_before), G)
    assert r.light == light


def test_growth_negative_ttm_eps_is_red():
    r = growth_light(growth_m(150, 100, -0.5, -2.0), G)
    assert (r.light, r.copy_key) == ("red", "red_loss")


def test_growth_turnaround_from_loss_has_no_eps_growth_rate():
    r = growth_light(growth_m(120, 100, 1.0, -1.0), G)
    assert r.values["eps_ttm_yoy"] is None
    assert r.light == "yellow"


def test_growth_missing_revenue_is_na():
    assert growth_light(growth_m(None, 100, 1.0, 1.0), G).light == "na"


# quality -----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("ocf", "light", "key"),
    [(80, "green", "green"), (79.9, "yellow", "yellow"), (50, "yellow", "yellow"), (49.9, "red", "red"), (-1, "red", "red_negative_cash")],
)
def test_quality_boundaries(ocf, light, key):
    r = quality_light({"net_income_ttm": 100.0, "ocf_ttm": ocf}, Q)
    assert (r.light, r.copy_key) == (light, key)


def test_quality_net_loss_is_na():
    r = quality_light({"net_income_ttm": -5.0, "ocf_ttm": 10.0}, Q)
    assert (r.light, r.copy_key) == ("na", "na")
    assert render_text(r, COPY) == "公司目前虧損，此指標不適用。"


def test_quality_missing_cash_flow_is_na():
    assert quality_light({"net_income_ttm": 5.0, "ocf_ttm": None}, Q).copy_key == "na_missing"


# safety ------------------------------------------------------------------------


def safety_m(debt_ratio, current_ratio):
    return {"total_assets": 100.0, "total_liabilities": 100.0 * debt_ratio, "current_assets": 100.0 * current_ratio, "current_liabilities": 100.0}


@pytest.mark.parametrize(
    ("debt", "current", "light", "key"),
    [
        (0.49, 1.51, "green", "green"),
        (0.50, 1.51, "yellow", "yellow"),
        (0.49, 1.50, "yellow", "yellow"),
        (0.70, 1.00, "yellow", "yellow"),
        (0.71, 2.00, "red", "red"),
        (0.30, 0.99, "red", "red_liquidity"),
    ],
)
def test_safety_boundaries(debt, current, light, key):
    r = safety_light(safety_m(debt, current), S)
    assert (r.light, r.copy_key) == (light, key)


def test_safety_text_has_formatted_percent():
    r = safety_light(safety_m(0.723, 1.2), S)
    assert render_text(r, COPY) == "負債比 72.3%，借錢比例偏高。"


# stability ---------------------------------------------------------------------


@pytest.mark.parametrize(("positive", "light"), [(8, "green"), (7, "yellow"), (6, "yellow"), (5, "red"), (0, "red")])
def test_stability_boundaries(positive, light):
    eps = [1.0] * positive + [-1.0] * (8 - positive)
    assert stability_light({"last8_eps": eps}, ST).light == light


def test_stability_needs_eight_quarters():
    assert stability_light({"last8_eps": [1.0] * 7}, ST).light == "na"


# metrics and full check --------------------------------------------------------


def quarters(n, start="2024-03-31"):
    return pd.date_range(start, periods=n, freq="QE")


def test_metrics_from_statements_uses_latest_quarter_and_year_ago():
    idx = quarters(8)
    eps = pd.Series([1, 1, 1, 1, 2, 2, 2, 2], index=idx, dtype=float)
    revenue = pd.Series([100, 100, 100, 100, 110, 110, 110, 120], index=idx, dtype=float)
    ni = pd.Series([10.0] * 8, index=idx)
    ocf = pd.Series([9.0] * 8, index=idx)
    balance = pd.DataFrame({"TotalAssets": 200.0, "Liabilities": 80.0, "CurrentAssets": 60.0, "CurrentLiabilities": 30.0}, index=idx)
    m = metrics_from_statements(eps, revenue, ni, ocf, balance)
    assert m["period"] == "2025Q4"
    assert (m["revenue"], m["revenue_year_ago"]) == (120.0, 100.0)
    assert (m["eps_ttm"], m["eps_ttm_year_ago"]) == (8.0, 4.0)
    assert (m["net_income_ttm"], m["ocf_ttm"]) == (40.0, 36.0)
    assert len(m["last8_eps"]) == 8

    results = health_check(m, TH)
    assert [r.light for r in results] == ["green", "green", "green", "green"]
    assert [r.light for r in results] == ["green"] * 4


def test_metrics_with_gap_in_quarters_gives_na_stability():
    idx = quarters(9).delete(3)  # one quarter missing in the middle
    eps = pd.Series([1.0] * 8, index=idx)
    m = metrics_from_statements(eps, eps * 100, eps, eps, pd.DataFrame(index=idx))
    assert m["last8_eps"] == []
    assert stability_light(m, ST).light == "na"


def test_metrics_empty_input():
    assert metrics_from_statements(pd.Series(dtype=float), *(pd.Series(dtype=float),) * 3, pd.DataFrame())["period"] is None


def test_every_light_has_copy():
    for dim in ("growth", "quality", "safety", "stability"):
        for key in ("green", "yellow", "red", "na"):
            assert key in COPY["health"][dim], (dim, key)


def test_overall_mood_counts_the_four_lights():
    from compute.health import light_mood, overall_mood

    th = {"good_green_at_least": 3, "bad_red_at_least": 2}
    assert overall_mood(["green", "green", "green", "yellow"], th) == "green"
    assert overall_mood(["green", "green", "green", "red"], th) == "yellow"
    assert overall_mood(["green", "green", "red", "red"], th) == "red"
    assert overall_mood(["green", "yellow", "yellow"], th) == "yellow"
    assert overall_mood([], th) is None
    assert light_mood("na") is None and light_mood("red") == "red"
