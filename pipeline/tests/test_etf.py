import pandas as pd
import pytest

from compute.etf import etf_summary, frequency_key, payout_frequency, period_returns, total_return_index, trailing_yield


def test_total_return_reinvests_on_ex_date():
    days = pd.to_datetime(["2026-01-02", "2026-01-05", "2026-01-06"])
    prices = pd.Series([100.0, 98.0, 99.0], index=days)
    cash = pd.Series([2.0], index=pd.to_datetime(["2026-01-05"]))
    tr = total_return_index(prices, cash)
    # 1 unit -> 1 + 2/98 units on the ex-date
    assert tr.iloc[-1] == pytest.approx((1 + 2 / 98) * 99)


def test_period_returns_and_short_history():
    days = pd.bdate_range("2024-01-01", "2026-10-16")
    tr = pd.Series(range(1, len(days) + 1), index=days, dtype=float)
    out = period_returns(tr)
    last = float(tr.iloc[-1])
    assert out["ytd"] == pytest.approx(last / float(tr[tr.index <= "2025-12-31"].iloc[-1]) - 1)
    assert out["one_year"] is not None
    assert out["five_year"] is None


def test_trailing_yield_and_frequency():
    days = pd.bdate_range("2025-01-01", "2026-10-16")
    prices = pd.Series(20.0, index=days)
    ex = pd.date_range("2025-01-20", "2026-10-16", freq="MS") + pd.Timedelta(days=19)
    cash = pd.Series(0.1, index=ex)
    as_of = days[-1]
    assert payout_frequency(cash, as_of) == 12
    assert trailing_yield(prices, cash) == pytest.approx(12 * 0.1 / 20)
    assert frequency_key(12) == "monthly" and frequency_key(4) == "quarterly"
    assert frequency_key(2) == "semiannual" and frequency_key(1) == "annual"
    assert frequency_key(0) == "none" and frequency_key(3) == "other"


def test_etf_summary_shape():
    days = pd.bdate_range("2021-01-04", "2026-10-16")
    prices = pd.Series(50.0, index=days)
    out = etf_summary(prices, pd.Series(dtype=float), years=5)
    assert out["close"] == 50.0 and out["frequency"] == "none"
    assert out["returns"]["five_year"] == pytest.approx(0.0)
    assert out["series"][-1] == {"date": "2026-10-16", "close": 50.0}
