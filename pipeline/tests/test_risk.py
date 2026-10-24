import pandas as pd
import pytest

from compute.risk import credit_risk, group_risk, stress_test


def test_credit_risk():
    b = pd.DataFrame([{"TotalAssets": 1000.0, "ShorttermBorrowings": 50.0, "LongtermBorrowings": 100.0,
                       "BondsPayable": 50.0, "CashAndCashEquivalents": 150.0}], index=["2026Q2"])
    c = credit_risk(b)
    assert c["borrowing_ratio"] == 0.2 and c["cash_to_short"] == 3 and c["net_cash"] == -50
    b2 = b.assign(ShorttermBorrowings=float("nan"))
    assert credit_risk(b2)["cash_to_short"] is None
    assert credit_risk(pd.DataFrame()) is None


def test_stress_test_finds_the_market_drop_and_the_stock_move():
    idx = pd.bdate_range("2024-01-01", periods=120)
    m = pd.Series(100.0, index=idx)
    m.iloc[50:70] = [100 - 2 * i for i in range(1, 21)]  # falls to 60
    m.iloc[70:] = 60.0
    s = m * 2  # moves the same way: beta 1
    out = stress_test(s, m, window=20, episodes=2)
    first = out["episodes"][0]
    assert first["end"] == idx[69].strftime("%Y-%m-%d")
    assert first["market"] == pytest.approx(-0.4)
    assert first["stock"] == pytest.approx(-0.4)
    assert out["beta"] == pytest.approx(1.0)
    # the second episode does not overlap the first
    second = out["episodes"][1]
    assert abs(idx.get_loc(pd.Timestamp(second["end"])) - 69) >= 20
    assert out["drawdown"][-1]["value"] == pytest.approx(-0.4)
    assert min(p["value"] for p in out["drawdown"]) == pytest.approx(-0.4)


def test_group_risk():
    def doc(code, rev, ret):
        return {"code": code, "health": [{"dimension": "growth", "values": {"revenue_yoy": rev}}],
                "technical": {"returns": {"250": ret}}}
    g = group_risk("B", [doc("A", 0.1, 0.5), doc("B", 0.3, -0.1), doc("C", None, 0.2)])
    assert g == {"count": 3, "revenue_yoy_median": 0.2, "return_250_median": 0.2, "revenue_yoy": 0.3, "return_250": -0.1}
    assert group_risk("A", [doc("A", 0.1, 0.1)]) is None
