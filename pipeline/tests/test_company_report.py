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
