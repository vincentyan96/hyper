"""Turn FinMind statement rows into per-quarter tables.

FinMind returns long rows: {"date": "2025-06-30", "type": "EPS", "value": 15.36, ...}.
The income statement is already single-quarter (Q4 included). The cash flow
statement is year-to-date, so it must go through `ytd_to_quarterly`.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

import pandas as pd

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


def fix_full_year_eps(eps: pd.Series, net_income: pd.Series) -> pd.Series:
    """Q4 EPS that the source filled with the full-year figure -> the single quarter (full year - Q1..Q3).

    FinMind has this for 2474 in 2024Q4 (19.4, the year's EPS, beside a single-quarter net income).
    The net income tells the two apart: a row is changed only when its EPS is far from what the quarter's
    profit gives at the year's share count, and the full year minus three quarters is close to it."""
    out = eps.copy()
    by_key = {quarter_of(ts): ts for ts in eps.index}
    for (year, q), ts in by_key.items():
        before = [by_key.get((year, n)) for n in (1, 2, 3)]
        if q != 4 or None in before:
            continue
        eps_9m, net_9m, net_q4 = eps.loc[before].sum(min_count=3), net_income.reindex(before).sum(min_count=3), net_income.get(ts)
        if net_q4 is None or pd.isna([eps.loc[ts], eps_9m, net_9m, net_q4]).any() or not net_9m or not eps_9m:
            continue
        expected = net_q4 * eps_9m / net_9m
        single = eps.loc[ts] - eps_9m
        if abs(eps.loc[ts] - expected) > 0.5 * abs(expected) and abs(single - expected) <= 0.1 * abs(expected):
            out.loc[ts] = round(single, 2)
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
