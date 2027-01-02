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


def test_refresh_goes_on_where_it_stopped():
    from datetime import date

    from fetch import due
    stocks = [{"code": c} for c in ("1", "2", "3")]
    refreshed = {"1": {"prices": "2027-01-02", "dividends": "2027-01-02"}, "2": {"prices": "2026-12-26", "dividends": "2027-01-02"}}
    out = due(stocks, {"prices", "dividends"}, refreshed, date(2027, 1, 3))
    assert [(s["code"], sorted(j)) for s, j in out] == [("3", ["dividends", "prices"]), ("2", ["prices"])]


def test_exchange_tables_catch_up_and_notice_new_stocks(tmp_path, monkeypatch):
    from datetime import date

    import chips
    from sources import exchange_web as web
    monkeypatch.setattr(chips, "STORE", tmp_path / "chips")
    monkeypatch.setattr(chips, "HOLDERS", tmp_path / "holders")
    monkeypatch.setattr(chips, "DAYS_DONE", tmp_path / "days.json")
    monkeypatch.setattr(web, "PAUSE_S", 0)
    universe = [{"code": "1"}]
    monkeypatch.setattr(chips, "load_universe", lambda: universe)
    asked = []

    def table(kind):
        def fetch(day):
            asked.append((kind, day.isoformat()))
            if kind == "margin" and day.day == 30:
                return {}
            return {c: [{"date": day.isoformat(), "name": "x", "stock_id": c}] for c in ("1", "2")}
        return fetch

    for name, kind in (("fetch_stock_institutional", "inst"), ("fetch_stock_margin", "margin"), ("fetch_foreign_holdings", "foreign")):
        monkeypatch.setattr(web, name, table(kind))
    days = ["2026-12-29", "2026-12-30"]
    chips.update_from_exchange(date(2027, 1, 2), days)
    assert len(asked) == 6 and len(chips.load_chips("1")["margin"]) == 1 and len(chips.load_holders("1")) == 2
    # only the table that was not out yet is asked for again
    asked.clear()
    chips.update_from_exchange(date(2027, 1, 2), days)
    assert asked == [("margin", "2026-12-30")]
    universe.append({"code": "2"})
    chips.update_from_exchange(date(2027, 1, 2), days)
    assert len(chips.load_chips("2")["institutional"]) == 2


def test_margin_and_foreign_tables():
    from datetime import date

    from sources.exchange_web import TPEX_MARGIN_COLUMNS, TPEX_MARGIN_HEAD, foreign_rows, margin_rows
    row = ["6488", "環球晶", "1", "2", "3", "4", "1,234", "0", "5", "9,999", "6", "7", "8", "9", "56"]
    payload = {"stat": "ok", "tables": [{"fields": ["項目"], "data": [["x"]]}, {"fields": TPEX_MARGIN_HEAD, "data": [row]}]}
    assert margin_rows(payload, date(2026, 12, 31), TPEX_MARGIN_HEAD, TPEX_MARGIN_COLUMNS) == [
        {"date": "2026-12-31", "stock_id": "6488", "MarginPurchaseTodayBalance": 1234, "MarginPurchaseLimit": 9999, "ShortSaleTodayBalance": 56}]
    assert foreign_rows({"fields": ["代號"], "data": [["1"]]}, date(2026, 12, 31), ("代號", "a", "b")) == []


def test_no_stock_is_listed_twice():
    import yaml

    from backfill import load_pending
    from fetch import ETF_UNIVERSE, load_universe
    etfs = yaml.safe_load(ETF_UNIVERSE.read_text(encoding="utf-8"))["etfs"]
    codes = [s["code"] for s in load_universe() + load_pending() + etfs]
    names = [s["name"].rstrip("*") for s in load_universe() + load_pending()]
    assert len(codes) == len(set(codes)) and len(names) == len(set(names))


def test_check_points_out_what_differs():
    from tools.check_pending import check, differs
    assert not differs(10.0, 10.5) and differs(10.0, 12.0) and not differs(None, 3.0) and not differs(0.01, 0.04)
    doc = {"as_of": "2026-12-31", "eps_ttm": 5.0, "supported": True, "share_events": [], "chips": {"date": "x"},
           "valuation": {"available": True, "metric": "pe", "current": 20.0}, "health": [{"mood": "green"}] * 4}
    stock = {"is_financial": False}
    assert check(stock, doc, {"per": 20.5}, 5.0, "2026-12-31") == []
    assert len(check(stock, {**doc, "chips": None}, {"per": 30.0}, 9.0, "2026-12-30")) == 4
