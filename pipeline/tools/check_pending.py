"""Check the stocks waiting in config/universe_pending.yaml before they go live, and move them over.

Usage (from pipeline/), once their history is in .cache/:
    uv run python -m tools.check_pending            # build each one in memory and compare; prints a report
    uv run python -m tools.check_pending --promote 1234,5678
        # move all pending stocks except these into universe.yaml, and remove the pending file

Compared with sources that do not come from FinMind: the exchanges' P/E and the MOPS year-to-date EPS.
A difference is a reason to look, not proof of an error: the exchanges count shares differently, and
MOPS does not restate earlier quarters after a stock dividend.
"""

from __future__ import annotations

import argparse
import sys
from datetime import date
from typing import Any

import pandas as pd
import yaml

from backfill import PENDING, load_pending
from fetch import UNIVERSE
from transform.adjust import suspicious_gaps

TOLERANCE = 0.1


def differs(own: float | None, other: float | None, tolerance: float = TOLERANCE, floor: float = 0.05) -> bool:
    """Both known and further apart than the tolerance (and than a rounding step)."""
    if own is None or other is None:
        return False
    return abs(own - other) > max(floor, tolerance * abs(other))


def check(stock: dict[str, Any], doc: dict[str, Any], last: dict[str, Any], mops_eps: float | None, day: str) -> list[str]:
    """What is worth looking at in one built document."""
    out = []
    v = doc["valuation"]
    if doc["as_of"] != day:
        out.append(f"price of {doc['as_of']}")
    if not v.get("available"):
        out.append("no valuation")
    elif v["metric"] == "pe" and differs(v["current"], last.get("per")):
        out.append(f"P/E {v['current']:.1f}, exchange {last['per']:.1f}")
    if differs(doc.get("eps_ttm"), mops_eps):
        out.append(f"EPS {doc['eps_ttm']:.2f}, MOPS {mops_eps:.2f}" + (" (share count changed)" if doc["share_events"] else ""))
    if doc["supported"] != (not stock["is_financial"]):
        out.append("supported flag")
    if doc["supported"] and len([h for h in doc["health"] if h["mood"]]) < 3:
        out.append("health check incomplete")
    if not doc.get("chips"):
        out.append("no chips")
    dca = doc.get("_dca") or {"close": [], "dates": []}
    for day_back, change in suspicious_gaps(pd.Series(dca["close"], index=pd.to_datetime(dca["dates"]), dtype=float)):
        out.append(f"price gap {change:+.0%} on {day_back.date()}")
    return out


def report() -> None:
    import build
    from compute.groups import ttm_metrics
    from sources import mops_summary

    th, copy = build.load_config()
    client = build.FinMindClient(offline=True)
    build.DAILY.update(build.load_overlay())
    build.DIRECTORS = build.load_directors()
    build.OFFICIAL_CASH.update(build.load_official_cash())
    splits = client.splits(build.EVENTS_START)
    _, preview = build.load_ex_dividend_preview()
    day = build.latest_saved_date()
    tables: dict[tuple[int, int], dict] = {}
    table = lambda p: tables.setdefault(p, mops_summary.load(p))  # noqa: E731
    failed, notes, clean = [], [], 0
    for s in load_pending():
        code = s["code"]
        try:
            doc = build.build_stock(s, client, splits, preview, th, copy)
        except Exception as exc:  # noqa: BLE001 - the report lists every stock that cannot be built
            failed.append(f"{code} {s['name']}: {exc}")
            continue
        eps, period = None, doc.get("financials_period")
        if period:
            y, q = int(period[:4]), int(period[-1])
            if (table((y, q)).get(code) or {}).get("eps") is not None:
                eps = ttm_metrics(table((y, q))[code], table((y - 1, 4)).get(code), table((y - 1, q)).get(code), q)["eps"]
        found = check(s, doc, (build.DAILY.get(code) or [{}])[-1], eps, day)
        if found:
            notes.append(f"{code} {s['name']}: " + "; ".join(found))
        else:
            clean += 1
    print(f"CHECK {date.today()} day {day}: {clean} without remarks, {len(notes)} to look at, {len(failed)} cannot be built")
    print("\n".join(["CANNOT BUILD:", *failed, "LOOK AT:", *notes]))


def promote(leave_out: set[str]) -> None:
    doc = yaml.safe_load(UNIVERSE.read_text(encoding="utf-8"))
    have = {s["code"] for s in doc["stocks"]}
    add = [s for s in load_pending() if s["code"] not in leave_out | have]
    doc["stocks"] += add
    doc["source"] += "；其餘為市值最大的上市櫃公司（index 為 null，不列入大盤本益比）"
    UNIVERSE.write_text("# Stock universe. New stocks: tools/expand_universe.py, backfill.py, tools/check_pending.py\n"
                        + yaml.safe_dump(doc, allow_unicode=True, sort_keys=False), encoding="utf-8")
    PENDING.unlink()
    print(f"added {len(add)}, {len(doc['stocks'])} in all")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--promote", nargs="?", const="", default=None)
    args = parser.parse_args()
    sys.exit(report() if args.promote is None else promote({c for c in args.promote.split(",") if c}))
