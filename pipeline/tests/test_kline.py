import pandas as pd

from compute.kline import index_kline_payload, kline_payload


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


def test_index_candles_in_hundred_million():
    rows = [
        {"date": "2026-11-05", "open": 41000.0, "max": 41600.5, "min": 40900.0, "close": 41574.72, "Trading_money": 1_321_071_858_650},
        {"date": "2026-11-06", "open": 0, "max": 40435.83, "min": 37837.05, "close": 39701.64, "Trading_money": 1},
    ]
    out = index_kline_payload(rows, {"2026-11-05": -91_188_249_259.0})
    assert out["date"] == ["2026-11-05"]
    assert out["close"] == [41574.72]
    assert out["volume"] == [13210.7]
    assert out["foreign"] == [-911.9]


def test_open_outside_the_day_range_is_clamped():
    import pandas as pd

    from compute.kline import kline_payload

    rows = [{"date": "2022-02-23", "open": 90.73, "max": 90.5, "min": 84.7, "close": 85.0, "Trading_Volume": 1000}]
    out = kline_payload(rows, pd.Series(dtype=float), {})
    assert out["open"] == [90.5]


def test_foreign_net_buy_is_on_the_volume_share_basis():
    import pandas as pd

    from compute.kline import kline_payload

    rows = [{"date": "2021-01-04", "open": 100, "max": 100, "min": 100, "close": 100, "Trading_Volume": 2000}]
    out = kline_payload(rows, pd.Series({pd.Timestamp("2021-01-04"): 4.0}), {"2021-01-04": 10.0})
    assert out["volume"] == [8] and out["foreign"] == [40]
