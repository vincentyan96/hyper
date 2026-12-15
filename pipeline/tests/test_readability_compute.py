import pandas as pd

from compute.industry_map import industry_map, sector_name
from compute.volume_profile import volume_profile


def test_volume_profile_bins_by_close():
    idx = pd.bdate_range("2026-01-01", periods=10)
    close = pd.Series([10, 10, 11, 12, 13, 14, 15, 16, 19, 20], index=idx, dtype=float)
    volume = pd.Series([1000] * 10, index=idx, dtype=float)
    p = volume_profile(close, volume, days=10, bins=2)
    assert p["days"] == 10 and p["start"] == "2026-01-01"
    assert [b["lots"] for b in p["bins"]] == [6, 4]  # 10-15 and 15-20 (top edge in the last bin)
    assert p["bins"][0]["low"] == 10 and p["bins"][-1]["high"] == 20
    assert p["last_close"] == 20


def test_volume_profile_uses_the_last_days_only():
    idx = pd.bdate_range("2026-01-01", periods=6)
    close = pd.Series([100, 1, 2, 3, 4, 5], index=idx, dtype=float)
    p = volume_profile(close, pd.Series(1000.0, index=idx), days=5, bins=4)
    assert p["bins"][0]["low"] == 1 and p["bins"][-1]["high"] == 5


def test_volume_profile_needs_enough_days_and_a_range():
    idx = pd.bdate_range("2026-01-01", periods=4)
    assert volume_profile(pd.Series(10.0, index=idx), pd.Series(1.0, index=idx), days=4, bins=2) is None
    assert volume_profile(pd.Series([1.0, 2.0], index=idx[:2]), pd.Series(1.0, index=idx[:2]), days=10, bins=2) is None


def test_sector_name():
    assert sector_name("半導體業") == "半導體"
    assert sector_name("其他") == "其他"


def test_industry_map():
    overview = [
        {"industry": "半導體業", "count": 3, "median": 0.8, "zone": "high"},
        {"industry": "化學工業", "count": 1, "median": 0.5, "zone": "mid"},
    ]
    docs = [
        {"industry": "半導體業", "health": [{"dimension": "growth", "values": {"revenue_yoy": v}}]}
        for v in (0.1, 0.3, None)
    ]
    m = industry_map(overview, docs, [{"name": "半導體", "return": 0.012}], min_count=3, as_of="2026-10-19")
    assert m["industries"] == [{
        "industry": "半導體業", "count": 3, "valuation_median": 0.8, "valuation_zone": "high",
        "revenue_yoy_median": 0.2, "revenue_count": 2, "change": 0.012,
    }]
    assert industry_map(overview, [], None, 3, "x")["industries"][0]["change"] is None


def test_industry_map_falls_back_to_member_median_on_latest_date():
    overview = [{"industry": "半導體業", "count": 3, "median": 0.8, "zone": "high"}]
    def doc(chg, date):
        return {"industry": "半導體業", "price": {"change_pct": chg, "date": date}}
    docs = [doc(0.01, "2026-12-15"), doc(0.03, "2026-12-15"), doc(-0.5, "2026-12-12"), {"industry": "半導體業"}]
    m = industry_map(overview, docs, None, min_count=3, as_of="x")
    assert m["industries"][0]["change"] == 0.02
    # the published sector index return wins over the fallback
    m = industry_map(overview, docs, [{"name": "半導體", "return": 0.012}], 3, "x")
    assert m["industries"][0]["change"] == 0.012


def test_theme_tiles_use_covered_members_only():
    from compute.industry_map import theme_tiles
    themes = [{"key": "ccl", "name": "CCL 銅箔基板", "members": [
        {"code": "2383", "name": "台光電"}, {"code": "6213", "name": "聯茂"}, {"code": "6274", "name": "台燿"}]}]
    def doc(code, pct, yoy, chg):
        return {"code": code, "valuation": {"percentile": pct}, "price": {"change_pct": chg},
                "health": [{"dimension": "growth", "values": {"revenue_yoy": yoy}}]}
    docs = [doc("2383", 0.9, 0.5, -0.03), doc("6213", 0.7, 0.3, -0.01), doc("2330", 0.1, 0.1, 0.0)]
    [t] = theme_tiles(themes, docs, {"low_below": 0.2, "high_above": 0.8})
    assert t["industry"] == "CCL 銅箔基板" and t["count"] == 2
    assert round(t["valuation_median"], 2) == 0.8 and t["valuation_zone"] == "mid"
    assert round(t["revenue_yoy_median"], 2) == 0.4 and round(t["change"], 3) == -0.02
    assert [m["covered"] for m in t["members"]] == [True, True, False]


def test_theme_tile_without_covered_members_has_no_values():
    from compute.industry_map import theme_tiles
    [t] = theme_tiles([{"key": "x", "name": "X", "members": [{"code": "9999", "name": "某公司"}]}], [], {"low_below": 0.2, "high_above": 0.8})
    assert t["count"] == 0 and t["valuation_median"] is None and t["change"] is None
