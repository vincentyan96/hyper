import math

import pandas as pd
import pytest

from transform.adjust import ShareEvent
from transform.quarterly import fix_q4_eps, pivot_statements, quarter_of, ttm, ytd_to_quarterly

# TSMC operating cash flow, year-to-date, NTD. 2024 values are from FinMind and
# match MOPS XBRL; the 2025-03-31 value is illustrative, used to test the year boundary.
TSMC_OCF_YTD = {
    "2024-03-31": 436_311_108_000.0,
    "2024-06-30": 813_979_318_000.0,
    "2024-09-30": 1_205_971_785_000.0,
    "2024-12-31": 1_826_177_068_000.0,
    "2025-03-31": 625_573_000_000.0,
}


def rows(values: dict[str, float], type_: str = "CashFlowsFromOperatingActivities") -> list[dict]:
    return [{"date": d, "type": type_, "value": v, "stock_id": "2330"} for d, v in values.items()]


def test_quarter_of():
    assert quarter_of(pd.Timestamp("2025-06-30")) == (2025, 2)
    assert quarter_of(pd.Timestamp("2024-12-31")) == (2024, 4)
    with pytest.raises(ValueError):
        quarter_of(pd.Timestamp("2025-06-29"))


def test_ytd_to_quarterly_including_q4_and_new_year():
    q = ytd_to_quarterly(pivot_statements(rows(TSMC_OCF_YTD)))["CashFlowsFromOperatingActivities"]
    assert q[pd.Timestamp("2024-03-31")] == 436_311_108_000.0
    assert q[pd.Timestamp("2024-06-30")] == 813_979_318_000.0 - 436_311_108_000.0
    assert q[pd.Timestamp("2024-12-31")] == 1_826_177_068_000.0 - 1_205_971_785_000.0
    # a new year's Q1 must not subtract the previous year's Q4
    assert q[pd.Timestamp("2025-03-31")] == 625_573_000_000.0
    # four quarters add back up to the full-year figure
    assert q[q.index.year == 2024].sum() == 1_826_177_068_000.0


def test_ytd_to_quarterly_missing_previous_quarter_gives_nan():
    data = {k: v for k, v in TSMC_OCF_YTD.items() if k != "2024-06-30"}
    q = ytd_to_quarterly(pivot_statements(rows(data)))["CashFlowsFromOperatingActivities"]
    assert math.isnan(q[pd.Timestamp("2024-09-30")])
    assert q[pd.Timestamp("2024-12-31")] == 1_826_177_068_000.0 - 1_205_971_785_000.0


def test_pivot_filters_types_and_sorts():
    raw = rows({"2025-06-30": 2.0, "2025-03-31": 1.0}, "EPS") + rows({"2025-03-31": 9.0}, "Revenue")
    df = pivot_statements(raw, types=["EPS"])
    assert list(df.columns) == ["EPS"]
    assert list(df.index) == [pd.Timestamp("2025-03-31"), pd.Timestamp("2025-06-30")]


def test_ttm_requires_four_consecutive_quarters():
    idx = pd.to_datetime(["2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31", "2025-06-30"])
    s = pd.Series([1.0, 2.0, 3.0, 4.0, 5.0], index=idx)
    out = ttm(s)
    assert math.isnan(out.iloc[2])
    assert out.iloc[3] == 10.0
    # 2025Q1 missing -> window is not consecutive
    assert math.isnan(out.iloc[4])


def test_ttm_nan_inside_window():
    idx = pd.to_datetime(["2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31"])
    out = ttm(pd.Series([1.0, float("nan"), 3.0, 4.0], index=idx))
    assert math.isnan(out.iloc[3])


def _quarters(values: list[float], start: str = "2024-03-31") -> pd.Series:
    return pd.Series(values, index=pd.date_range(start, periods=len(values), freq="QE"), dtype=float)


def test_full_year_eps_in_q4_becomes_the_single_quarter():
    # 2474 as FinMind gives it: 19.4 is the EPS of the whole of 2024
    eps = _quarters([6.73, 5.05, 2.1, 19.4, 4.46])
    net = _quarters([4575.6, 3435.3, 1430.1, 3758.0, 2916.3])
    assert list(fix_q4_eps(eps, net)) == [6.73, 5.05, 2.1, 5.52, 4.46]


def test_real_q4_eps_is_left_alone():
    # a capital reduction (2603 in 2022), a strong fourth quarter, losses, and missing quarters
    reduced = fix_q4_eps(_quarters([19.16, 19.33, 37.25, 18.19]), _quarters([101359.6, 102293.2, 100698.0, 29849.8]),
                         _quarters([52910, 52910, 21164, 21164]))
    assert list(reduced) == [19.16, 19.33, 37.25, 18.19]
    # 2327 in 2025: split 1-for-4 in the third quarter
    split = [10.77, 9.74, 3.1, 3.29]
    assert list(fix_q4_eps(_quarters(split), _quarters([5529.6, 4997.7, 6356.1, 6750.8]))) == split
    for eps, net in [
        ([1.0, 1.0, 1.0, 9.0], [100, 100, 100, 900]),
        ([-4.0, 0.3, -1.57, -1.2], [-261, 20, -227, -218]),
    ]:
        assert list(fix_q4_eps(_quarters(eps), _quarters(net))) == eps
    short = _quarters([2.1, 19.4], "2024-09-30")
    assert list(fix_q4_eps(short, _quarters([1430, 3758], "2024-09-30"))) == [2.1, 19.4]
    assert list(fix_q4_eps(_quarters([1, 1, 1, 9]), pd.Series(dtype=float))) == [1, 1, 1, 9]


def test_q4_eps_is_worked_out_again_when_the_source_mixed_periods_or_share_counts():
    for eps, net, q4 in [
        ([3.2, 2.85, 3.66, 7.77], [257.3, 228.9, 293.9, 329.7], 4.11),  # 3583: the year less the first half
        ([3.34, 3.42, 3.2, 7.01], [154.3, 158.0, 154.6, 187.0], 3.87),  # 6667: same
        ([0.9, 0.96, 1.18, -1.05], [145.0, 158.4, 210.2, 144.0], 0.81),  # 8932: the year restated for a split
    ]:
        assert fix_q4_eps(_quarters(eps), _quarters(net)).iloc[3] == pytest.approx(q4, abs=0.02)
    # 8422: split 1-for-10 inside the fourth quarter, so the quarter is on the new share count
    split = [ShareEvent(pd.Timestamp("2024-11-17"), 10.0, "split", "t")]
    out = fix_q4_eps(_quarters([3.97, 4.03, 2.48, -9.18]), _quarters([444.7, 452.9, 281.7, 279.5]), None, split)
    assert out.iloc[3] == pytest.approx(0.25, abs=0.01)
