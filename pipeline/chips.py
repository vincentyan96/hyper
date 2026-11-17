"""Fetch per-stock institutional buy / sell and margin balances into a rolling store.

Usage (from pipeline/): uv run python chips.py [codes...]
Two FinMind requests per stock (~1 hour for the universe without a token), so update.sh runs it
in the morning job Tuesday to Saturday, after the previous trading day is published.
Store: pipeline/.cache/chips/{code}.json with the last `chips.store_days` trading days.

With --holders (the weekly run) it also fetches each stock's foreign holdings (one more FinMind
request per stock) into .cache/holders/{code}.json, and the monthly director holdings of every
company (sources/directors.py), for the holder distribution (compute/holders.py).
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


def update_institutional_from_exchange(day: date, keep_days: int | None = None) -> int:
    """Merge one day's per-stock institutional rows from the exchange websites (T86 and TPEx, two
    requests for every stock) into the stores, so the stock pages have them the same evening;
    the morning FinMind run later overwrites them with the same figures. Returns stocks updated."""
    from sources.exchange_web import fetch_stock_institutional

    keep = keep_days or yaml.safe_load(THRESHOLDS.read_text(encoding="utf-8"))["chips"]["store_days"]
    by_code = fetch_stock_institutional(day)
    if not by_code:
        return 0
    n = 0
    for s in load_universe():
        rows = by_code.get(s["code"])
        if not rows:
            continue
        store = load_chips(s["code"])
        store["institutional"] = merge(store["institutional"], rows, ("date", "name"), keep)
        STORE.mkdir(parents=True, exist_ok=True)
        (STORE / f"{s['code']}.json").write_text(json.dumps(store, ensure_ascii=False), encoding="utf-8")
        n += 1
    return n


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    parser.add_argument("--holders", action="store_true", help="also fetch foreign and director holdings")
    args = parser.parse_args()
    keep = yaml.safe_load(THRESHOLDS.read_text(encoding="utf-8"))["chips"]["store_days"]
    client = FinMindClient()
    stocks = [s for s in load_universe() if not args.codes or s["code"] in args.codes]
    t0, failed = time.monotonic(), []
    if args.holders:
        try:
            log.info("director holdings: month %s", fetch_directors())
        except Exception as exc:  # the stock loop still runs; build keeps the last saved month
            log.error("director holdings: %s", exc)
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
