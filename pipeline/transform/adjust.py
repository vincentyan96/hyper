"""Put per-share figures (prices, EPS) on the current share basis.

FinMind prices and EPS are not adjusted for splits, capital reductions or
stock dividends (docs/data-sources.md A.3); EPS stays as originally reported. A ShareEvent says: from `date` on, one old share
became `ratio` new shares (1-for-4 split -> 4.0, 20% reduction -> 0.8).

Rule: a value dated strictly before the event is on the old basis and is
divided by the ratio. For quarterly EPS the date is the period end, so the
quarter that contains the event counts as new basis (IAS 33 restates EPS
retrospectively for splits).
"""

from __future__ import annotations

import logging
import math
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

import pandas as pd

log = logging.getLogger(__name__)

# ReasonforCapitalReduction mixes languages: "彌補虧損" (8080) vs "Cash refund" (2505).
# Verified: 8080 on 2021-01-11, 3.9 / 9.75 = 0.4, matching TPEx's 400 new per 1,000 old shares.
REDUCTION_NO_REFUND_REASONS = {"彌補虧損"}


@dataclass(frozen=True)
class ShareEvent:
    date: pd.Timestamp
    ratio: float
    kind: str
    source: str


def split_events(rows: Iterable[dict[str, Any]], code: str) -> list[ShareEvent]:
    """Par value changes / ETF splits from TaiwanStockSplitPrice.

    The ratio is not published; it is derived as before_price / after_price
    and rounded to 2 decimals (prices are tick-rounded, e.g. 546 / 136.5 = 4.0).
    """
    events = []
    for r in rows:
        if r["stock_id"] != code:
            continue
        before, after = float(r["before_price"]), float(r["after_price"])
        if before <= 0 or after <= 0:
            log.warning("%s split on %s has non-positive prices; skipped", code, r["date"])
            continue
        events.append(ShareEvent(pd.Timestamp(r["date"]), round(before / after, 2), "split", "finmind:TaiwanStockSplitPrice"))
    return events


def supplementary_splits(entries: Iterable[dict[str, Any]], code: str) -> list[ShareEvent]:
    """Splits missing from FinMind, from config/share_events.yaml."""
    return [ShareEvent(pd.Timestamp(e["date"]), float(e["ratio"]), "split", "config:share_events") for e in entries if e["code"] == code]


def reduction_events(rows: Iterable[dict[str, Any]]) -> tuple[list[ShareEvent], list[dict[str, Any]]]:
    """Capital reductions. Returns (usable events, unresolved rows).

    Without a cash refund, ref = close / ratio, so ratio = close / ref.
    With a cash refund the ratio cannot be separated from the refund using
    this dataset, so those rows are returned as unresolved.
    """
    events, unresolved = [], []
    for r in rows:
        close = float(r["ClosingPriceonTheLastTradingDay"])
        ref = float(r["PostReductionReferencePrice"])
        if r.get("ReasonforCapitalReduction") in REDUCTION_NO_REFUND_REASONS and close > 0 and ref > 0:
            events.append(ShareEvent(pd.Timestamp(r["date"]), round(close / ref, 4), "reduction", "finmind:TaiwanStockCapitalReductionReferencePrice"))
        else:
            unresolved.append(r)
    return events, unresolved


def reduction_ratio_from_share_capital(
    share_capital: pd.Series, event_date: pd.Timestamp, months_before: int = 9, months_after: int = 3
) -> float | None:
    """Estimate a cash-refund reduction's share ratio from quarterly ordinary share capital.

    The capital drop shows up at the quarter end after the record date, which can be
    before trading resumes (2327: capital fell by 2022-09-30, trading resumed 2022-10-31).
    So the largest quarter-to-quarter drop inside a window around the event is used.
    Returns None when no drop is found.
    """
    s = share_capital.dropna().sort_index()
    window = s[(s.index >= event_date - pd.DateOffset(months=months_before)) & (s.index <= event_date + pd.DateOffset(months=months_after))]
    # include the quarter before the window so a drop at its first point is visible
    before = s[s.index < window.index.min()].tail(1) if not window.empty else s.iloc[0:0]
    seq = pd.concat([before, window])
    ratios = (seq / seq.shift(1)).dropna()
    drops = ratios[ratios < 1.0]
    return round(float(drops.min()), 4) if not drops.empty else None


def resolve_reductions(unresolved: Iterable[dict[str, Any]], share_capital: pd.Series) -> tuple[list[ShareEvent], list[dict[str, Any]]]:
    """Turn cash-refund reductions into events using the share capital drop."""
    events, still_unresolved = [], []
    for r in unresolved:
        ratio = reduction_ratio_from_share_capital(share_capital, pd.Timestamp(r["date"]))
        if ratio is None:
            still_unresolved.append(r)
        else:
            events.append(ShareEvent(pd.Timestamp(r["date"]), ratio, "reduction", "derived:share_capital"))
    return events, still_unresolved


DEFAULT_PAR_VALUE = 10.0


def stock_dividend_events(rows: Iterable[dict[str, Any]], splits: Iterable[ShareEvent] = ()) -> list[ShareEvent]:
    """Stock dividends (除權) from TaiwanStockDividend.

    The dividend is quoted in NTD per share at par, so one old share becomes
    1 + stock_dividend / par shares. Par starts at NT$10 and is divided by every
    split dated before the ex-rights date (2327: 10 -> 2.5 in 2025).
    Verified on 2327 (2024-08-15): 1.948 / 10 -> ratio 1.1948; restated 2024Q2
    EPS in the 2025Q2 report is 10.81 vs 13.02 / 1.1948 = 10.90.
    """
    splits = sorted(splits, key=lambda e: e.date)
    events = []
    for r in rows:
        per_share = float(r.get("StockEarningsDistribution") or 0) + float(r.get("StockStatutorySurplus") or 0)
        ex_date = r.get("StockExDividendTradingDate") or ""
        if per_share <= 0 or not ex_date:
            continue
        ts = pd.Timestamp(ex_date)
        par = DEFAULT_PAR_VALUE
        for s in splits:
            if s.date <= ts:
                par /= s.ratio
        events.append(ShareEvent(ts, round(1 + per_share / par, 6), "stock_dividend", "finmind:TaiwanStockDividend"))
    return events


def cumulative_factor(index: pd.DatetimeIndex, events: Iterable[ShareEvent]) -> pd.Series:
    """Divisor per date that converts old-basis values to the current basis."""
    factor = pd.Series(1.0, index=index)
    for ev in events:
        factor[index < ev.date] *= ev.ratio
    return factor


def to_current_basis(values: pd.Series, events: Iterable[ShareEvent]) -> pd.Series:
    """Divide per-share values dated before each event by that event's ratio."""
    values = values.sort_index()
    return values / cumulative_factor(pd.DatetimeIndex(values.index), list(events))


REPORT_LAG_DAYS = 100  # a report comes out up to three months after its quarter


def eps_to_current_basis(eps: pd.Series, net_income: pd.Series, events: Iterable[ShareEvent]) -> pd.Series:
    """Quarterly EPS on the current share basis, without adjusting a quarter that its report already restated.

    An event between the quarter's end and its report is usually in the reported EPS (IAS 33): 6944 went
    ex-rights 1.3 on 2026-07-23 and its 2026Q2 EPS is the profit over the new share count. Net income / EPS
    gives the share count that was used; when it moved by the event's ratio against the quarter before, the
    event is not applied again. Ratios under 10% cannot be told from rounding and are applied as before."""
    eps = eps.sort_index()
    shares = (net_income.reindex(eps.index) / eps).where(lambda s: (s > 0) & (eps.abs() >= 0.05))
    factor = pd.Series(1.0, index=eps.index)
    for ev in events:
        for i, ts in enumerate(eps.index):
            if ts >= ev.date:
                continue
            if i and abs(ev.ratio - 1) >= 0.1 and (ev.date - ts).days <= REPORT_LAG_DAYS:
                moved = shares.iloc[i] / shares.iloc[i - 1]
                if pd.notna(moved) and abs(math.log(moved / ev.ratio)) < 0.25 * abs(math.log(ev.ratio)):
                    continue
            factor.loc[ts] *= ev.ratio
    return eps / factor


def suspicious_gaps(prices: pd.Series, move: float = 0.25, days: int = 5) -> list[tuple[pd.Timestamp, float]]:
    """Trading halts after which the adjusted price is far from where it stopped: a split or reduction
    that is missing or has the wrong ratio. Returns (first day back, change)."""
    p = prices.dropna().sort_index()
    change, gap = p.pct_change(), p.index.to_series().diff().dt.days
    return [(d, float(change[d])) for d in p.index[1:] if gap[d] >= days and abs(change[d]) > move]
