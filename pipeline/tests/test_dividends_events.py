import pandas as pd

from compute.dividends import dividend_events


def test_reference_price_fill_days_and_pay_date():
    close = pd.Series({pd.Timestamp(d): v for d, v in [
        ("2026-07-14", 100.0), ("2026-07-15", 102.0), ("2026-07-16", 99.0),
        ("2026-07-17", 101.0), ("2026-07-20", 102.0), ("2026-07-21", 103.0)]})
    rows = [{"CashEarningsDistribution": 3.0, "CashExDividendTradingDate": "2026-07-16",
             "CashDividendPaymentDate": "2026-08-28"}]
    [e] = dividend_events(rows, close, 5, pd.Timestamp("2026-07-21"))
    assert e["prev_close"] == 102.0
    assert e["reference_price"] == 99.0
    assert e["fill_days"] == 3          # 7/16, 7/17, 7/20 reaches 102
    assert e["pay_date"] == "2026-08-28"
    assert e["upcoming"] is False


def test_not_filled_yet_stock_dividend_and_merge_same_date():
    close = pd.Series({pd.Timestamp("2026-06-10"): 110.0, pd.Timestamp("2026-06-11"): 90.0,
                       pd.Timestamp("2026-06-12"): 95.0})
    rows = [{"CashEarningsDistribution": 1.0, "CashExDividendTradingDate": "2026-06-11"},
            {"StockEarningsDistribution": 1.0, "StockExDividendTradingDate": "2026-06-11"}]
    [e] = dividend_events(rows, close, 5, pd.Timestamp("2026-06-12"))
    assert (e["cash"], e["stock"]) == (1.0, 1.0)
    assert e["reference_price"] == 99.09   # (110 - 1) / 1.1
    assert e["fill_days"] is None


def test_upcoming_no_prices_and_window():
    close = pd.Series({pd.Timestamp("2026-12-01"): 50.0})
    rows = [{"CashEarningsDistribution": 2.0, "CashExDividendTradingDate": "2026-12-20"},
            {"CashEarningsDistribution": 2.0, "CashExDividendTradingDate": "2019-12-20"},
            {"CashEarningsDistribution": 0.0, "CashExDividendTradingDate": "2026-03-20"}]
    out = dividend_events(rows, close, 5, pd.Timestamp("2026-12-16"))
    assert [e["ex_date"] for e in out] == ["2026-12-20"]
    assert out[0]["upcoming"] is True and out[0]["reference_price"] == 48.0 and out[0]["fill_days"] is None
