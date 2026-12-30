from summarize.product_mix import check, clean, excerpt

SOURCE = "2.營業比重方面\n114 年集團各大產品類別營收比例：雲端與網路產品 40%、消費智能產品 38%、電腦終端產品 15%、元件及其他產品 7%。"


def test_excerpt_needs_the_word():
    assert excerpt("沒有提到") is None
    assert "40%" in excerpt("前言" * 400 + SOURCE)


def test_check_accepts_shares_copied_from_the_source():
    mix = clean({"year": "114年", "items": [{"name": "雲端與網路產品", "share": 40}, {"name": "消費智能產品", "share": 38},
                                           {"name": "電腦終端產品", "share": 15}, {"name": "元件及其他產品", "share": 7}]})
    assert check(mix, SOURCE, []) is None


def test_check_rejects_invented_or_partial_shares():
    invented = clean({"year": "", "items": [{"name": "雲端", "share": 41}, {"name": "其他", "share": 59}]})
    assert check(invented, SOURCE, []).startswith("numbers not in source")
    partial = clean({"year": "", "items": [{"name": "雲端", "share": 40}, {"name": "消費", "share": 38}]})
    assert check(partial, SOURCE, []).startswith("shares add up to")
    one = clean({"year": "", "items": [{"name": "晶片", "share": 98.22}]})
    assert check(one, SOURCE, []) == "fewer than two items"


def test_excerpt_prefers_the_revenue_mix_and_zero_shares_are_dropped():
    from summarize.product_mix import clean, excerpt
    assert "營業比重" in excerpt("員工比重" + "字" * 5000 + "營業比重：甲 60%")
    assert [i["name"] for i in clean({"year": "", "items": [{"name": "甲", "share": 98}, {"name": "乙", "share": 0}]})["items"]] == ["甲"]
