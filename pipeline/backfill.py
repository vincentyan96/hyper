"""Fetch the history of stocks waiting in config/universe_pending.yaml, a few hours at a time.

Usage (from pipeline/): uv run python backfill.py --minutes 300 [codes...]
Writes to .cache_backfill/, laid out like .cache/, so the daily runs are not touched; everything
already there is skipped, so it goes on where the last run stopped. About 10 requests a stock.
Prints "remaining: N" and ends with exit code 0 in any case; .cache_backfill/report.json has the details.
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

from fetch import EVENTS_START, PRICES_START, STATEMENTS_START
from sources.finmind import FinMindClient, FinMindError

ROOT = Path(__file__).resolve().parent.parent
PENDING = ROOT / "config" / "universe_pending.yaml"
OUT = Path(__file__).resolve().parent / ".cache_backfill"
THRESHOLDS = Path(__file__).resolve().parent / "config" / "thresholds.yaml"
# leaves room in the 600 an hour for the scheduled runs
HOURLY_LIMIT = 480
# the datasets and start dates fetch.py and build.py read (the start date is part of the cache key)
DATASETS = {
    "TaiwanStockPrice": PRICES_START,
    "TaiwanStockPER": PRICES_START,
    "TaiwanStockFinancialStatements": STATEMENTS_START,
    "TaiwanStockBalanceSheet": STATEMENTS_START,
    "TaiwanStockCashFlowsStatement": STATEMENTS_START,
    "TaiwanStockCapitalReductionReferencePrice": EVENTS_START,
    "TaiwanStockDividend": EVENTS_START,
    "TaiwanStockInstitutionalInvestorsBuySell": PRICES_START,
}

log = logging.getLogger("backfill")


def load_pending() -> list[dict[str, Any]]:
    return yaml.safe_load(PENDING.read_text(encoding="utf-8"))["stocks"] if PENDING.exists() else []


def last_days(rows: list[dict], days: int) -> list[dict]:
    keep = set(sorted({r["date"] for r in rows})[-days:])
    return [r for r in rows if r["date"] in keep]


def backfill_stock(client: FinMindClient, code: str, out: Path, store_days: int) -> dict[str, int]:
    """Rows per dataset, and the rolling institutional / margin store chips.py keeps."""
    counts: dict[str, int] = {}
    rows: list[dict] = []
    for dataset, start in DATASETS.items():
        rows = client.fetch(dataset, code, start)
        counts[dataset] = len(rows)
    store = out / "chips" / f"{code}.json"
    if not store.exists():
        margin = client.margin(code, (date.today() - timedelta(days=store_days * 3 // 2)).isoformat(), keep=False)
        store.parent.mkdir(parents=True, exist_ok=True)
        # the last dataset above is the institutional history: no second request for the recent days
        store.write_text(json.dumps({"institutional": last_days(rows, store_days), "margin": last_days(margin, store_days)},
                                    ensure_ascii=False), encoding="utf-8")
    counts["chips"] = len(json.loads(store.read_text(encoding="utf-8"))["margin"])
    return counts


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    parser.add_argument("--minutes", type=float, default=300)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    store_days = yaml.safe_load(THRESHOLDS.read_text(encoding="utf-8"))["chips"]["store_days"]
    client = FinMindClient(cache_dir=OUT / "finmind", hourly_limit=HOURLY_LIMIT)
    if not client.token:
        raise SystemExit("FINMIND_TOKEN is not set")
    stocks = [s for s in load_pending() if not args.codes or s["code"] in args.codes]
    path = OUT / "report.json"
    report: dict[str, Any] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    t0 = time.monotonic()
    for i, s in enumerate(stocks, 1):
        if "error" not in report.get(s["code"], {"error": 1}):
            continue
        if (time.monotonic() - t0) / 60 > args.minutes:
            break
        try:
            report[s["code"]] = backfill_stock(client, s["code"], OUT, store_days)
        except FinMindError as exc:
            report[s["code"]] = {"error": str(exc)}
        log.info("[%d/%d] %s %s %s", i, len(stocks), s["code"], s["name"], report[s["code"]])
        OUT.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    left = [s["code"] for s in stocks if s["code"] not in report]
    failed = [s["code"] for s in stocks if "error" in report.get(s["code"], {})]
    log.info("failed: %s", failed)
    print(f"remaining: {len(left)}")


if __name__ == "__main__":
    main()
