"""Volume by price over the last N trading days (readability spec article 6). Pure functions."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

LOT = 1000  # shares per lot (張)


def volume_profile(close: pd.Series, volume: pd.Series, days: int, bins: int) -> dict[str, Any] | None:
    """Daily volume summed into equal-width bins of that day's close.

    `close` and `volume` share a date index and are already on the current share basis.
    Returns None when there are fewer than `days` // 2 usable days or no price range.
    """
    df = pd.DataFrame({"close": close, "volume": volume}).dropna()
    df = df[(df["close"] > 0) & (df["volume"] >= 0)].sort_index().tail(days)
    if len(df) < max(days // 2, 2):
        return None
    low, high = float(df["close"].min()), float(df["close"].max())
    if high <= low:
        return None
    edges = np.linspace(low, high, bins + 1)
    # the top edge belongs to the last bin
    idx = np.clip(np.searchsorted(edges, df["close"].to_numpy(), side="right") - 1, 0, bins - 1)
    sums = np.bincount(idx, weights=df["volume"].to_numpy(), minlength=bins)
    return {
        "days": len(df),
        "start": df.index[0].strftime("%Y-%m-%d"),
        "end": df.index[-1].strftime("%Y-%m-%d"),
        "last_close": float(df["close"].iloc[-1]),
        "bins": [
            {"low": round(float(edges[i]), 4), "high": round(float(edges[i + 1]), 4), "lots": round(float(sums[i]) / LOT)}
            for i in range(bins)
        ],
    }
