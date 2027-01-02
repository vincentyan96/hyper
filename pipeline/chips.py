"""Per-stock institutional trades, margin balances and holdings in a rolling store.

Every evening daily.py --flows calls update_from_exchange(): the exchanges publish one table a day for the
whole market. `chips.py --directors` (weekly) adds the monthly director holdings.

Usage (from pipeline/): uv run python chips.py codes...   re-fetches stocks from FinMind, 2 requests each
(3 with --holders): for repairs, no longer part of a schedule.
Store: pipeline/.cache/chips/{code}.json with the last `chips.store_days` trading days, and
.cache/holders/{code}.json for the holder distribution (compute/holders.py).
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import yaml

from fetch import load_universe
from sources.directors import fetch_directors
from sources.finmind import FinMindClient, FinMindError

log = logging.getLogger("chips")
STORE = Path(__file__).resolve().parent / ".cache" / "chips"
THRESHOLDS = Path(__file__).resolve().parent / "config" / "thresholds.yaml"
# re-fetch a few days before the last stored one: FinMind can fill a day late
OVERLAP_DAYS = 7
HOLDERS = Path(__file__).resolve().parent / ".cache" / "holders"
# foreign holdings kept per stock: enough for the weekly change
HOLDER_DAYS = 30


def load_holders(code: str) -> list[dict]:
    path = HOLDERS / f"{code}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []


def update_holders(client: FinMindClient, code: str) -> int:
    start = date.today() - timedelta(days=HOLDER_DAYS * 3 // 2)
    rows = client.shareholding(code, start.isoformat(), refresh=True, keep=False)
    rows = merge(load_holders(code), rows, ("date",), HOLDER_DAYS)
    HOLDERS.mkdir(parents=True, exist_ok=True)
    (HOLDERS / f"{code}.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return len(rows)


def load_chips(code: str) -> dict[str, list[dict]]:
    path = STORE / f"{code}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"institutional": [], "margin": []}


def merge(old: list[dict], new: list[dict], key: tuple[str, ...], keep_days: int) -> list[dict]:
    rows = {tuple(r.get(k) for k in key): r for r in old}
    rows.update({tuple(r.get(k) for k in key): r for r in new})
    dates = sorted({r["date"] for r in rows.values()})[-keep_days:]
    return sorted((r for r in rows.values() if r["date"] >= dates[0]), key=lambda r: tuple(r.get(k) for k in key)) if dates else []


def update(client: FinMindClient, code: str, keep_days: int) -> dict[str, Any]:
    store = load_chips(code)
    last = max((r["date"] for r in store["institutional"]), default=None)
    start = (date.fromisoformat(last) - timedelta(days=OVERLAP_DAYS)) if last else date.today() - timedelta(days=keep_days * 3 // 2)
    inst = client.institutional(code, start.isoformat(), refresh=True, keep=False)
    margin = client.margin(code, start.isoformat(), refresh=True, keep=False)
    store = {
        "institutional": merge(store["institutional"], inst, ("date", "name"), keep_days),
        "margin": merge(store["margin"], margin, ("date",), keep_days),
    }
    STORE.mkdir(parents=True, exist_ok=True)
    (STORE / f"{code}.json").write_text(json.dumps(store, ensure_ascii=False), encoding="utf-8")
    return {"institutional": len(inst), "margin": len(margin)}


# days looked back for tables that were missed, and enough foreign holdings for the 5-day change
CATCH_UP_DAYS = 6
DAYS_DONE = STORE.parent / "exchange" / "chips_days.json"


def missing_days(trading_days: list[str], done: list[str], days: int = CATCH_UP_DAYS) -> list[str]:
    """The last `days` trading days not stored yet, oldest first."""
    return [d for d in sorted(trading_days)[-days:] if d not in done]


def update_from_exchange(today: date, trading_days: list[str]) -> dict[str, list[str]]:
    """Institutional trades, margin balances and foreign holdings of every covered stock from the
    exchange websites: two requests a day and table for the whole market, however many stocks there are.
    Days a run missed are caught up; a table not published yet is tried again by the next run.
    Returns the days stored per table."""
    from sources import exchange_web as web

    keep = yaml.safe_load(THRESHOLDS.read_text(encoding="utf-8"))["chips"]["store_days"]
    done: dict[str, list[str]] = json.loads(DAYS_DONE.read_text(encoding="utf-8")) if DAYS_DONE.exists() else {}
    codes = [s["code"] for s in load_universe()]
    # stocks added since the last run have none of the days yet
    if set(codes) - set(done.pop("codes", codes)):
        done = {}
    days = sorted({*trading_days, today.isoformat()} if today.weekday() < 5 else set(trading_days))
    tables = {"institutional": (web.fetch_stock_institutional, ("date", "name")),
              "margin": (web.fetch_stock_margin, ("date",)),
              "foreign": (web.fetch_foreign_holdings, ("date",))}
    stored: dict[str, list[str]] = {}
    for table, (fetch, key) in tables.items():
        for day in missing_days(days, done.get(table, [])):
            try:
                by_code = fetch(date.fromisoformat(day))
            except Exception as exc:  # noqa: BLE001 - the other tables and days still count
                log.warning("%s %s failed, tried again by the next run: %s", table, day, exc)
                continue
            finally:
                time.sleep(web.PAUSE_S)
            if not by_code:
                continue
            for code in codes:
                rows = by_code.get(code)
                if not rows:
                    continue
                if table == "foreign":
                    HOLDERS.mkdir(parents=True, exist_ok=True)
                    (HOLDERS / f"{code}.json").write_text(
                        json.dumps(merge(load_holders(code), rows, key, HOLDER_DAYS), ensure_ascii=False), encoding="utf-8")
                else:
                    store = load_chips(code)
                    store[table] = merge(store[table], rows, key, keep)
                    STORE.mkdir(parents=True, exist_ok=True)
                    (STORE / f"{code}.json").write_text(json.dumps(store, ensure_ascii=False), encoding="utf-8")
            done[table] = sorted({*done.get(table, []), day})[-60:]
            stored.setdefault(table, []).append(day)
            DAYS_DONE.parent.mkdir(parents=True, exist_ok=True)
            DAYS_DONE.write_text(json.dumps({**done, "codes": codes}), encoding="utf-8")
    return stored


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    parser.add_argument("--holders", action="store_true", help="also fetch foreign and director holdings")
    parser.add_argument("--directors", action="store_true", help="only the monthly director holdings (one request a market)")
    args = parser.parse_args()
    keep = yaml.safe_load(THRESHOLDS.read_text(encoding="utf-8"))["chips"]["store_days"]
    client = FinMindClient()
    stocks = [s for s in load_universe() if not args.codes or s["code"] in args.codes]
    t0, failed = time.monotonic(), []
    if args.holders or args.directors:
        try:
            log.info("director holdings: month %s", fetch_directors())
        except Exception as exc:  # the stock loop still runs; build keeps the last saved month
            log.error("director holdings: %s", exc)
    if args.directors:
        return
    for i, s in enumerate(stocks, 1):
        try:
            got = update(client, s["code"], keep)
            if args.holders:
                got["holders"] = update_holders(client, s["code"])
            log.info("[%d/%d] %s rows %s (%.0f min)", i, len(stocks), s["code"], got, (time.monotonic() - t0) / 60)
        except FinMindError as exc:
            log.error("%s: %s", s["code"], exc)
            failed.append(s["code"])
    log.info("finished: %d stocks, failed %s", len(stocks), failed)
    if len(failed) == len(stocks):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
