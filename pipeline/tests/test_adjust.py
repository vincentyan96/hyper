import pandas as pd
import pytest

from transform.adjust import (
    ShareEvent,
    eps_to_current_basis,
    reduction_events,
    reduction_ratio_from_share_capital,
    resolve_reductions,
    split_events,
    stock_dividend_events,
    supplementary_splits,
    suspicious_gaps,
    to_current_basis,
)

# Yageo (2327) par value change 10 -> 2.5, trading resumed 2025-08-25 (FinMind)
YAGEO_SPLIT = {
    "date": "2025-08-25", "stock_id": "2327", "type": "面額變更",
    "before_price": 546.0, "after_price": 136.5, "max_price": 150.0, "min_price": 123.0, "open_price": 136.5,
}


def test_split_ratio_derived_from_prices():
    rows = [YAGEO_SPLIT, {**YAGEO_SPLIT, "stock_id": "6531"}]
    events = split_events(rows, "2327")
    assert len(events) == 1
    assert events[0].ratio == 4.0
    assert events[0].date == pd.Timestamp("2025-08-25")


def test_prices_before_split_are_divided():
    events = split_events([YAGEO_SPLIT], "2327")
    prices = pd.Series([546.0, 143.0], index=pd.to_datetime(["2025-08-13", "2025-08-25"]))
    adj = to_current_basis(prices, events)
    assert adj.iloc[0] == pytest.approx(136.5)
    assert adj.iloc[1] == 143.0  # the event day itself is already new basis


def test_quarterly_eps_around_split():
    # Yageo single-quarter EPS from FinMind; Q3 2025 contains the split date
    events = split_events([YAGEO_SPLIT], "2327")
    eps = pd.Series([10.77, 9.74, 3.10], index=pd.to_datetime(["2025-03-31", "2025-06-30", "2025-09-30"]))
    adj = to_current_basis(eps, events)
    assert adj.tolist() == pytest.approx([10.77 / 4, 9.74 / 4, 3.10])


def test_multiple_events_compound():
    events = [
        ShareEvent(pd.Timestamp("2022-01-10"), 2.0, "split", "test"),
        ShareEvent(pd.Timestamp("2024-01-10"), 0.5, "reduction", "test"),
    ]
    s = pd.Series([100.0, 100.0, 100.0], index=pd.to_datetime(["2021-12-31", "2023-06-30", "2024-06-30"]))
    assert to_current_basis(s, events).tolist() == pytest.approx([100.0, 200.0, 100.0])


def test_reduction_without_refund_is_resolved_with_refund_is_not():
    rows = [
        # 8080, verified against TPEx detail: 400 new shares per 1,000 old
        {"date": "2021-01-11", "stock_id": "8080", "ClosingPriceonTheLastTradingDay": 3.9,
         "PostReductionReferencePrice": 9.75, "ReasonforCapitalReduction": "彌補虧損"},
        {"date": "2021-01-04", "stock_id": "2505", "ClosingPriceonTheLastTradingDay": 25.2,
         "PostReductionReferencePrice": 37.86, "ReasonforCapitalReduction": "Cash refund"},
    ]
    events, unresolved = reduction_events(rows)
    assert [e.ratio for e in events] == [0.4]
    assert [r["stock_id"] for r in unresolved] == ["2505"]


# Yageo (2327) ordinary share capital (FinMind); cash-refund reduction resumed trading 2022-10-31
YAGEO_SHARE_CAPITAL = pd.Series(
    [5_436_982_000.0, 5_440_600_000.0, 4_212_608_000.0, 4_212_608_000.0, 4_214_542_000.0],
    index=pd.to_datetime(["2022-03-31", "2022-06-30", "2022-09-30", "2022-12-31", "2023-03-31"]),
)


def test_reduction_ratio_from_share_capital_finds_drop_before_resume_date():
    assert reduction_ratio_from_share_capital(YAGEO_SHARE_CAPITAL, pd.Timestamp("2022-10-31")) == 0.7743


def test_resolve_reductions_keeps_rows_without_capital_drop():
    row = {"date": "2022-10-31", "stock_id": "2327", "ReasonforCapitalReduction": "Cash refund"}
    events, left = resolve_reductions([row], YAGEO_SHARE_CAPITAL)
    assert [(e.ratio, e.source) for e in events] == [(0.7743, "derived:share_capital")]
    flat = pd.Series(1.0, index=YAGEO_SHARE_CAPITAL.index)
    assert resolve_reductions([row], flat) == ([], [row])


YAGEO_STOCK_DIVIDEND = {
    "date": "2024-08-21", "stock_id": "2327", "StockEarningsDistribution": 1.94836497,
    "StockStatutorySurplus": 0.0, "StockExDividendTradingDate": "2024-08-15",
}


def test_stock_dividend_ratio_uses_par_value():
    cash_only = {"date": "2024-07-05", "StockEarningsDistribution": 0.0, "StockStatutorySurplus": 0.0, "StockExDividendTradingDate": ""}
    events = stock_dividend_events([YAGEO_STOCK_DIVIDEND, cash_only])
    assert [(e.date, e.ratio) for e in events] == [(pd.Timestamp("2024-08-15"), pytest.approx(1.194836))]


def test_stock_dividend_after_split_uses_reduced_par():
    split = ShareEvent(pd.Timestamp("2025-08-25"), 4.0, "split", "test")
    later = {**YAGEO_STOCK_DIVIDEND, "StockEarningsDistribution": 0.25, "StockExDividendTradingDate": "2026-08-01"}
    events = stock_dividend_events([YAGEO_STOCK_DIVIDEND, later], [split])
    # before the split par is 10; after it par is 2.5
    assert [e.ratio for e in events] == pytest.approx([1.194836, 1.1])


def test_restated_eps_is_close_after_stock_dividend():
    events = stock_dividend_events([YAGEO_STOCK_DIVIDEND])
    eps = pd.Series([13.02], index=pd.to_datetime(["2024-06-30"]))
    # MOPS 2025Q2 report restates 2024Q2 EPS as 10.81 (weighted shares differ slightly)
    assert to_current_basis(eps, events).iloc[0] == pytest.approx(10.81, abs=0.1)


def test_eps_that_the_report_already_restated_is_not_adjusted_again():
    idx = pd.to_datetime(["2025-12-31", "2026-03-31", "2026-06-30", "2026-09-30"])
    # 6944: ex-rights 1.3 on 2026-07-23, before the second-quarter report
    event = [ShareEvent(pd.Timestamp("2026-07-23"), 1.3, "stock_dividend", "t")]
    net = pd.Series([758.6, 773.1, 872.2, 869.8], index=idx)
    out = eps_to_current_basis(pd.Series([10.03, 10.08, 8.75, 8.72], index=idx), net, event)
    assert out.tolist() == pytest.approx([10.03 / 1.3, 10.08 / 1.3, 8.75, 8.72])
    # reported on the old share count (5904, 1-for-10 on 2026-08-10): adjusted
    event = [ShareEvent(pd.Timestamp("2026-08-10"), 10.0, "split", "t")]
    net = pd.Series([955.6, 990.0, 867.6, 1015.7], index=idx)
    out = eps_to_current_basis(pd.Series([8.98, 9.3, 8.15, 0.95], index=idx), net, event)
    assert out.tolist() == pytest.approx([0.898, 0.93, 0.815, 0.95])


def test_a_split_that_finmind_does_not_have_shows_as_a_gap_until_it_is_added():
    # 6919 on the emerging board, par value 10 -> 5
    prices = pd.Series([484.0, 484.5, 257.0, 276.5], index=pd.to_datetime(["2024-03-19", "2024-03-20", "2024-03-29", "2024-04-01"]))
    assert [(d.date().isoformat(), round(c, 2)) for d, c in suspicious_gaps(prices)] == [("2024-03-29", -0.47)]
    events = supplementary_splits([{"code": "6919", "date": "2024-03-29", "ratio": 2.0}, {"code": "1", "date": "2024-01-01", "ratio": 3}], "6919")
    assert suspicious_gaps(to_current_basis(prices, events)) == []
