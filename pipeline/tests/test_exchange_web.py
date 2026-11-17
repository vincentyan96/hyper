from datetime import date

from sources import exchange_web as w
from sources.daily_quotes import normalize

D = date(2026, 11, 17)
GREEN = "<p style= color:green>-</p>"
RED = "<p style= color:red>+</p>"


def test_roc_and_sign():
    assert w.roc(D) == "1151117"
    assert w.sign(GREEN) == "-"
    assert w.sign(RED) == "+"
    assert w.sign(" ") == ""
    assert w.sign("<p>X</p>") == ""


def test_not_published_gives_no_rows():
    empty = {"stat": "很抱歉，沒有符合條件的資料!"}
    assert w.twse_index_rows(empty, D) == []
    assert w.twse_quote_rows(empty, D) == []
    assert w.twse_valuation_rows(empty, D) == []
    assert w.tpex_quote_rows({"stat": "ok", "tables": []}, D) == []


def test_index_rows_match_openapi_shape():
    payload = {"stat": "OK", "tables": [
        {"fields": ["指數", "收盤指數", "漲跌(+/-)", "漲跌點數", "漲跌百分比(%)", "特殊處理註記"],
         "data": [["發行量加權股價指數", "41,040.08", GREEN, "2,635.04", "-6.03", ""]]},
        {"fields": ["成交統計", "成交金額(元)"], "data": [["1.一般股票", "1"]]},
    ]}
    assert w.twse_index_rows(payload, D) == [{
        "日期": "1151117", "指數": "發行量加權股價指數", "收盤指數": "41040.08", "漲跌": "-",
        "漲跌點數": "2,635.04", "漲跌百分比": "-6.03", "特殊處理註記": "",
    }]


def test_quotes_and_valuation_normalize_like_openapi():
    raw = {
        "twse_quotes": w.twse_quote_rows({"stat": "OK", "tables": [{
            "fields": ["證券代號", "證券名稱", "成交股數", "成交筆數", "成交金額", "開盤價", "最高價", "最低價", "收盤價",
                       "漲跌(+/-)", "漲跌價差"],
            "data": [["2330", "台積電", "52,604,545", "1", "119,305,254,268", "2,340.00", "2,350.00", "2,215.00",
                      "2,215.00", GREEN, "135.00"],
                     ["9999", "無比較", "0", "0", "0", "--", "--", "--", "--", "<p>X</p>", "0.00"]]}]}, D),
        "twse_valuation": w.twse_valuation_rows({"stat": "OK", "fields": ["證券代號", "證券名稱", "收盤價", "殖利率(%)",
                                                                        "股利年度", "本益比", "股價淨值比"],
                                                 "data": [["2330", "台積電", "2215", "0.99", 114, "22.54", "8.21"]]}, D),
        "tpex_quotes": w.tpex_quote_rows({"stat": "ok", "tables": [{
            "fields": ["代號", "名稱", "收盤", "漲跌", "開盤", "最高", "最低", "均價", "成交股數", "成交金額(元)"],
            "data": [["6488", "環球晶", "546.00", "-31.00 ", "544.00", "575.00", "535.00", "548.79", "10,450,392",
                      "5,735,050,150"]]}]}, D),
        "tpex_valuation": w.tpex_valuation_rows({"stat": "ok", "tables": [{
            "fields": ["股票代號", "公司名稱", "本益比", "每股股利", "股利年度", "殖利率(%)", "股價淨值比"],
            "data": [["6488", "環球晶   ", "30.74", "8", 114, "1.41", "1.98"]]}]}, D),
    }
    out = normalize(raw)
    assert out["2330"] == {"date": "2026-11-17", "close": 2215.0, "open": 2340.0, "high": 2350.0, "low": 2215.0,
                           "volume": 52604545.0, "turnover": 119305254268.0, "change": -135.0,
                           "per": 22.54, "pbr": 8.21, "dividend_yield": 0.99}
    assert out["9999"]["close"] is None and out["9999"]["change"] == 0.0
    assert out["6488"] == {"date": "2026-11-17", "close": 546.0, "open": 544.0, "high": 575.0, "low": 535.0,
                           "volume": 10450392.0, "turnover": 5735050150.0, "per": 30.74, "pbr": 1.98,
                           "dividend_yield": 1.41}


def test_total_institutional_rows_use_finmind_names():
    payload = {"stat": "OK", "fields": ["單位名稱", "買進金額", "賣出金額", "買賣差額"], "data": [
        ["自營商(自行買賣)", "11,496,783,828", "8,378,155,285", "1"],
        ["外資及陸資(不含外資自營商)", "338,983,315,457", "409,172,527,620", "1"],
        ["合計", "405,725,003,660", "520,119,057,857", "1"],
    ]}
    assert w.total_institutional_rows(payload, D) == [
        {"date": "2026-11-17", "name": "Dealer_self", "buy": 11496783828, "sell": 8378155285},
        {"date": "2026-11-17", "name": "Foreign_Investor", "buy": 338983315457, "sell": 409172527620},
        {"date": "2026-11-17", "name": "total", "buy": 405725003660, "sell": 520119057857},
    ]


def test_stock_institutional_rows_both_markets():
    t86 = {"stat": "OK", "fields": ["證券代號", "證券名稱", *[c for pair in w.T86_COLUMNS.values() for c in pair]],
           "data": [["2330", "台積電", "27,563,299", "36,029,792", "0", "0", "188,658", "2,492,015",
                     "1,116,700", "340,550", "2,777,108", "467,394"]]}
    rows = {r["name"]: (r["buy"], r["sell"]) for r in w.twse_institutional_rows(t86, D)}
    assert rows == {"Foreign_Investor": (27563299, 36029792), "Foreign_Dealer_Self": (0, 0),
                    "Investment_Trust": (188658, 2492015), "Dealer_self": (1116700, 340550),
                    "Dealer_Hedging": (2777108, 467394)}
    tpex = {"stat": "ok", "tables": [{"fields": ["x"] * 24, "data": [[
        "6488", "環球晶", "4,022,901", "3,508,193", "514,708", "0", "0", "0", "4,022,901", "3,508,193", "514,708",
        "12,577", "125,000", "-112,423", "109,400", "67,500", "41,900", "109,537", "245,456", "-135,919",
        "218,937", "312,956", "-94,019", "308,266"]]}]}
    rows = {r["name"]: (r["buy"], r["sell"]) for r in w.tpex_institutional_rows(tpex, D)}
    assert rows == {"Foreign_Investor": (4022901, 3508193), "Foreign_Dealer_Self": (0, 0),
                    "Investment_Trust": (12577, 125000), "Dealer_self": (109400, 67500),
                    "Dealer_Hedging": (109537, 245456)}
