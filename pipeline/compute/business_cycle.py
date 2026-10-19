"""NDC business cycle signal (景氣對策信號) and indicators. Pure functions.

Only the NDC's published values and its own meaning of each signal are shown;
no forecast of the next stage.
"""

from __future__ import annotations

from typing import Any

SIGNALS = ("藍", "黃藍", "綠", "黃紅", "紅")


def _mom(rows: list[dict[str, Any]], key: str) -> tuple[float | None, float | None]:
    vals = [r[key] for r in rows if r.get(key) is not None]
    if len(vals) < 2:
        return (vals[-1] if vals else None), None
    return vals[-1], vals[-1] / vals[-2] - 1


def cycle_summary(rows: list[dict[str, Any]], months: int) -> dict[str, Any] | None:
    """Latest signal, how long it has lasted, the trend-removed indices and the last `months` signals."""
    signalled = [r for r in rows if r.get("signal") in SIGNALS and r.get("score") is not None]
    if not signalled:
        return None
    last = signalled[-1]
    streak = 0
    for r in reversed(signalled):
        if r["signal"] != last["signal"]:
            break
        streak += 1
    prev = signalled[-2] if len(signalled) > 1 else None
    upto = [r for r in rows if r["month"] <= last["month"]]
    leading, leading_mom = _mom(upto, "leading")
    coincident, coincident_mom = _mom(upto, "coincident")
    return {
        "month": last["month"],
        "score": last["score"],
        "signal": last["signal"],
        "streak": streak,
        "prev": {"month": prev["month"], "score": prev["score"], "signal": prev["signal"]} if prev else None,
        "leading": leading,
        "leading_mom": leading_mom,
        "coincident": coincident,
        "coincident_mom": coincident_mom,
        "first_month": signalled[0]["month"],
        "history": [{"month": r["month"], "score": r["score"], "signal": r["signal"]} for r in signalled[-months:]],
    }
