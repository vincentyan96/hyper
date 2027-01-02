"""Turn FinMind statement rows into per-quarter tables.

FinMind returns long rows: {"date": "2025-06-30", "type": "EPS", "value": 15.36, ...}.
The income statement is already single-quarter (Q4 included). The cash flow
statement is year-to-date, so it must go through `ytd_to_quarterly`.
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from typing import Any

import pandas as pd

from transform.adjust import ShareEvent

QUARTER_END_MONTH_DAY = {(3, 31): 1, (6, 30): 2, (9, 30): 3, (12, 31): 4}


def quarter_of(ts: pd.Timestamp) -> tuple[int, int]:
    """Calendar (year, quarter) for a quarter-end date; raises on other dates."""
    q = QUARTER_END_MONTH_DAY.get((ts.month, ts.day))
    if q is None:
        raise ValueError(f"not a calendar quarter end: {ts.date()}")
    return ts.year, q


def pivot_statements(rows: Iterable[dict[str, Any]], types: Iterable[str] | None = None) -> pd.DataFrame:
    """Long FinMind rows -> DataFrame indexed by quarter-end date, one column per type."""
    df = pd.DataFrame(list(rows))
    if df.empty:
        return pd.DataFrame()
    if types is not None:
        df = df[df["type"].isin(list(types))]
    wide = df.pivot_table(index="date", columns="type", values="value", aggfunc="last")
    wide.index = pd.to_datetime(wide.index)
    wide.columns.name = None
    return wide.sort_index()


def ytd_to_quarterly(ytd: pd.DataFrame) -> pd.DataFrame:
    """Year-to-date figures -> single-quarter figures.

    Q1 is taken as is; Qn = YTD(n) - YTD(n-1). If the previous quarter of the
    same year is missing, the result is NaN rather than a wrong number.
    """
    out = pd.DataFrame(index=ytd.index, columns=ytd.columns, dtype="float64")
    keys = {ts: quarter_of(ts) for ts in ytd.index}
    by_key = {v: k for k, v in keys.items()}
    for ts, (year, q) in keys.items():
        if q == 1:
            out.loc[ts] = ytd.loc[ts]
            continue
        prev = by_key.get((year, q - 1))
        if prev is not None:
            out.loc[ts] = ytd.loc[ts] - ytd.loc[prev]
    return out


def fix_q4_eps(eps: pd.Series, net_income: pd.Series, share_capital: pd.Series | None = None,
               events: Iterable[ShareEvent] = ()) -> pd.Series:
    """Q4 EPS that the source did not work out as full year - Q1..Q3.

    FinMind rows seen: the whole year's EPS (2474 in 2024: 19.4), the year less the first half only (3583 in
    2025: 7.77 for 4.11), and the year on a new share count less nine months on the old one (8932 in 2025:
    1.85 - 2.90 = -1.05 in a quarter with a profit). The quarter's net income, which is right in all of these,
    tells them apart: a row is changed only when its EPS is far from that profit at every share count the
    quarter can have: that of Q1..Q3, that of Q3 alone (2327 in 2025, split in the third quarter), and the
    share capital at the quarter's end (2603 in 2022, after a capital reduction). An event inside the fourth
    quarter puts the worked-out EPS on the new share count (8422 in 2025, split 1-for-10 in November)."""
    out = eps.copy()
    capital = share_capital if share_capital is not None else pd.Series(dtype=float)
    by_key = {quarter_of(ts): ts for ts in eps.index}
    for (year, q), ts in by_key.items():
        before = [by_key.get((year, n)) for n in (1, 2, 3)]
        net_q4 = net_income.get(ts)
        if q != 4 or None in before or net_q4 is None or pd.isna(net_q4) or pd.isna(eps.loc[ts]):
            continue
        eps_9m = eps.loc[before].sum(min_count=3)
        # the quarter's profit at the share count of each period; an EPS near zero, or of the other sign
        # than the profit, says nothing about the share count
        expected = [
            net_q4 * e / n
            for e, n in [(eps.loc[before[-1]], net_income.get(before[-1])), (eps_9m, net_income.reindex(before).sum(min_count=3))]
            if n is not None and not pd.isna([e, n]).any() and abs(e) >= 0.1 and e * n > 0
        ]
        if not expected:
            continue
        ratio = math.prod(ev.ratio for ev in events if before[-1] < ev.date <= ts)
        at_end = capital.get(ts)
        possible = expected + [e / ratio for e in expected] + ([net_q4 / (at_end / 10)] if at_end and not pd.isna(at_end) else [])
        value = eps.loc[ts]
        if all(abs(value - e) > max(0.1, 0.5 * abs(e)) for e in possible):
            single = value - eps_9m
            exact = ratio == 1 and any(abs(single - e) <= 0.1 * abs(e) for e in expected)
            out.loc[ts] = round(single if exact else expected[0] / ratio, 2)
    return out


def ttm(quarterly: pd.Series) -> pd.Series:
    """Trailing four-quarter sum; NaN unless four consecutive quarters exist."""
    s = quarterly.sort_index()
    periods = [quarter_of(ts) for ts in s.index]
    values = []
    for i in range(len(s)):
        if i < 3:
            values.append(float("nan"))
            continue
        window = periods[i - 3 : i + 1]
        consecutive = all(next_quarter(window[j]) == window[j + 1] for j in range(3))
        chunk = s.iloc[i - 3 : i + 1]
        values.append(float(chunk.sum()) if consecutive and chunk.notna().all() else float("nan"))
    return pd.Series(values, index=s.index, name=s.name)


def next_quarter(period: tuple[int, int]) -> tuple[int, int]:
    year, q = period
    return (year + 1, 1) if q == 4 else (year, q + 1)


def ttm_from_ytd(current: float | None, last_full_year: float | None, last_same_period: float | None, quarter: int) -> float | None:
    """Trailing four quarters from year-to-date totals: YTD(this year, q) + last full year - YTD(last year, q).
    At Q4 the year-to-date total is already four quarters. None when any needed figure is missing."""
    if current is None:
        return None
    if quarter == 4:
        return current
    if last_full_year is None or last_same_period is None:
        return None
    return current + last_full_year - last_same_period
