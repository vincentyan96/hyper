"""AI rewrite of the market report: a section is used only when it passes both checks (spec 1.3, 9.1)."""

import json
from types import SimpleNamespace

import summarize.market_report as mr

REPORT = {"sections": [
    {"key": "trend", "title": "趨勢", "lines": ["加權指數收 46,822.08 點，下跌 289.18 點（0.6%）。"]},
    {"key": "flows", "title": "籌碼", "lines": ["外資及陸資當日買賣超 -767.4 億元。"]},
    {"key": "macro", "title": "總經", "lines": ["10/28（週三）美國聯準會利率決策。"]},
]}


class FakeClient:
    def __init__(self, out):
        self.messages = SimpleNamespace(create=lambda **_: SimpleNamespace(
            stop_reason="end_turn", content=[SimpleNamespace(type="text", text=json.dumps(out, ensure_ascii=False))]))


def run(out, tmp_path, monkeypatch):
    monkeypatch.setattr(mr, "REJECT_LOG", tmp_path / "rejected.jsonl")
    return mr.rewrite(REPORT, FakeClient(out), "test-model")


def test_good_rewrite_is_used(tmp_path, monkeypatch):
    got = run({"trend": "加權指數今天收在 46,822.08 點，跌 289.18 點，跌幅 0.6%。",
               "flows": "外資及陸資當日賣超 767.4 億元。", "macro": "10/28 美國聯準會將公布利率決策。"}, tmp_path, monkeypatch)
    assert [s.get("source") for s in got["sections"]] == ["ai", "ai", "ai"]
    assert got["model"] == "test-model"


def test_invented_number_drops_the_section(tmp_path, monkeypatch):
    got = run({"trend": "加權指數收 46,822.08 點，近 5 日跌 5.3%。", "flows": "外資及陸資當日買賣超 -767.4 億元。",
               "macro": "10/28（週三）美國聯準會利率決策。"}, tmp_path, monkeypatch)
    trend = got["sections"][0]
    assert "source" not in trend and trend["lines"] == REPORT["sections"][0]["lines"]
    logged = [json.loads(line) for line in (tmp_path / "rejected.jsonl").read_text(encoding="utf-8").splitlines()]
    assert [r["section"] for r in logged] == ["trend"]


def test_banned_word_drops_the_section(tmp_path, monkeypatch):
    got = run({"trend": "加權指數收 46,822.08 點，下跌 289.18 點（0.6%）。", "flows": "外資賣超 767.4 億元，看空氣氛濃厚。",
               "macro": "10/28（週三）美國聯準會利率決策。"}, tmp_path, monkeypatch)
    assert [s.get("source") for s in got["sections"]] == ["ai", None, "ai"]
    assert "看空" in (tmp_path / "rejected.jsonl").read_text(encoding="utf-8")
