import pandas as pd
import pytest

from compute.chips import chip_summary, daily_net, streak
from compute.technical import risk_summary, technical_summary

CFG = {"ma_days": [5, 20], "return_days": [5, 20], "volume_avg_days": 5, "chart_days": 10, "year_days": 250}
CHIP_CFG = {"sum_days": [2, 5], "chart_days": 3}


def days(n):
    return pd.bdate_range("2026-01-05", periods=n)


def test_moving_average_gap_and_returns():
    close = pd.Series(range(1, 31), index=days(30), dtype=float)
    t = technical_summary(close, pd.Series(1000.0, index=days(30)), CFG)
    ma5 = t["ma"][0]
    assert ma5["days"] == 5 and ma5["value"] == pytest.approx(28.0)
    assert ma5["gap"] == pytest.approx(30 / 28 - 1)
    assert t["returns"]["5"] == pytest.approx(30 / 25 - 1)
    assert t["year_high"] == 30 and t["year_low"] == 1 and t["year_position"] == 1


def test_volume_ratio_excludes_the_last_day_from_the_average():
    vol = pd.Series([100.0] * 10 + [300.0], index=days(11))
    t = technical_summary(pd.Series(10.0, index=days(11)), vol, CFG)
    assert t["volume_ratio"] == pytest.approx(3.0)
    assert t["volume_lots"] == pytest.approx(0.3)


def test_amplitude_uses_raw_high_low_over_previous_close():
    t = technical_summary(pd.Series([10.0, 10.0], index=days(2)), pd.Series(dtype=float), CFG, high=10.5, low=9.5, prev_raw=10.0)
    assert t["amplitude"] == pytest.approx(0.1)
    assert t["ma"] == []  # not enough days for any average


def test_short_history_returns_none_for_missing_windows():
    t = technical_summary(pd.Series([1.0, 2.0, 3.0], index=days(3)), pd.Series(dtype=float), CFG)
    assert t["returns"]["5"] is None and t["volume_ratio"] is None


def test_risk_drawdown_dates():
    values = [100.0] * 10 + [120.0] + [90.0] * 5 + [110.0] * 10
    r = risk_summary(pd.Series(values, index=days(len(values))), 250)
    assert r["max_drawdown"] == pytest.approx(-0.25)
    assert r["drawdown_from"] == days(26)[10].strftime("%Y-%m-%d")
    assert r["worst_day"] == pytest.approx(-0.25)
    assert r["current_drawdown"] == pytest.approx(110 / 120 - 1)
    assert (r["high"], r["low"], r["last"]) == (120.0, 90.0, 110.0)
    assert r["high_date"] == days(26)[10].strftime("%Y-%m-%d")
    assert r["low_date"] == days(26)[11].strftime("%Y-%m-%d")


def test_risk_range_is_the_last_year_only():
    # the 500 from long ago is outside the 20-close window
    values = [500.0] + [100.0] * 30 + [130.0, 80.0, 100.0]
    r = risk_summary(pd.Series(values, index=days(len(values))), 20)
    assert (r["high"], r["low"]) == (130.0, 80.0)


def test_risk_needs_a_month_of_data():
    assert risk_summary(pd.Series([1.0] * 10, index=days(10)), 250) is None


def inst(d, name, buy, sell):
    return {"date": d, "name": name, "buy": buy, "sell": sell}


def test_daily_net_groups_investor_types_in_lots():
    rows = [inst("2026-10-20", "Foreign_Investor", 5000, 1000), inst("2026-10-20", "Foreign_Dealer_Self", 1000, 0),
            inst("2026-10-20", "Dealer_self", 0, 2000), inst("2026-10-20", "Dealer_Hedging", 1000, 0),
            inst("2026-10-20", "Investment_Trust", 3000, 0)]
    assert daily_net(rows)["2026-10-20"] == {"foreign": 5.0, "trust": 3.0, "dealer": -1.0}


def test_streak():
    assert streak([-1, 2, 3, 4]) == 3
    assert streak([1, -2, -3]) == -2
    assert streak([1, 0]) == 0
    assert streak([]) == 0


def margin(d, bal, short=10, limit=1000):
    return {"date": d, "MarginPurchaseTodayBalance": bal, "ShortSaleTodayBalance": short, "MarginPurchaseLimit": limit}


def test_chip_summary_sums_and_margin_change():
    ds = ["2026-10-15", "2026-10-16", "2026-10-19", "2026-10-20", "2026-10-21"]
    rows = [inst(d, "Foreign_Investor", 1000 * (i + 1), 0) for i, d in enumerate(ds)]
    m = [margin(d, 100 + 10 * i) for i, d in enumerate(ds)]
    c = chip_summary(rows, m, CHIP_CFG)
    assert c["net"]["foreign"] == {"2": 9.0, "5": 15.0}
    assert c["streak"]["foreign"] == 5 and c["streak"]["trust"] == 0
    assert c["margin"]["balance"] == 140 and c["margin"]["usage"] == pytest.approx(0.14)
    assert c["margin"]["change"] == {"2": 20.0, "5": None}
    assert [s["date"] for s in c["series"]] == ds[-3:]


def test_chip_summary_empty():
    assert chip_summary([], [], CHIP_CFG) is None
