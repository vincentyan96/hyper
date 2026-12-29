from sources.daily_quotes import merge_prices, merge_valuation, normalize, table_dates


def test_normalize_merges_markets_and_tables():
    raw = {
        "twse_quotes": [{"Date": "1151019", "Code": "2330", "ClosingPrice": "2,450.00", "OpeningPrice": "2,430.00",
                         "HighestPrice": "2,460.00", "LowestPrice": "2,420.00", "TradeVolume": "30,000,000", "TradeValue": "73,500,000,000", "Change": "-15.0000"}],
        "twse_valuation": [{"Date": "1151019", "Code": "2330", "PEratio": "28.40", "DividendYield": "0.90", "PBratio": "8.10"},
                           {"Date": "1151019", "Code": "1101", "PEratio": "", "DividendYield": "2.93", "PBratio": "0.88"}],
        "tpex_quotes": [{"Date": "1151019", "SecuritiesCompanyCode": "6488", "Close": "450.00", "Open": "445.00",
                         "High": "452.00", "Low": "444.00", "TradingShares": "1000000", "TransactionAmount": "449,000,000"}],
        "tpex_valuation": [{"Date": "1151019", "SecuritiesCompanyCode": "6488", "PriceEarningRatio": "20.1",
                            "YieldRatio": "2.5", "PriceBookRatio": "1.9"}],
    }
    out = normalize(raw)
    assert out["2330"] == {"date": "2026-10-19", "close": 2450.0, "open": 2430.0, "high": 2460.0, "low": 2420.0,
                           "volume": 30000000.0, "turnover": 73500000000.0, "change": -15.0, "per": 28.4, "pbr": 8.1, "dividend_yield": 0.9}
    assert out["1101"]["per"] is None  # loss: no P/E
    assert out["6488"]["close"] == 450.0 and out["6488"]["per"] == 20.1
    assert out["6488"]["turnover"] == 449000000.0


def test_merge_appends_only_newer_days():
    finmind = [{"date": "2026-10-15", "close": 2400.0}, {"date": "2026-10-16", "close": 2420.0}]
    daily = [{"date": "2026-10-16", "close": 9999.0}, {"date": "2026-10-19", "close": 2450.0}, {"date": "2026-10-20", "close": None}]
    assert merge_prices(finmind, daily)[-1] == {"date": "2026-10-19", "close": 2450.0}
    assert len(merge_prices(finmind, daily)) == 3


def test_merge_carries_daily_volume():
    finmind = [{"date": "2026-10-16", "close": 2420.0, "Trading_Volume": 43046982}]
    daily = [{"date": "2026-10-19", "close": 2450.0, "volume": 30000000.0}]
    assert merge_prices(finmind, daily)[-1] == {"date": "2026-10-19", "close": 2450.0, "Trading_Volume": 30000000.0}


def test_merge_valuation_maps_missing_per_to_zero():
    finmind = [{"date": "2026-10-16", "PER": 0.0, "PBR": 0.88, "dividend_yield": 2.93}]
    daily = [{"date": "2026-10-19", "per": None, "pbr": 0.9, "dividend_yield": 2.9}]
    assert merge_valuation(finmind, daily)[-1] == {"date": "2026-10-19", "PER": 0.0, "PBR": 0.9, "dividend_yield": 2.9}


def test_table_dates_per_table():
    raw = {
        "twse_quotes": [{"Date": "1151019", "Code": "2330"}, {"Date": "1151016", "Code": "1101"}],
        "twse_valuation": [{"Date": "1151016", "Code": "2330"}],
        "tpex_quotes": [],
    }
    assert table_dates(raw) == {"twse_quotes": "2026-10-19", "twse_valuation": "2026-10-16",
                                "tpex_quotes": None, "tpex_valuation": None}


def test_merge_carries_open_and_turnover_for_the_k_line():
    finmind = [{"date": "2026-10-16", "close": 2420.0}]
    daily = [{"date": "2026-10-19", "close": 2450.0, "open": 2430.0, "high": 2460.0, "low": 2420.0,
              "volume": 30000000.0, "turnover": 73500000000.0}]
    assert merge_prices(finmind, daily)[-1] == {"date": "2026-10-19", "close": 2450.0, "open": 2430.0, "max": 2460.0,
                                                "min": 2420.0, "Trading_Volume": 30000000.0, "Trading_money": 73500000000.0}


def test_quotes_date_waits_for_the_stock_tables(tmp_path, monkeypatch):
    import build
    from sources import daily_quotes

    monkeypatch.setattr(daily_quotes, "CACHE_DIR", tmp_path)
    (tmp_path / "2026-12-28.json").write_text("{}")
    (tmp_path / "2026-12-28.complete").touch()
    # 14:13 on the 29th: the index is out, the stock tables are not
    assert build.quotes_date("2026-12-29") == "2026-12-28"
    # one market saved, the other still missing
    (tmp_path / "2026-12-29.json").write_text("{}")
    assert build.quotes_date("2026-12-29") == "2026-12-28"
    (tmp_path / "2026-12-29.complete").touch()
    assert build.quotes_date("2026-12-29") == "2026-12-29"
    assert build.quotes_date(None) is None
