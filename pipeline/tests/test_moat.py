import pandas as pd
import pytest

from compute.moat import cost_shock, group_revenue, lifecycle_stage, margin_stability, working_days

RULES = {"min_companies": 3, "growth_at_least": 0.10, "recent_growth_at_least": 0.20, "decline_below": 0.0}


def quarters(n: int, start: str = "2020-03-31") -> pd.DatetimeIndex:
    return pd.date_range(start, periods=n, freq="QE")


def income(margins: list[float], revenue: float = 100.0) -> pd.DataFrame:
    idx = quarters(len(margins))
    return pd.DataFrame({"Revenue": revenue, "GrossProfit": [revenue * m for m in margins],
                         "CostOfGoodsSold": [revenue * (1 - m) for m in margins]}, index=idx)


def test_margin_stability_last_quarters():
    df = income([0.1] * 4 + [0.3, 0.2] * 6)
    m = margin_stability(df)
    assert m["quarters"] == 12 and m["from"] == "2021Q1" and m["to"] == "2023Q4"
    assert m["latest"] == pytest.approx(0.2) and m["mean"] == pytest.approx(0.25)
    assert (m["low"], m["high"]) == (pytest.approx(0.2), pytest.approx(0.3))
    assert m["stdev"] == pytest.approx(0.05)


def test_margin_stability_needs_eight_quarters():
    assert margin_stability(income([0.2] * 7)) is None


def test_cost_shock_change():
    # 2020Q3-2021Q2 at 30%, 2021Q3-2022Q2 at 25%
    df = income([0.3] * 6 + [0.25] * 4 + [0.3] * 2)
    s = cost_shock(df, ("2020Q3", "2021Q2"), ("2021Q3", "2022Q2"))
    assert s["change"] == pytest.approx(-0.05)
    # a missing quarter in a window gives nothing
    assert cost_shock(df.drop(df.index[7]), ("2020Q3", "2021Q2"), ("2021Q3", "2022Q2")) is None


def test_working_days_now_and_year_ago():
    idx = quarters(8)
    inc = pd.DataFrame({"Revenue": 100.0, "CostOfGoodsSold": 80.0}, index=idx)
    bal = pd.DataFrame({"AccountsReceivableNet": 40.0, "AccountsReceivableDuefromRelatedPartiesNet": 10.0,
                        "AccountsPayable": 32.0, "Inventories": [64.0] * 7 + [96.0]}, index=idx)
    w = working_days(inc, bal)
    # TTM revenue 400, TTM COGS 320
    assert w["now"]["period"] == "2021Q4"
    assert w["now"]["receivable"] == pytest.approx(50 / 400 * 365)
    assert w["now"]["payable"] == pytest.approx(32 / 320 * 365)
    assert w["now"]["inventory"] == pytest.approx(96 / 320 * 365)
    assert w["now"]["cycle"] == pytest.approx((50 / 400 + 96 / 320 - 32 / 320) * 365)
    assert w["year_ago"]["period"] == "2020Q4"
    assert w["year_ago"]["inventory"] == pytest.approx(64 / 320 * 365)


def test_group_revenue_constant_sample_and_stage():
    annual = {2022: {"a": 100, "b": 100, "c": 50, "d": None}, 2025: {"a": 200, "b": 100, "c": 50, "d": 80}}
    ttm = {"a": 220, "b": 100, "c": 50, "d": 90}
    ago = {"a": 200, "b": 100, "c": 50, "d": 80}
    r = group_revenue(["a", "b", "c", "d"], annual, ttm, ago, [2022, 2025])
    assert r["companies"] == 3 and r["members"] == 4  # d has no 2022 figure
    assert r["cagr"] == pytest.approx((350 / 250) ** (1 / 3) - 1)
    assert r["ttm_yoy"] == pytest.approx(370 / 350 - 1)
    assert lifecycle_stage(r, RULES) == "growth"


def test_lifecycle_stage_rules():
    base = {"companies": 5, "cagr": 0.03, "ttm_yoy": 0.02}
    assert lifecycle_stage(base, RULES) == "mature"
    assert lifecycle_stage({**base, "cagr": -0.02, "ttm_yoy": -0.01}, RULES) == "decline"
    # shrinking over years but growing again lately: not called a decline
    assert lifecycle_stage({**base, "cagr": -0.02, "ttm_yoy": 0.05}, RULES) == "mature"
    assert lifecycle_stage({**base, "companies": 2}, RULES) is None
    # a flat multi-year line after a peak base year, but strong lately
    assert lifecycle_stage({**base, "cagr": 0.006, "ttm_yoy": 0.51}, RULES) == "growth"


def test_no_statements_give_nothing():
    empty = pd.DataFrame()
    assert cost_shock(empty, ("2020Q3", "2021Q2"), ("2021Q3", "2022Q2")) is None
    assert margin_stability(empty) is None and working_days(empty, empty) is None
