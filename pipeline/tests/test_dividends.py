from pathlib import Path

import pandas as pd
import pytest
import yaml

from compute.indicator_status import load_rules

from compute.dividends import history_by_year, next_ex_dividend, yield_position
from sources.exchange import normalize_tpex, normalize_twse, roc_to_iso

TH = yaml.safe_load((Path(__file__).resolve().parent.parent / "config" / "thresholds.yaml").read_text(encoding="utf-8"))["valuation"]
TH.update(load_rules()["percentile_levels"])  # cut-offs live in indicator_rules.yaml


def div(ex, cash=0.0, stock=0.0):
    return {"CashEarningsDistribution": cash, "CashStatutorySurplus": 0.0, "CashExDividendTradingDate": ex if cash else "",
            "StockEarningsDistribution": stock, "StockStatutorySurplus": 0.0, "StockExDividendTradingDate": ex if stock else ""}


def test_history_groups_quarterly_dividends_by_ex_year():
    rows = [div("2025-03-17", 4.5), div("2025-06-12", 4.5), div("2025-09-16", 5.0), div("2025-12-11", 5.0), div("2026-03-17", 6.0)]
    out = history_by_year(rows, years=5, as_of=pd.Timestamp("2026-10-16"))
    assert [(y["year"], y["cash"], y["times"]) for y in out] == [(2026, 6.0, 1), (2025, 19.0, 4)]


def test_history_keeps_stock_dividends_and_limits_years():
    rows = [div("2019-08-01", 1.0), div("2024-08-15", stock=1.948)]
    out = history_by_year(rows, years=5, as_of=pd.Timestamp("2026-10-16"))
    assert [(y["year"], y["cash"], y["stock"]) for y in out] == [(2024, 0.0, 1.948)]


def test_yield_position():
    days = pd.bdate_range(end="2026-10-16", periods=1300)
    yields = pd.Series([float(i % 100) / 10 for i in range(len(days))], index=days)
    yields.iloc[-1] = 9.95
    out = yield_position(yields, TH)
    assert out["current"] == pytest.approx(0.0995)
    assert out["zone"] == "high"


def test_next_ex_dividend_picks_earliest_upcoming():
    preview = [
        {"code": "2330", "ex_date": "2026-12-10", "cash": 7.0, "kind": "息"},
        {"code": "2330", "ex_date": "2026-09-16", "cash": 7.0, "kind": "息"},
        {"code": "2317", "ex_date": "2026-10-20", "cash": 5.6, "kind": "息"},
    ]
    assert next_ex_dividend(preview, "2330", pd.Timestamp("2026-10-16"))["ex_date"] == "2026-12-10"
    assert next_ex_dividend(preview, "1216", pd.Timestamp("2026-10-16")) is None


def test_exchange_normalization():
    assert roc_to_iso("1151015") == "2026-10-15"
    twse = normalize_twse([{"Date": "1151015", "Code": "00401A", "Exdividend": "息", "CashDividend": "0.131000"}])
    assert twse == [{"code": "00401A", "ex_date": "2026-10-15", "kind": "息", "cash": 0.131, "market": "twse"}]
    tpex = normalize_tpex([{"ExRrightsExDividendDate": "1151007", "SecuritiesCompanyCode": "2947",
                            "ExRrightsExDividend": "除息", "CashDividend": "1.00000000"}])
    assert tpex[0]["ex_date"] == "2026-10-07" and tpex[0]["cash"] == 1.0


def test_yield_position_needs_a_dividend():
    import pandas as pd
    from compute.dividends import yield_position
    zeros = pd.Series(0.0, index=pd.date_range("2024-01-01", periods=600))
    assert yield_position(zeros, {"years": 5, "min_history_days": 60}) is None
