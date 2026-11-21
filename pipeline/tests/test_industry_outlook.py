from summarize.industry_outlook import NOT_STATED, check, excerpt

SOURCE = "壹、產業概況\n本公司為晶圓代工廠，位於產業中游。\n全球市場占有率約 60%，主要客戶為 IC 設計公司。\n先進封裝需求已進入成長期，供不應求。"
BANNED = ["建議", "利多"]


def item(topic, text, quote):
    return {"topic": topic, "text": text, "quote": quote}


def test_keeps_quoted_statements_and_drops_the_rest():
    raw = {"items": [
        item("supply_chain", "公司表示位於產業中游", "本公司為晶圓代工廠，位於產業中游。"),
        item("market_share", "年報指出市占率約 60%", "全球市場占有率約 60%"),
        item("market_share", "年報指出市占率約 70%", "全球市場占有率約 60%"),  # number not in source
        item("customers", "主要客戶為 IC 設計公司", "主要客戶是系統廠"),  # quote not in source
        item("demand", "需求成長屬利多", "先進封裝需求已進入成長期"),  # banned word
    ], "stage": {"value": "成長期", "quote": "先進封裝需求已進入成長期，供不應求。"}}
    r = check(raw, SOURCE, BANNED)
    assert [i["topic"] for i in r["items"]] == ["supply_chain", "market_share"]
    assert [d["reason"].split(":")[0] for d in r["dropped"]] == ["numbers not in source", "quote not in source", "banned words"]
    assert r["stage"]["value"] == "成長期"


def test_quote_matching_ignores_spacing_and_width():
    raw = {"items": [item("market_share", "市占率約 60%", "全球市場占有率約６０％")], "stage": {"value": NOT_STATED, "quote": ""}}
    assert len(check(raw, SOURCE, BANNED)["items"]) == 1


def test_stage_needs_the_report_to_name_it():
    # the quote is in the report but names a different stage than the value
    raw = {"items": [], "stage": {"value": "成熟期", "quote": "先進封裝需求已進入成長期"}}
    assert check(raw, SOURCE, BANNED)["stage"] == {"value": NOT_STATED, "quote": ""}


def test_at_most_two_per_topic():
    q = "本公司為晶圓代工廠，位於產業中游。"
    raw = {"items": [item("supply_chain", f"中游 {i}", q) for i in range(3)], "stage": {"value": NOT_STATED, "quote": ""}}
    r = check({**raw, "items": [item("supply_chain", "位於中游", q)] * 3}, SOURCE, BANNED)
    assert len(r["items"]) == 2 and r["dropped"][0]["reason"] == "too many for topic"


def test_excerpt_starts_at_industry_overview():
    text = "封面" * 300 + "產業概況" + "內容" * 600
    assert excerpt(text).startswith("產業概況")
    assert excerpt("太短") is None
