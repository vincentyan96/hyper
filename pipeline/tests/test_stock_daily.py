"""Shared daily summary per stock: input facts, checks, one retry, and nothing spent on unchanged input."""

import json
from types import SimpleNamespace

from summarize import stock_daily as sd

CFG = {"prompt": "p", "prompt_version": "v", "model": "m", "banned_words": ["買進"], "attempts": 2, "max_tokens": 10,
       "effort": "low", "price_per_mtok": {"input": 1, "output": 1}, "parallel": 2, "daily_budget_usd": 1}
DOC = {"code": "2330", "name": "台積電", "technical": {"returns": {"5": -0.031, "20": 0.0}},
       "health": [{"title": "獲利成長", "text": "營收年增 39.0%。"}],
       "news": [{"date": "2026-12-28", "subject": "公告\n配息", "summary": None}, {"date": "2026-12-01", "subject": "舊", "summary": None}]}
BRIEF = {"date": "2026-12-29", "price": "收盤 2,000 元", "events": [{"kind": "news", "text": "x"}, {"kind": "chips", "text": "外資連續 5 個交易日買超"}]}


class Client:
    def __init__(self, *answers):
        self.answers, self.calls = list(answers), []
        self.messages = SimpleNamespace(create=self.create)

    def create(self, **kw):
        self.calls.append(kw)
        text = json.dumps({"points": self.answers.pop(0)}, ensure_ascii=False)
        return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text=text)],
                               usage=SimpleNamespace(input_tokens=1000, output_tokens=100))


def test_facts_hold_recent_news_and_template_events_only():
    f = sd.facts(DOC, BRIEF)
    assert f["facts"]["近 5 個交易日"] == "下跌 3.1%" and f["facts"]["其他事實"] == ["外資連續 5 個交易日買超"]
    assert f["news"] == [{"日期": "2026-12-28", "重點": ["公告配息"]}]


def test_rejected_answer_is_sent_back_with_the_reason():
    c = Client(["可買進"], ["收盤 2,000 元。"])
    r = sd.summarize(c, "2330", "2026-12-29", "收盤 2,000 元", CFG)
    assert r["status"] == "ok" and "買進" in c.calls[1]["messages"][-1]["content"]


def test_nothing_is_shown_when_every_attempt_fails():
    r = sd.summarize(Client(["漲 9%"], ["漲 9%"]), "2330", "2026-12-29", "收盤 2,000 元", CFG)
    assert r["status"] == "rejected" and r["points"] == []


def test_run_skips_unchanged_input(tmp_path):
    items = {"2330": ("2026-12-29", "收盤 2,000 元")}
    store, spend = tmp_path / "s", tmp_path / "b"
    assert sd.run(Client(["收盤 2,000 元。"]), items, CFG, store, spend)["ok"] == 1
    assert sd.run(Client(), items, CFG, store, spend)["todo"] == 0
    assert sd.points_for("2330", "2026-12-29", store) == ["收盤 2,000 元。"]
    assert sd.points_for("2330", "2026-12-30", store) == []
