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
