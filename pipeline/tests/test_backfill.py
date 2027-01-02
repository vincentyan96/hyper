import json

from backfill import DATASETS, backfill_stock, last_days
from sources.finmind import FinMindClient
from tools.expand_universe import choose


def test_choose_takes_the_largest_not_yet_covered():
    c = {k: {"code": k, "value": v, "industry": i} for k, v, i in
         [("1", 50, "a"), ("2", 90, "a"), ("3", 70, "a"), ("4", 0, "a"), ("5", 80, "")]}
    assert [x["code"] for x in choose(c, {"2"}, 3)] == ["3", "1"]
    assert choose(c, {"2"}, 1) == []


def test_backfill_skips_what_is_there(tmp_path, monkeypatch):
    client = FinMindClient(token="x", cache_dir=tmp_path / "finmind")
    asked = []

    def request(params):
        asked.append(params["dataset"])
        return [{"date": f"2026-12-{d:02d}", "name": "Foreign_Investor"} for d in range(1, 31)]

    monkeypatch.setattr(client, "_request", request)
    backfill_stock(client, "1234", tmp_path, 20)
    assert len(asked) == len(DATASETS) + 1
    store = json.loads((tmp_path / "chips" / "1234.json").read_text())
    assert len(store["institutional"]) == len(store["margin"]) == 20
    backfill_stock(client, "1234", tmp_path, 20)
    assert len(asked) == len(DATASETS) + 1


def test_cache_keys_are_the_ones_build_reads(tmp_path):
    from fetch import PRICES_START, STATEMENTS_START
    client = FinMindClient(token="x", cache_dir=tmp_path)
    asked = []
    client._request = lambda params: asked.append(params) or []
    client.income_statements("1", STATEMENTS_START)
    client.prices("1", PRICES_START)
    for p in asked:
        assert DATASETS[p["dataset"]] == p["start_date"]
    assert last_days([], 5) == []
