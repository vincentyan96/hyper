from sources.ex_rights import parse, roc_slash_to_iso
from transform.dividends import clean_dividends, dedupe_dividends, zero_cash_dates


def row(date, ex, cash, stock=0.0):
    return {"date": date, "CashExDividendTradingDate": ex, "CashEarningsDistribution": cash,
            "CashStatutorySurplus": 0.0, "StockExDividendTradingDate": "", "StockEarningsDistribution": stock}


def test_repeated_row_counts_once():
    rows = [row("2022-07-11", "2022-07-18", 1.248), row("2022-07-24", "2022-07-18", 1.248), row("2022-11-20", "2022-11-16", 0.8)]
    assert [r["CashEarningsDistribution"] for r in dedupe_dividends(rows)] == [1.248, 0.8]


def test_zero_row_next_to_the_real_one_is_dropped():
    rows = [row("2026-07-18", "2026-07-16", 0.0), row("2026-07-22", "2026-07-16", 4.75)]
    assert [r["CashEarningsDistribution"] for r in dedupe_dividends(rows)] == [4.75]


def test_zero_cash_filled_from_exchange_only_when_listed():
    rows = [row("2026-01-26", "2026-01-20", 0.0), row("2026-10-25", "2026-10-22", 0.0)]
    official = {("00881", "2026-01-20"): 2.65}
    out = clean_dividends(rows, "00881", official)
    assert [r["CashEarningsDistribution"] for r in out] == [2.65, 0.0]
    assert out[0]["filled_from"] == "TWSE TWT49U"
    # another code's amount is not used
    assert clean_dividends(rows, "0056", official)[0]["CashEarningsDistribution"] == 0.0


def test_zero_cash_dates_only_past_days():
    rows = [row("2026-01-26", "2026-01-20", 0.0), row("2026-10-25", "2026-10-22", 0.0), row("2026-08-24", "2026-08-18", 4.6)]
    assert zero_cash_dates(rows, "2026-10-21") == ["2026-01-20"]


def test_parse_twt49u_keeps_cash_only_rows():
    payload = {"fields": ["資料日期", "股票代號", "股票名稱", "除權息前收盤價", "除權息參考價", "權值+息值", "權/息"],
               "data": [["115年01月20日", "00881", "國泰台灣科技龍頭", "35.87", "33.22", "2.650000", "息"],
                        ["115年07月16日", "2330", "台積電", "1,000", "990", "10.000000", "權息"]]}
    assert parse(payload) == {"00881|2026-01-20": 2.65}
    assert roc_slash_to_iso("114年11月18日") == "2025-11-18"
