import pytest

from compute.industry import MIN_PEERS, compare, peer_values


def doc(code, industry, debt, supported=True, current=None):
    return {"code": code, "industry": industry, "supported": supported,
            "health": [{"dimension": "safety", "values": {"debt_ratio": debt, "current_ratio": current}}]}


def test_peer_values_skip_unsupported_and_missing():
    docs = [doc("A", "半導體業", 0.3), doc("B", "半導體業", None), doc("F", "金融保險業", 0.9, supported=False)]
    out = peer_values(docs)
    assert out == {"半導體業": {"debt_ratio": {"A": 0.3}}}


def test_compare_median_and_share_above():
    values = {"A": 0.1, "B": 0.2, "C": 0.3, "D": 0.4, "E": 0.5}
    out = compare("D", values)
    assert out["count"] == 5
    assert out["median"] == pytest.approx(0.3)
    assert out["above_share"] == pytest.approx(3 / 4)  # higher than A, B, C among the 4 others


def test_compare_ties_are_not_counted_as_above():
    out = compare("A", {"A": 0.5, "B": 0.5, "C": 0.5, "D": 0.1, "E": 0.9})
    assert out["above_share"] == pytest.approx(1 / 4)
    assert out["equal_share"] == pytest.approx(2 / 4)


def test_compare_needs_enough_peers_and_own_value():
    values = {c: 0.1 * i for i, c in enumerate("ABCD")}
    assert len(values) == MIN_PEERS - 1
    assert compare("A", values) is None
    assert compare("Z", {**values, "E": 0.5}) is None


def test_better_share_follows_the_light_direction():
    from compute.industry import compare
    values = {"A": 0.3, "B": 0.5, "C": 0.6, "D": 0.7, "E": 0.8}
    assert compare("A", values, "debt_ratio")["better_share"] == 1.0  # lowest debt beats all four
    assert compare("A", values, "revenue_yoy")["better_share"] == 0.0  # lowest growth beats none


def test_peer_groups_first_theme_wins():
    from compute.industry import peer_groups
    themes = [
        {"key": "a", "name": "A", "members": [{"code": "1"}, {"code": "2"}]},
        {"key": "b", "name": "B", "members": [{"code": "2"}, {"code": "3"}]},
    ]
    g = peer_groups(themes)
    assert g["1"]["name"] == "A" and g["2"]["name"] == "A" and g["3"]["name"] == "B"
    assert g["2"]["codes"] == ["1", "2"]


def test_peer_values_and_key_use_the_group_when_large_enough():
    from compute.industry import MIN_PEERS, peer_key, peer_values
    docs = [{"code": str(i), "industry": "電子零組件業", "supported": True,
             "health": [{"values": {"revenue_yoy": i / 10}}]} for i in range(MIN_PEERS)]
    groups = {d["code"]: {"name": "ABF 載板"} for d in docs[:MIN_PEERS - 1]}
    v = peer_values(docs, groups)
    assert len(v["電子零組件業"]["revenue_yoy"]) == MIN_PEERS
    assert len(v["ABF 載板"]["revenue_yoy"]) == MIN_PEERS - 1
    sizes = {k: len(m["revenue_yoy"]) for k, m in v.items()}
    # the group has one stock too few: compare within the official industry
    assert peer_key(docs[0], groups, sizes) == "電子零組件業"
    sizes["ABF 載板"] = MIN_PEERS
    assert peer_key(docs[0], groups, sizes) == "ABF 載板"
    assert peer_key(docs[-1], groups, sizes) == "電子零組件業"
