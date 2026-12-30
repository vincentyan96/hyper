import json
from types import SimpleNamespace

from summarize import company_report as cr
from summarize.company_report import OUTLOOK, POSITION, check, clean, schema

SOURCE = "本公司113年營業收入115,373,282仟元，印刷電路板占98.82%，並擴建光復新廠。"


def report(**position):
    r = clean({"position": position, "outlook": {}}, 4)
    return r


def test_clean_keeps_expected_fields_only():
    r = clean({"position": {"business": [" 印刷電路板 ", ""], "x": ["?"]}, "outlook": {"rnd": ["a"] * 9}}, 4)
    assert set(r["position"]) == set(POSITION) and set(r["outlook"]) == set(OUTLOOK)
    assert r["position"]["business"] == ["印刷電路板"]
    assert len(r["outlook"]["rnd"]) == 4


def test_check_numbers_and_words():
    ok = report(business=["公司表示主要產品為印刷電路板，占營業收入98.82%。"])
    assert check(ok, SOURCE, ["利多"]) is None
    assert check(report(business=["營收成長12%"]), SOURCE, []) == "numbers not in source: 12"
    assert check(report(business=["這是利多"]), SOURCE, ["利多"]) == "banned words: 利多"
    assert check(report(), SOURCE, []) == "empty"


def test_schema_shape():
    s = schema()
    assert s["properties"]["position"]["properties"]["ai_role"] == {"type": "array", "items": {"type": "string"}}
    assert s["required"] == ["position", "outlook"]


CFG = {"prompt": "p", "prompt_version": "v", "model": "m", "banned_words": ["利多"], "attempts": 2, "max_tokens": 10,
       "max_items": 4, "effort": "low", "price_per_mtok": {"input": 1, "output": 1}}


def summarized(monkeypatch, *answers):
    monkeypatch.setattr(cr, "_add_spend", lambda *_a: None)
    left, calls = list(answers), []

    def create(**kw):
        calls.append(kw)
        text = json.dumps({"position": {"business": left.pop(0)}, "outlook": {}}, ensure_ascii=False)
        return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text=text)],
                               usage=SimpleNamespace(input_tokens=1, output_tokens=1))
    client = SimpleNamespace(messages=SimpleNamespace(create=create))
    return cr.summarize(client, "1", "甲", "f.pdf", {"letter": "", "operations": SOURCE}, CFG), calls


def test_rejected_report_is_sent_back(monkeypatch):
    r, calls = summarized(monkeypatch, ["這是利多"], ["主要產品為印刷電路板"])
    assert r["status"] == "ok" and r["calls"] == 2 and "利多" in calls[1]["messages"][-1]["content"]


def test_statements_that_still_fail_are_left_out(monkeypatch):
    r, _ = summarized(monkeypatch, ["這是利多"], ["主要產品為印刷電路板", "營收成長12%"])
    assert r["status"] == "ok" and r["report"]["position"]["business"] == ["主要產品為印刷電路板"]
    r, _ = summarized(monkeypatch, ["這是利多"], ["這是利多"])
    assert r["status"] == "rejected"
