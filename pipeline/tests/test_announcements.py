import json
from types import SimpleNamespace

from sources.announcements import normalize
from summarize.announcements import check, lines, numbers_in, run, summarize_one

TWSE_ROW = {"出表日期": "1151019", "發言日期": "1151018", "發言時間": "70003", "公司代號": "2330", "公司名稱": "台積電",
            "主旨 ": "公告本公司董事會決議配發現金股利\r\n每股新台幣6元", "符合條款": "第14款", "事實發生日": "1151016",
            "說明": "1.董事會決議日期：115/10/16\r\n2.每股配發現金股利新台幣6元，合計155,594,254,800元"}
TPEX_ROW = {"Date": "1151018", "發言日期": "1151017", "發言時間": "143000", "SecuritiesCompanyCode": "6488", "CompanyName": "環球晶",
            "主旨": "代子公司公告取得設備", "符合條款": "第20款", "事實發生日": "", "說明": "交易金額：美金12.5百萬元"}

CFG = {"model": "claude-haiku-5-5", "prompt_version": "announcement_v1", "prompt": "p", "effort": "low", "max_tokens": 4000,
       "price_per_mtok": {"input": 0.10, "output": 0.50}, "daily_budget_usd": 1.0, "max_calls_per_run": 300,
       "banned_words": ["建議", "利多", "買進"]}


def test_normalize_both_feeds():
    a = normalize([TWSE_ROW], "twse")[0]
    assert (a["code"], a["date"], a["time"], a["clause"], a["fact_date"]) == ("2330", "2026-10-18", "07:00:03", "第14款", "2026-10-16")
    assert a["subject"] == "公告本公司董事會決議配發現金股利\n每股新台幣6元"  # key with trailing space, CRLF
    assert a["id"] == normalize([TWSE_ROW], "twse")[0]["id"]  # stable across calls
    b = normalize([TPEX_ROW], "tpex")[0]
    assert (b["code"], b["name"], b["date"], b["time"], b["fact_date"]) == ("6488", "環球晶", "2026-10-17", "14:30:00", None)


def test_numbers_in_handles_commas_fullwidth_and_leading_zeros():
    assert numbers_in("合計155,594,254,800元，每股６元，民國115年08月") == {155594254800.0, 6.0, 115.0, 8.0}


def test_check():
    original = "每股配發現金股利新台幣6元，合計155,594,254,800元，115/10/16 董事會決議"
    assert check({"what": "董事會決議配發現金股利", "numbers": "每股6元，合計155,594,254,800元", "comparison": ""}, original, CFG["banned_words"]) is None
    assert check({"what": "配息每股6.0元", "numbers": "115年10月16日", "comparison": ""}, original, CFG["banned_words"]) is None
    assert check({"what": "配息", "numbers": "合計約1,556億元", "comparison": ""}, original, CFG["banned_words"]) == "numbers not in original: 1556"
    assert check({"what": "配息屬利多", "numbers": "", "comparison": ""}, original, CFG["banned_words"]) == "banned words: 利多"
    assert check({"what": " ", "numbers": "", "comparison": ""}, original, CFG["banned_words"]) == "empty"


def test_lines_skip_empty_fields():
    assert lines({"what": "a", "numbers": "", "comparison": "c"}) == ["a", "c"]


class FakeClient:
    def __init__(self, payloads, stop_reason="end_turn"):
        self.payloads, self.stop_reason, self.calls = list(payloads), stop_reason, 0
        self.messages = self

    def create(self, **kw):
        self.calls += 1
        assert kw["output_config"]["format"]["type"] == "json_schema"
        text = self.payloads.pop(0)
        return SimpleNamespace(stop_reason=self.stop_reason, content=[SimpleNamespace(type="text", text=text)],
                               usage=SimpleNamespace(input_tokens=1000, output_tokens=200), _request_id="req_1")


def test_summarize_one_ok_and_cost():
    a = normalize([TWSE_ROW], "twse")[0]
    r = summarize_one(FakeClient([json.dumps({"what": "董事會決議配發現金股利", "numbers": "每股6元", "comparison": ""})]), a, CFG)
    assert r["status"] == "ok" and r["reject_reason"] is None
    assert r["cost"] == (1000 * 0.10 + 200 * 0.50) / 1e6
    assert (r["model"], r["prompt_version"], r["request_id"]) == ("claude-haiku-5-5", "announcement_v1", "req_1")


def test_summarize_one_rejects_wrong_number_and_refusal():
    a = normalize([TWSE_ROW], "twse")[0]
    r = summarize_one(FakeClient([json.dumps({"what": "配息", "numbers": "每股7元", "comparison": ""})]), a, CFG)
    assert r["status"] == "rejected" and r["reject_reason"] == "numbers not in original: 7"
    r = summarize_one(FakeClient(["{}"], stop_reason="refusal"), a, CFG)
    assert r["status"] == "rejected" and r["reject_reason"] == "stop_reason refusal"


def test_run_summarizes_once_and_respects_budget(tmp_path):
    anns = normalize([TWSE_ROW], "twse") + normalize([TPEX_ROW], "tpex")
    ok = json.dumps({"what": "公告", "numbers": "", "comparison": ""})
    client = FakeClient([ok, ok])
    assert run(anns, CFG, client, store=tmp_path)["ok"] == 2
    assert run(anns, CFG, client, store=tmp_path)["todo"] == 0 and client.calls == 2  # cached
    broke = FakeClient([ok])
    counts = run(normalize([{**TWSE_ROW, "發言時間": "90000"}], "twse"), {**CFG, "daily_budget_usd": 0.0}, broke, store=tmp_path)
    assert counts["skipped_budget"] == 1 and broke.calls == 0


def test_shared_banned_terms_and_reject_log(tmp_path):
    from summarize.announcements import banned_terms
    terms = banned_terms()
    assert {"加碼", "減碼", "目標價", "推薦", "建議"} <= set(terms)  # spec 1.1 words plus the AI-only list
    a = normalize([TWSE_ROW], "twse")[0]
    cfg = {**CFG, "banned_words": terms}
    counts = run([a], cfg, FakeClient([json.dumps({"what": "配息屬利多，可考慮加碼", "numbers": "", "comparison": ""})]), store=tmp_path)
    assert counts["rejected"] == 1
    logged = (tmp_path / "_rejected.jsonl").read_text(encoding="utf-8")
    assert "banned words" in logged and a["id"] in logged
