import pytest

from compute.index_attribution import attribute, official_change
from compute.shares import TPEX_FIELDS, common_shares, shares_by_code

CFG = {"top_n": 5, "sector_tolerance": 0.002, "residual_points": 5, "residual_share": 0.05}
INDUSTRIES = {"24": "半導體", "17": "金融保險"}


def company(code, name, industry, capital, par="新台幣                 10.0000元", preferred="0"):
    return {"公司代號": code, "公司簡稱": name, "產業別": industry, "實收資本額": str(capital), "普通股每股面額": par, "特別股": preferred}


def index_row(name, close, sign, pts, pct, day="1151016"):
    return {"日期": day, "指數": name, "收盤指數": str(close), "漲跌": sign, "漲跌點數": str(pts), "漲跌百分比": str(pct)}


# A: 6 shares at 100 -> 110 (+10%); B: 8 shares at 50 -> 45 (-10%). Weights 0.6 / 0.4 of 1,000 value.
# Index 1000 -> 1020: A contributes 1000 x 0.6 x 10% = +60, B 1000 x 0.4 x -10% = -40.
QUOTES = {
    "A": {"date": "2026-10-16", "close": 110.0, "change": 10.0},
    "B": {"date": "2026-10-16", "close": 45.0, "change": -5.0},
    "DR": {"date": "2026-10-16", "close": 25.0, "change": 1.0},
}
COMPANIES = [
    company("A", "甲", "24", 60),
    company("B", "乙", "17", 80),
    company("DR", "丙-DR", "91", 1000, par="美金0.0050元"),
]
INDEX = [
    index_row("發行量加權股價指數", 1020, "+", 20, 2.0),
    index_row("半導體類指數", 550, "+", 50, 10.0),
    index_row("金融保險類指數", 900, "-", 100, 10.0),
]


def test_common_shares():
    assert common_shares(company("X", "", "01", 1000)) == 100
    assert common_shares(company("X", "", "01", 1000, preferred="40")) == 60
    assert common_shares(company("X", "", "01", 1000, par="新台幣                  2.5000元")) == 400
    assert common_shares(company("X", "", "01", 1000, par="無面額")) is None
    assert common_shares(company("X", "", "01", 1000, par="美金0.05元")) is None


def test_shares_from_both_tables():
    tpex = {"SecuritiesCompanyCode": "6488", "ParValueOfCommonStock": "新台幣                 10.0000元",
            "Paidin.Capital.NTDollars": "4370000000", "PreferredStock.shares": "0"}
    assert common_shares(tpex, TPEX_FIELDS) == 437_000_000
    dr = company("9105", "泰金寶-DR", "91", 1000, par="泰銖1元")
    assert shares_by_code([company("2330", "台積電", "24", 1000), dr], [tpex]) == {"2330": 100, "6488": 437_000_000}


def test_official_change_signs():
    assert official_change([index_row("T", 47111.26, "-", 141.39, 0.30)], "T") == (47111.26, -141.39, pytest.approx(-0.003))
    assert official_change(INDEX, "missing") is None


def test_attribution_reconciles_and_ranks():
    r = attribute(QUOTES, COMPANIES, INDEX, INDUSTRIES, CFG)
    assert r["as_of"] == "2026-10-16" and r["change"] == 20 and r["change_pct"] == pytest.approx(0.02)
    assert [(s["code"], round(s["points"], 6), round(s["weight"], 6)) for s in r["up"]] == [("A", 60.0, 0.6)]
    assert [(s["code"], round(s["points"], 6)) for s in r["down"]] == [("B", -40.0)]
    assert r["attributed"] == pytest.approx(20) and r["residual"] == pytest.approx(0)
    assert r["count"] == 2 and r["excluded"] == 1  # the DR is left out
    assert r["advancers"] == 1 and r["decliners"] == 1
    assert [(i["name"], round(i["points"], 6), i["return"]) for i in r["industries"]] == [("半導體", 60.0, 0.1), ("金融保險", -40.0, pytest.approx(-0.1))]
    assert r["unverified_industries"] == []
    assert r["largest"] == {"code": "A", "name": "甲", "points": pytest.approx(60), "return": pytest.approx(0.1), "weight": pytest.approx(0.6)}


def test_industry_dropped_when_official_sector_disagrees():
    index = INDEX[:2] + [index_row("金融保險類指數", 900, "-", 100, 9.0)]  # computed -10% vs official -9%
    r = attribute(QUOTES, COMPANIES, index, INDUSTRIES, CFG)
    assert [i["name"] for i in r["industries"]] == ["半導體"]
    assert r["unverified_industries"] == ["金融保險"]


def test_industry_without_name_is_dropped():
    r = attribute(QUOTES, COMPANIES, INDEX, {"24": "半導體"}, CFG)
    assert r["unverified_industries"] == ["17"]


def test_not_published_when_total_does_not_reconcile():
    index = [index_row("發行量加權股價指數", 1040, "+", 40, 4.0)] + INDEX[1:]  # stocks sum to +20, official +40
    assert attribute(QUOTES, COMPANIES, index, INDUSTRIES, CFG) is None


def test_not_published_when_days_differ():
    index = [dict(r, 日期="1151019") for r in INDEX]
    assert attribute(QUOTES, COMPANIES, index, INDUSTRIES, CFG) is None
    mixed = dict(QUOTES, B={"date": "2026-10-15", "close": 45.0, "change": -5.0})
    assert attribute(mixed, COMPANIES, INDEX, INDUSTRIES, CFG) is None


def test_untraded_stock_is_skipped():
    quotes = dict(QUOTES, B={"date": "2026-10-16", "close": None, "change": None})
    index = [index_row("發行量加權股價指數", 1100, "+", 100, 10.0)] + INDEX[1:]  # only A: 1000 x 1.0 x 10%
    r = attribute(quotes, COMPANIES, index, INDUSTRIES, CFG)
    assert r["attributed"] == pytest.approx(100) and r["down"] == []
