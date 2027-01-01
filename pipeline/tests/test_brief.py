from datetime import date
from pathlib import Path

import yaml

from compute.brief import chart_facts, etf_brief, fmt_price, recent_closes, stock_brief

CONFIG = Path(__file__).resolve().parents[1] / "config"
TH = yaml.safe_load((CONFIG / "thresholds.yaml").read_text(encoding="utf-8"))["brief"]
COPY = yaml.safe_load((CONFIG / "copy_zh_tw.yaml").read_text(encoding="utf-8"))["brief"]
TODAY = date(2026, 10, 23)


def doc(**extra):
    base = {
        "code": "2330", "name": "台積電", "as_of": "2026-10-22",
        "price": {"close": 2385.0, "change": -35.0, "change_pct": -0.01446, "date": "2026-10-22"},
        "news": [], "chips": {"streak": {"foreign": 0, "trust": 0, "dealer": 0}},
        "technical": {"year_position": 0.5, "year_high": 2585.0, "year_low": 1375.0},
    }
    return base | extra


def kinds(b):
    return [e["kind"] for e in b["events"]]


def test_quiet_day_has_only_the_close():
    b = stock_brief(doc(), None, TODAY, TH, COPY)
    assert b["price"] == "收盤 2,385 元，下跌 1.4%"
    assert b["events"] == [] and b["href"] == "/stock/2330/" and b["date"] == "2026-10-22"


def test_price_wording():
    up = doc(price={"close": 106.9, "change_pct": 0.02, "date": "2026-10-22"})
    flat = doc(price={"close": 50.0, "change_pct": 0.0, "date": "2026-10-22"})
    assert stock_brief(up, None, TODAY, TH, COPY)["price"] == "收盤 106.9 元，上漲 2.0%"
    assert stock_brief(flat, None, TODAY, TH, COPY)["price"] == "收盤 50 元，與前一日相同"
    assert fmt_price(12.35) == "12.35"


def test_news_from_the_latest_trading_day_on():
    news = [
        {"date": "2026-10-23", "subject": "董事會決議", "summary": ["a", "b", "c"]},
        {"date": "2026-10-22", "subject": "法說會\n 說明", "summary": None},
        {"date": "2026-10-21", "subject": "舊消息", "summary": None},
    ]
    b = stock_brief(doc(news=news), None, TODAY, TH, COPY)
    assert [e["text"] for e in b["events"]] == ["重大訊息：董事會決議", "重大訊息：法說會說明"]
    assert b["events"][0]["summary"] == ["a", "b", "c"]


def test_ex_dividend_window_edges():
    inside = stock_brief(doc(), {"date": "2026-10-30", "cash": 4.5}, TODAY, TH, COPY)
    assert inside["events"] == [{"kind": "ex", "text": "10/30 除息，現金 4.5 元"}]
    assert stock_brief(doc(), {"date": "2026-10-31", "cash": 4.5}, TODAY, TH, COPY)["events"] == []
    assert stock_brief(doc(), {"date": "2026-10-22", "cash": 4.5}, TODAY, TH, COPY)["events"] == []
    stock_only = stock_brief(doc(), {"date": "2026-10-23", "cash": None}, TODAY, TH, COPY)
    assert stock_only["events"][0]["text"] == "10/23 除權息"


def test_streaks_at_the_threshold():
    chips = {"streak": {"foreign": -12, "trust": 5, "dealer": 4}}
    b = stock_brief(doc(chips=chips), None, TODAY, TH, COPY)
    assert [e["text"] for e in b["events"]] == ["外資連續 12 個交易日賣超", "投信連續 5 個交易日買超"]


def test_one_year_range_edges():
    high = doc(technical={"year_position": 0.95, "year_high": 2585.0, "year_low": 1375.0})
    low = doc(technical={"year_position": 0.05, "year_high": 2585.0, "year_low": 1375.0})
    middle = doc(technical={"year_position": 0.94, "year_high": 2585.0, "year_low": 1375.0})
    assert stock_brief(high, None, TODAY, TH, COPY)["events"][0]["text"] == "收盤接近近一年最高價 2,585 元"
    assert stock_brief(low, None, TODAY, TH, COPY)["events"][0]["text"] == "收盤接近近一年最低價 1,375 元"
    assert stock_brief(middle, None, TODAY, TH, COPY)["events"] == []


def test_missing_sections():
    bare = {"code": "9999", "name": "測試", "as_of": "2026-10-22", "latest_close": 10.0}
    b = stock_brief(bare, None, TODAY, TH, COPY)
    assert b["price"] == "收盤 10 元" and b["events"] == []
    assert stock_brief({"code": "9999", "name": "測試"}, None, TODAY, TH, COPY)["price"] is None


def test_etf_has_close_and_ex_dividend_only():
    e = {"code": "0056", "name": "元大高股息", "as_of": "2026-10-22", "close": 36.12}
    b = etf_brief(e, {"date": "2026-10-24", "cash": 0.866}, TODAY, TH, COPY)
    assert b == {
        "name": "元大高股息", "href": None, "date": "2026-10-22", "price": "收盤 36.12 元",
        "events": [{"kind": "ex", "text": "10/24 除息，現金 0.866 元"}],
    }


def test_recent_closes_carry_over_days_without_trading():
    history = {"dates": ["2026-10-19", "2026-10-21", "2026-10-22"], "close": [10.0, 11.0, 12.345]}
    assert recent_closes(history, ["2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"]) == [10.0, 11.0, 12.35, 12.35]
    assert recent_closes({"dates": ["2026-10-22"], "close": [5.0]}, ["2026-10-21", "2026-10-22"]) == [None, 5.0]
    assert recent_closes(None, ["2026-10-22"]) == [None]


def test_chart_facts_leave_out_what_is_unknown():
    d = doc(technical={"year_position": 0.6}, chips={"net": {"foreign": {"5": -8426.4}, "trust": {"5": None}}})
    assert chart_facts(d, None, []) == {"closes": [], "year": 0.6, "chips": {"foreign": -8426}}
    assert chart_facts({"code": "0056"}, None, []) == {"closes": [], "year": None, "chips": None}
