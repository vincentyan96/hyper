import pandas as pd
import pytest

from compute.business_cycle import cycle_summary
from compute.market_flows import foreign_summary, margin_summary
from compute.market_valuation import full_market_day, universe_valuation
from sources.ndc import parse_csv

TH = {"years": 5, "low_below": 0.25, "high_above": 0.75, "min_history_days": 3}


def daily(values, start="2021-01-04"):
    return pd.Series(values, index=pd.bdate_range(start, periods=len(values)), dtype=float)


def test_universe_valuation_hand_computed():
    # A: 10 shares, price 100, EPS 5 -> value 1,000, earnings 50, P/B 2 -> book 500
    # B: 30 shares, price 10, EPS -1 (loss) -> left out of P/E; P/B 1 -> book 300
    # P/E = 1,000 / 50 = 20; P/B = (1,000 + 300) / (500 + 300) = 1.625
    n = 5
    a = {"code": "A", "shares": 10, "prices": daily([100] * n), "eps_ttm": daily([5] * n), "pbr": daily([2] * n)}
    b = {"code": "B", "shares": 30, "prices": daily([10] * n), "eps_ttm": daily([-1] * n), "pbr": daily([1] * n)}
    r = universe_valuation([a, b], TH)
    assert r["pe"]["current"] == pytest.approx(20)
    assert r["pb"]["current"] == pytest.approx(1.625)
    assert r["count"] == 2 and r["profitable"] == 1 and r["value_share"] == pytest.approx(1)


def test_universe_valuation_percentile_and_late_listing():
    # A's price doubles on the last day: P/E 10 ... 10, 20 -> current is the highest
    # A: 15 trading days from 2021-01-04; L lists on 2021-01-18, past the 7-day grace, and ends with A
    a = {"code": "A", "shares": 1, "prices": daily([10] * 14 + [20]), "eps_ttm": daily([1] * 15), "pbr": daily([1] * 15)}
    late = {"code": "L", "shares": 1, "prices": daily([50] * 5, start="2021-01-18"), "eps_ttm": daily([1] * 5, start="2021-01-18"), "pbr": daily([1] * 5, start="2021-01-18")}
    flat = [{"code": f"F{i}", "shares": 1, "prices": daily([10] * 15), "eps_ttm": daily([1] * 15), "pbr": daily([1] * 15)} for i in range(4)]
    r = universe_valuation([a, late, *flat], {**TH, "years": 1})
    # P/E 50 / 5 = 10 every day, then (20 + 40) / 5 = 12 on the last day: the highest
    assert r["pe"]["current"] == pytest.approx(12) and r["pe"]["percentile"] == 1.0 and r["pe"]["zone"] == "high"
    # L listed after the window start: it is not in the composition, but counts in value_share
    assert r["count"] == 5 and r["universe_count"] == 6
    assert r["value_share"] == pytest.approx(60 / 110)


def test_full_market_day():
    quotes = {
        "A": {"date": "2026-10-16", "close": 100.0, "per": 20.0, "pbr": 2.0},
        "B": {"date": "2026-10-16", "close": 10.0, "per": None, "pbr": 1.0},
        "X": {"date": "2026-10-16", "close": 5.0, "per": 10.0, "pbr": 1.0},  # not in shares (e.g. DR)
    }
    r = full_market_day(quotes, {"A": 10, "B": 30})
    assert r == {"date": "2026-10-16", "pe": pytest.approx(20), "pb": pytest.approx(1.625), "count": 2, "count_pe": 1, "count_pb": 2}
    assert full_market_day({**quotes, "B": {**quotes["B"], "date": "2026-10-15"}}, {"A": 10, "B": 30}) is None


def margin_rows(balances):
    days = pd.bdate_range("2026-01-01", periods=len(balances))
    return [{"date": d.strftime("%Y-%m-%d"), "name": "MarginPurchaseMoney", "TodayBalance": b} for d, b in zip(days, balances)] + [
        {"date": days[0].strftime("%Y-%m-%d"), "name": "MarginPurchase", "TodayBalance": 1}
    ]


def test_margin_summary():
    r = margin_summary(margin_rows([100e8, 110e8, 120e8, 90e8, 150e8]), years=5, recent_days=2)
    assert r["balance"] == 150e8 and r["change_1d"] == 60e8
    assert r["change_recent"] == 30e8 and r["change_recent_pct"] == pytest.approx(0.25)  # vs 120e8 two days earlier
    assert r["percentile"] == 1.0 and r["low"] == 90e8 and r["high"] == 150e8
    assert r["series"][-1]["value"] == 150.0  # 億元
    assert margin_summary(margin_rows([1e8, 2e8]), years=5, recent_days=2) is None


def test_foreign_summary_adds_foreign_dealer():
    rows = []
    for d, (fi, fd) in zip(["2026-10-14", "2026-10-15", "2026-10-16"], [(10, 0), (-30, 5), (50, -5)]):
        rows += [{"date": d, "name": "Foreign_Investor", "buy": 100 + fi, "sell": 100},
                 {"date": d, "name": "Foreign_Dealer_Self", "buy": 10 + fd, "sell": 10},
                 {"date": d, "name": "Investment_Trust", "buy": 999, "sell": 0}]
    r = foreign_summary(rows, days=60, sums=(2, 5))
    assert r["net"] == 45 and r["ytd"] == 30
    assert r["sums"] == [{"days": 2, "net": 20}]  # 5-day sum needs 5 days
    assert r["buy_days"] == 2 and r["sell_days"] == 1


def test_foreign_summary_periods_rank_same_length_totals():
    rows = [{"date": d, "name": "Foreign_Investor", "buy": 100 + v, "sell": 100}
            for d, v in zip(["2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16"], [10, -30, 50, 20])]
    r = foreign_summary(rows, days=60, sums=(), periods=(1, 2, 9))
    one, two = r["periods"]  # 9 days is longer than the history and left out
    assert (one["days"], one["net"], one["buy_days"], one["sell_days"]) == (1, 20, 1, 0)
    assert (one["low"], one["high"], one["percentile"]) == (-30, 50, 0.5)  # 20 is above -30 and 10
    # two-day totals: -20, 20, 70; the latest is the highest
    assert (two["net"], two["low"], two["high"], two["percentile"]) == (70, -20, 70, 2 / 3)
    assert (two["buy_days"], two["sell_days"]) == (2, 0)


CSV = '﻿"Date","領先指標綜合指數","領先指標不含趨勢指數","同時指標綜合指數","同時指標不含趨勢指數","落後指標綜合指數","落後指標不含趨勢指數","景氣對策信號綜合分數","景氣對策信號"\n' \
      '198312,1,99,1,98,1,97,-,-\n202605,1,100,1,100,1,100,30,綠\n202606,1,101,1,102,1,100,38,紅\n202607,1,103,1,101,1,100,41,紅\n202608,1,103.5,1,100,1,100,41,黃藍 \n'


def test_parse_csv_and_cycle_summary():
    rows = parse_csv(CSV)
    assert rows[0] == {"month": "1983-12", "score": None, "signal": None, "leading": 99.0, "coincident": 98.0, "lagging": 97.0}
    assert rows[-1]["signal"] == "黃藍"  # trailing space in the source
    r = cycle_summary(rows[:-1], months=2)
    assert (r["month"], r["score"], r["signal"], r["streak"]) == ("2026-07", 41, "紅", 2)
    assert r["prev"] == {"month": "2026-06", "score": 38, "signal": "紅"}
    assert r["leading_mom"] == pytest.approx(103 / 101 - 1)
    assert r["first_month"] == "2026-05" and [h["month"] for h in r["history"]] == ["2026-06", "2026-07"]


def test_trust_summary_uses_only_investment_trust():
    from compute.market_flows import TRUST
    rows = [{"date": "2026-10-16", "name": "Investment_Trust", "buy": 300, "sell": 100},
            {"date": "2026-10-16", "name": "Foreign_Investor", "buy": 0, "sell": 999}]
    assert foreign_summary(rows, days=60, sums=(), names=TRUST)["net"] == 200


def test_futures_summary_net_open_interest():
    from compute.market_flows import futures_summary
    rows = []
    for d, (fl, fs) in zip(["2026-10-14", "2026-10-15", "2026-10-16"], [(100, 300), (120, 300), (150, 250)]):
        rows += [{"date": d, "institutional_investors": "外資及陸資", "long_open_interest_balance_volume": fl, "short_open_interest_balance_volume": fs},
                 {"date": d, "institutional_investors": "投信", "long_open_interest_balance_volume": 50, "short_open_interest_balance_volume": 10}]
    r = futures_summary(rows, days=60, recent_days=2)
    f = next(i for i in r["investors"] if i["key"] == "foreign")
    assert (f["net"], f["change_1d"], f["change_recent"]) == (-100, 80, 100)
    assert next(i for i in r["investors"] if i["key"] == "trust")["net"] == 40
    assert [p["value"] for p in r["series"]] == [-200, -180, -100]
    r = futures_summary(rows, days=60, recent_days=2, periods=(1, 2, 3))
    assert r["periods"] == [{"days": 1, "change": 80}, {"days": 2, "change": 100}]  # 3 days needs a 4th day
    assert (r["low"], r["high"], r["since"]) == (-200, -100, "2026-10-14")
    assert len(r["history"]) == 3


def test_period_positions_rank_against_history():
    from compute.market_facts import period_positions
    # 1% up every day for 30 days, then a 10% jump: the last 1-day change is the largest
    close = daily([100 * 1.01 ** i for i in range(30)] + [100 * 1.01 ** 29 * 1.1])
    r = {p["days"]: p for p in period_positions(close, [1, 5], years=10)}
    assert round(r[1]["change"], 6) == 0.1 and r[1]["higher"] == 0 and r[1]["percentile"] == 1.0
    assert r[1]["count"] == 30


def test_week_change_streak_and_sentences():
    import datetime as dt
    from compute.market_facts import fact_sentences, streak, week_calendar, week_change
    s = pd.Series([100.0, 110.0, 121.0], index=pd.to_datetime(["2026-10-09", "2026-10-12", "2026-10-16"]))
    w = week_change(s)
    assert (w["from"], w["to"], w["start"], w["end"]) == (100.0, 121.0, "2026-10-12", "2026-10-16")
    net = pd.Series([5.0, -1e8, -2e8, -3e8], index=pd.to_datetime(["2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16"]))
    assert streak(net) == {"days": 3, "side": "sell", "total": -6e8, "end": "2026-10-16"}
    cal = week_calendar([{"date": dt.date(2026, 10, 28), "name": "Fed"}, {"date": dt.date(2026, 11, 6), "name": "NFP"}], dt.date(2026, 10, 26))
    assert [e["weekday"] for e in cal["events"]] == ["三"] and cal["next"]["name"] == "NFP"
    import yaml
    from pathlib import Path
    copy = yaml.safe_load((Path(__file__).resolve().parent.parent / "config" / "copy_zh_tw.yaml").read_text(encoding="utf-8"))
    out = fact_sentences(taiex_week=w, vix_week=w, spx_week=None, foreign_streak=streak(net), calendar=cal, streak_min=3, copy=copy)
    assert out == ["10/12–10/16，加權指數上漲 21.0%。", "10/12–10/16，美國 VIX 從 100.00 上升到 121.00（21.0%）。",
                   "外資及陸資連續 3 個交易日賣超上市股票（截至 10/16），合計 6.0 億元。", "週三（10/28）Fed。"]
    from compute.market_facts import week_facts
    f = week_facts(taiex_week=w, vix_week=None, spx_week=None, foreign_streak=streak(net), streak_min=3)
    assert f["taiex"] == w and f["vix"] is None and f["foreign_streak"]["days"] == 3
    assert week_facts(taiex_week=None, vix_week=None, spx_week=None, foreign_streak=streak(net), streak_min=4)["foreign_streak"] is None


def test_universe_valuation_ignores_a_day_only_one_market_has_published():
    # 10 stocks to Friday; one of them (the TPEx one) also has Monday's price
    base = [{"code": f"S{i}", "shares": 1, "prices": daily([10] * 5), "eps_ttm": daily([1] * 5), "pbr": daily([1] * 5)} for i in range(10)]
    ahead = dict(base[0], prices=daily([10] * 5 + [50]), eps_ttm=daily([1] * 6), pbr=daily([1] * 6))
    r = universe_valuation([ahead] + base[1:], TH)
    assert r["as_of"] == "2021-01-08" and r["count"] == 10
    assert r["pe"]["current"] == pytest.approx(10)


def test_universe_valuation_not_published_with_too_few_members():
    long = [{"code": f"L{i}", "shares": 1, "prices": daily([10] * 30), "eps_ttm": daily([1] * 30), "pbr": daily([1] * 30)} for i in range(2)]
    short = [{"code": f"N{i}", "shares": 1, "prices": daily([10] * 5, start="2021-02-08"), "eps_ttm": daily([1] * 5, start="2021-02-08"), "pbr": daily([1] * 5, start="2021-02-08")} for i in range(8)]
    assert universe_valuation(long + short, {**TH, "years": 1}) is None


def test_valuation_windows_and_preset_alerts():
    import yaml
    from pathlib import Path
    from compute.market_facts import preset_alerts
    from compute.market_valuation import _windows
    s = daily(list(range(1, 31)))  # rising: the last value is the highest in every window
    w = {x["key"]: x for x in _windows(s, [{"key": "short", "days": 10}, {"key": "all", "years": 5}])}
    assert (w["short"]["low"], w["short"]["high"], w["short"]["percentile"], w["short"]["count"]) == (21, 30, 1.0, 10)
    assert w["all"]["count"] == 30
    # falling: the last value is the lowest, higher than none of the earlier days
    w = _windows(daily(list(range(30, 0, -1))), [{"key": "short", "days": 10}])[0]
    assert (w["low"], w["percentile"]) == (1, 0.0)
    copy = yaml.safe_load((Path(__file__).resolve().parent.parent / "config" / "copy_zh_tw.yaml").read_text(encoding="utf-8"))
    cfg = {"valuation_percentile": 0.9, "vix_percentile": 0.9, "foreign_sell_days": 5, "move_days": 5, "move_share": 0.05}
    from compute.indicator_status import load_rules
    alerts = preset_alerts(pe={"current": 26.4, "percentile": 0.912}, pb={"current": 2.0, "percentile": 0.5},
                           margin={"balance": 7e11, "high": 7e11, "high_date": "2026-10-16", "years": 5.0},
                           short={"balance": 9e4, "high": 3e5, "high_date": "2026-01-02", "low": 9e4, "low_date": "2026-10-19", "years": 5.0},
                           vix_pct=None, vix_value=None, vix_since=None, foreign_streak={"days": 4, "side": "sell"},
                           periods=[{"days": 5, "change": -0.05, "higher": 0.975, "lower": 0.025}], cfg=cfg, rules=load_rules(), copy=copy)
    got = {a["key"]: (a["on"], a["level"]) for a in alerts}
    assert got == {"pe_high": (True, "mid"), "pb_high": (False, "low"), "margin_high": (True, "mid"), "short_extreme": (True, "mid"),
                   "foreign_sell": (False, "low"), "fast_move": (True, "mid")}
    assert next(a for a in alerts if a["key"] == "margin_high")["rule"] == "融資餘額創近 5 年新高"


def test_balance_summary_periods_rank_against_history():
    from compute.market_flows import balance_summary
    s = daily([100.0] * 20 + [120.0])  # flat, then +20% on the last day
    r = balance_summary(s, years=5, periods=[1, 5])
    one = r["periods"][0]
    assert one["days"] == 1 and one["change"] == 20 and one["pct"] == pytest.approx(0.2) and one["percentile"] == 1.0
    assert r["high"] == 120 and r["percentile"] == 1.0 and r["prev"] == 100


def test_upcoming_events_merge_sort_and_soon_flag():
    import datetime as dt
    from compute.market_facts import upcoming_events
    cal = [{"date": dt.date(2026, 11, 10), "name": "CPI"}, {"date": dt.date(2027, 3, 1), "name": "far"}]
    ex = [{"code": "2330", "ex_date": "2026-10-23", "kind": "息"}, {"code": "9999", "ex_date": "2026-10-22", "kind": "息"}]
    out = upcoming_events(cal, ex, {"2330": "台積電"}, dt.date(2026, 10, 20), days=92, soon_days=7)
    assert [(e["date"], e["name"], e["soon"]) for e in out] == [("2026-10-23", "台積電（2330）除息", True), ("2026-11-10", "CPI", False)]


def test_dealer_summary_adds_self_and_hedging_with_previous_day():
    from compute.market_flows import DEALER
    rows = [{"date": "2026-10-19", "name": "Dealer_self", "buy": 50, "sell": 10},
            {"date": "2026-10-19", "name": "Dealer_Hedging", "buy": 0, "sell": 100},
            {"date": "2026-10-20", "name": "Dealer_self", "buy": 300, "sell": 100},
            {"date": "2026-10-20", "name": "Dealer_Hedging", "buy": 80, "sell": 30},
            {"date": "2026-10-20", "name": "Investment_Trust", "buy": 0, "sell": 999}]
    r = foreign_summary(rows, days=60, sums=(), names=DEALER)
    assert r["as_of"] == "2026-10-20"
    assert r["net"] == 250
    assert r["prev"] == -60


def test_summary_has_no_previous_day_with_one_day_of_data():
    rows = [{"date": "2026-10-20", "name": "Foreign_Investor", "buy": 5, "sell": 1}]
    assert foreign_summary(rows, days=60, sums=())["prev"] is None


def test_recent_change_has_period_and_one_day_change():
    from compute.market_facts import recent_change
    close = pd.Series([100.0, 110.0, 99.0], index=pd.to_datetime(["2026-10-16", "2026-10-19", "2026-10-20"]))
    r = recent_change(close, 2)
    assert r["as_of"] == "2026-10-20"
    assert round(r["change"], 4) == -0.01
    assert round(r["change_1d"], 4) == -0.1


def test_week_days_and_year_ends():
    from compute.market_flows import week_days, year_ends
    s = pd.Series([1.0, -2.0, 3.0], index=pd.to_datetime(["2026-12-25", "2026-12-28", "2026-12-29"]))
    assert week_days(s) == {"days": [{"date": "2026-12-28", "value": -2.0}, {"date": "2026-12-29", "value": 3.0}], "total": 1.0}
    y = pd.Series([1.0, 2.0, 3.0, 4.0], index=pd.to_datetime(["2023-06-30", "2024-12-31", "2025-12-30", "2026-12-29"]))
    # 2023 stops in June and 2026 is not finished: neither has a year-end value
    assert year_ends(y) == [{"year": 2024, "date": "2024-12-31", "value": 2.0}, {"year": 2025, "date": "2025-12-30", "value": 3.0}]
    assert week_days(pd.Series(dtype=float)) is None and year_ends(pd.Series(dtype=float)) == []
