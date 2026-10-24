import pandas as pd

from compute.kline import kline_payload


def row(day, o, h, low, c, vol, money=None):
    return {"date": day, "open": o, "max": h, "min": low, "close": c, "Trading_Volume": vol, "Trading_money": money}


def test_current_basis_and_lots():
    rows = [row("2024-01-02", 100, 110, 90, 105, 2000, 200_000), row("2024-01-03", 52, 55, 50, 54, 3000)]
    # a 1:2 split after the first day: earlier prices halve, earlier volume doubles
    factor = pd.Series([2.0, 1.0], index=pd.to_datetime(["2024-01-02", "2024-01-03"]))
    k = kline_payload(rows, factor, {"2024-01-03": 12.4})
    assert k["date"] == ["2024-01-02", "2024-01-03"]
    assert k["open"] == [50, 52] and k["high"] == [55, 55] and k["low"] == [45, 50] and k["close"] == [52.5, 54]
    assert k["volume"] == [4, 3]
    assert k["foreign"] == [None, 12]
    # VWAP 100 before the split is 50 on today's basis; no turnover, no VWAP
    assert k["vwap"] == [50, None]


def test_skips_days_without_a_full_price():
    rows = [row("2024-01-02", 0, 0, 0, 0, 0), row("2024-01-03", 10, 11, 9, 10, 1000)]
    k = kline_payload(rows, pd.Series(dtype=float), {})
    assert k["date"] == ["2024-01-03"]
