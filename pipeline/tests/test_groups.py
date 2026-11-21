import pytest

from compute.groups import KY_KEY, TRANSFORM_KEY, average_pe, group_tiles, memberships, official_key, stock_groups
from transform.quarterly import ttm_from_ytd

COMPANIES = [
    {"code": "2330", "name": "台積電", "industry_code": "24"},
    {"code": "1303", "name": "南亞", "industry_code": "03"},
    {"code": "3661", "name": "世芯-KY", "industry_code": "24"},
    {"code": "1101", "name": "台泥", "industry_code": "01"},
]
THEMES = [
    {"key": "foundry", "name": "晶圓代工", "members": [{"code": "2330", "name": "台積電"}]},
    {"key": "asic", "name": "ASIC", "members": [{"code": "3661", "name": "世芯-KY"}, {"code": "2330", "name": "台積電"}]},
    {"key": "ccl", "name": "CCL", "members": [
        {"code": "1303", "name": "南亞", "transform": True, "basis": "玻纖布、銅箔基板", "source": "https://example.com/a"},
        {"code": "9999", "name": "已下市"},
    ]},
]


def rows_of(code, rows):
    return {r["group"]: r["is_primary"] for r in rows if r["code"] == code}


def test_core_ai_stock_has_theme_primary_and_industry_secondary():
    rows = memberships(COMPANIES, THEMES)
    assert rows_of("2330", rows) == {"foundry": True, "asic": False, official_key("24"): False}


def test_transform_stock_keeps_official_industry_primary():
    rows = memberships(COMPANIES, THEMES)
    assert rows_of("1303", rows) == {official_key("03"): True, "ccl": False, TRANSFORM_KEY: False}
    ccl = next(r for r in rows if r["code"] == "1303" and r["group"] == "ccl")
    assert ccl["source"] == "https://example.com/a" and ccl["basis"] == "玻纖布、銅箔基板"


def test_plain_stock_only_official_industry_and_ky_tag():
    rows = memberships(COMPANIES, THEMES)
    assert rows_of("1101", rows) == {official_key("01"): True}
    assert rows_of("3661", rows)[KY_KEY] is False


def test_every_stock_has_exactly_one_primary_and_unlisted_members_dropped():
    rows = memberships(COMPANIES, THEMES)
    for c in COMPANIES:
        assert sum(r["is_primary"] for r in rows if r["code"] == c["code"]) == 1
    assert not any(r["code"] == "9999" for r in rows)


def test_average_pe_leaves_out_losses_and_missing():
    assert average_pe([10, 20, None, -5, 0]) == (15, 2)
    assert average_pe([None]) == (None, 0)


def test_group_tiles_sorted_high_to_low_with_counts():
    groups = [{"key": "a"}, {"key": "b"}, {"key": "c"}, {"key": "empty"}]
    rows = [{"code": "1", "group": "a"}, {"code": "2", "group": "a"}, {"code": "3", "group": "b"}, {"code": "4", "group": "c"}]
    metrics = {"1": {"pe": 10}, "2": {"pe": None}, "3": {"pe": 30}, "4": {"pe": -3}}
    tiles = group_tiles(groups, rows, metrics)
    assert [t["key"] for t in tiles] == ["b", "a", "c"]
    assert (tiles[1]["avg_pe"], tiles[1]["pe_count"], tiles[1]["count"]) == (10, 1, 2)
    assert tiles[2]["avg_pe"] is None


def test_stock_groups_primary_first():
    rows = memberships(COMPANIES, THEMES)
    assert stock_groups("1303", rows)[0] == official_key("03")


def test_ttm_from_ytd():
    assert ttm_from_ytd(6, 10, 4, 2) == 12
    assert ttm_from_ytd(10, None, None, 4) == 10
    assert ttm_from_ytd(6, None, 4, 2) is None
    assert ttm_from_ytd(None, 10, 4, 2) is None


def test_ttm_metrics_margin_and_financials():
    from compute.groups import ttm_metrics
    cur = {"revenue": 60, "gross_profit": 30, "eps": 3}
    fy = {"revenue": 100, "gross_profit": 40, "eps": 5}
    same = {"revenue": 40, "gross_profit": 10, "eps": 2}
    out = ttm_metrics(cur, fy, same, 2)
    assert out["eps"] == 6 and out["gross_margin"] == pytest.approx(60 / 120)
    bank = ttm_metrics({"revenue": 50, "gross_profit": None, "eps": 1}, {"revenue": 90, "eps": 2}, {"revenue": 40, "eps": 1}, 2)
    assert bank == {"eps": 2, "gross_margin": None}
    assert ttm_metrics(cur, None, None, 2) == {"eps": None, "gross_margin": None}


def test_industry_metrics_single_quarter_growth_and_ratios():
    from compute.groups import industry_metrics
    row = lambda rev, op, net, eps: {"revenue": rev, "operating_income": op, "net_income": net, "eps": eps}  # noqa: E731
    ytd = {
        (2026, 1): row(100, 10, 8, 1.0), (2026, 2): row(220, 24, 20, 2.5),
        (2025, 1): row(80, 8, 6, 0.8), (2025, 2): row(180, 18, 15, 1.8), (2025, 4): row(400, 40, 30, 4.0),
    }
    m = industry_metrics(ytd, (2026, 2), equity=200, close=60, fcf=12)
    # TTM = 2026 H1 + 2025 full year - 2025 H1
    assert m["operating_margin"] == pytest.approx((24 + 40 - 18) / (220 + 400 - 180))
    assert m["roe"] == pytest.approx((20 + 30 - 15) / 200)
    # single Q2: revenue 120 vs Q2 2025 100 and Q1 2026 100
    assert m["revenue_yoy"] == pytest.approx(0.2) and m["revenue_qoq"] == pytest.approx(0.2)
    assert m["profit_yoy"] == pytest.approx(12 / 9 - 1) and m["profit_qoq"] == pytest.approx(12 / 8 - 1)
    assert m["forward_pe"] == pytest.approx(60 / (1.5 * 4)) and m["fcf"] == 12


def test_industry_metrics_losses_and_missing():
    from compute.groups import industry_metrics
    ytd = {(2026, 1): {"revenue": 50, "operating_income": -5, "net_income": -4, "eps": -0.2},
           (2025, 1): {"revenue": 40, "operating_income": 2, "net_income": -1, "eps": 0.1}}
    m = industry_metrics(ytd, (2026, 1), equity=None, close=30)
    assert m["forward_pe"] is None and m["roe"] is None
    assert m["profit_yoy"] is None  # a change from a loss is not shown
    assert m["revenue_yoy"] == pytest.approx(0.25)
    assert m["revenue_qoq"] is None and m["operating_margin"] is None  # 2025Q4 missing


def test_industry_metrics_peg_and_fcf_margin():
    from compute.groups import industry_metrics
    row = lambda rev, eps: {"revenue": rev, "operating_income": None, "net_income": None, "eps": eps}  # noqa: E731
    ytd = {
        (2026, 1): row(100, 1.0), (2025, 4): row(400, 4.0), (2025, 1): row(90, 0.8),
        (2024, 4): row(300, 3.0), (2024, 1): row(70, 0.6),
    }
    m = industry_metrics(ytd, (2026, 1), equity=None, close=84, fcf=41, fcf_period=(2026, 1))
    # TTM EPS 1 + 4 - 0.8 = 4.2 against 0.8 + 3 - 0.6 = 3.2: growth 31.25%, P/E 20
    assert m["eps_ttm_yoy"] == pytest.approx(4.2 / 3.2 - 1)
    assert m["peg"] == pytest.approx(20 / 31.25)
    assert m["fcf_margin"] == pytest.approx(41 / 410)
    # FCF of an earlier quarter is set against that quarter's trailing revenue
    earlier = industry_metrics(ytd, (2026, 1), equity=None, close=84, fcf=40, fcf_period=(2025, 4))
    assert earlier["fcf_margin"] == pytest.approx(40 / 400)


def test_industry_metrics_peg_needs_growth():
    from compute.groups import industry_metrics
    row = lambda eps: {"revenue": 10, "operating_income": None, "net_income": None, "eps": eps}  # noqa: E731
    ytd = {(2026, 1): row(0.5), (2025, 4): row(2.0), (2025, 1): row(1.0), (2024, 4): row(3.0), (2024, 1): row(0.5)}
    m = industry_metrics(ytd, (2026, 1), equity=None, close=30)
    assert m["eps_ttm_yoy"] == pytest.approx(1.5 / 3.5 - 1) and m["peg"] is None
    assert m["fcf_margin"] is None
