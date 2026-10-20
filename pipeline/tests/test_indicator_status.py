from compute.indicator_status import alert_status, load_rules, status

RULES = load_rules()


def test_percentile_levels_use_the_20_80_cut_offs():
    assert status("market_pe", 0.19, RULES)["level"] == "low"
    assert status("market_pe", 0.20, RULES)["level"] == "mid"
    assert status("market_pe", 0.80, RULES)["level"] == "mid"
    s = status("market_pe", 0.912, RULES)
    assert (s["level"], s["badge"]) == ("high", "歷史偏高")
    assert s["now"] == "目前高於近 5 年 91.2% 的交易日，屬於「歷史偏高」。"
    assert "低於 20% 為歷史偏低" in s["rule"] and s["calc"] and s["what"]


def test_missing_value_and_bands():
    assert status("market_pb", None, RULES)["level"] == "none"
    assert status("cycle_signal", 41, RULES)["level"] == "high"
    assert status("cycle_signal", 27, RULES)["badge"] == "景氣穩定"
    assert status("cycle_signal", 16, RULES)["level"] == "low"


def test_alert_levels_in_percentage_points():
    assert alert_status(0.85, 0.9, RULES)["level"] == "low"   # not past the threshold
    assert alert_status(0.95, 0.9, RULES)["level"] == "mid"   # past it by 5 points
    assert alert_status(1.0, 0.9, RULES)["level"] == "mid"    # exactly 10 points
    assert alert_status(1.0, 0.85, RULES)["level"] == "high"  # 15 points
    assert alert_status(0.03, 0.05, RULES, above=False)["level"] == "mid"  # "below" alerts


def test_every_indicator_has_the_info_fields():
    for key, r in RULES["indicators"].items():
        assert {"name", "kind", "period", "calc", "direction"} <= set(r), key
