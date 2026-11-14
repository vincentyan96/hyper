"""Fetch FinMind data for every stock in config/universe.yaml into the local cache.

Usage:
    uv run python fetch.py                 # all stocks, resumes from cache
    uv run python fetch.py 2330 2327       # only these codes
    uv run python fetch.py --refresh       # ignore cache
    uv run python fetch.py --refresh --only prices,dividends   # weekly partial refresh

One request per dataset per stock (date range does not change the cost), so
statements are fetched from STATEMENTS_START: 5 years of P/E history needs
TTM EPS going back 5 years plus 3 quarters, more than the plan's 3 years.
"""

from __future__ import annotations

import argparse
import json
import logging
import time
from datetime import date
from pathlib import Path

import yaml

from sources.ex_rights import fetch_months
from sources.exchange import fetch_ex_dividend_preview
from sources.finmind import FinMindClient, FinMindError
from transform.dividends import zero_cash_dates

ROOT = Path(__file__).resolve().parent.parent
UNIVERSE = ROOT / "config" / "universe.yaml"
ETF_UNIVERSE = ROOT / "config" / "etfs.yaml"
REPORT = Path(__file__).resolve().parent / ".cache" / "fetch_report.json"

PRICES_START = "2021-01-01"
STATEMENTS_START = "2020-01-01"
EVENTS_START = "2020-01-01"

# Benchmarks for the DCA backtest; not part of the universe (no health check)
BENCHMARKS = {"0050": "元大台灣50"}
# Market index for the market overview page
MARKET_INDEX = "TAIEX"

log = logging.getLogger("fetch")


def load_universe() -> list[dict]:
    return yaml.safe_load(UNIVERSE.read_text(encoding="utf-8"))["stocks"]


def load_etfs() -> list[dict]:
    return yaml.safe_load(ETF_UNIVERSE.read_text(encoding="utf-8"))["etfs"] if ETF_UNIVERSE.exists() else []


def summarize(rows: list[dict]) -> dict:
    dates = sorted({r["date"] for r in rows})
    return {"rows": len(rows), "first": dates[0] if dates else None, "last": dates[-1] if dates else None}


ALL_JOBS = ("prices", "valuation", "income", "balance", "cash_flow", "reductions", "dividends", "institutional")


def fetch_stock(client: FinMindClient, code: str, refresh: bool, only: set[str] | None = None) -> dict:
    jobs = {
        "prices": lambda: client.prices(code, PRICES_START, refresh=refresh),
        "valuation": lambda: client.valuation(code, PRICES_START, refresh=refresh),
        "income": lambda: client.income_statements(code, STATEMENTS_START, refresh=refresh),
        "balance": lambda: client.balance_sheets(code, STATEMENTS_START, refresh=refresh),
        "cash_flow": lambda: client.cash_flows(code, STATEMENTS_START, refresh=refresh),
        "reductions": lambda: client.capital_reductions(code, EVENTS_START, refresh=refresh),
        "dividends": lambda: client.dividends(code, EVENTS_START, refresh=refresh),
        # five years of institutional net buy for the K-line foreign pane; fetched once (chips.py
        # keeps the recent days current), so it is never part of a weekly --refresh
        "institutional": lambda: client.institutional(code, PRICES_START, refresh=refresh and only is not None and "institutional" in only),
    }
    result = {}
    for name, job in jobs.items():
        if only and name not in only:
            continue
        try:
            result[name] = summarize(job())
        except FinMindError as exc:
            log.error("%s %s: %s", code, name, exc)
            result[name] = {"error": str(exc)}
    return result


def fill_dividend_gaps(client: FinMindClient, codes: list[str]) -> None:
    """Fetch the TWSE ex-dividend results of months where a cached FinMind row has no amount."""
    today = date.today().isoformat()
    ex_dates = set()
    for code in codes:
        try:
            ex_dates.update(zero_cash_dates(client.dividends(code, EVENTS_START), today))
        except FinMindError as exc:
            log.error("%s dividends: %s", code, exc)
    log.info("dividend rows without an amount on %d ex-dates; TWT49U months fetched: %d",
             len(ex_dates), fetch_months(sorted(ex_dates)))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--only", help=f"comma-separated subset of {','.join(ALL_JOBS)}")
    args = parser.parse_args()
    only = set(args.only.split(",")) if args.only else None
    if only and not only <= set(ALL_JOBS):
        parser.error(f"--only must be a subset of {ALL_JOBS}")

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    client = FinMindClient()
    log.info("token=%s, min interval %.1f s", "yes" if client.token else "anonymous", client.min_interval_s)

    stocks = [s for s in load_universe() if not args.codes or s["code"] in args.codes]
    report = {"run_date": date.today().isoformat(), "stocks": {}}
    report["splits"] = summarize(client.splits(EVENTS_START, refresh=args.refresh))

    report["ex_dividend_preview"] = len(fetch_ex_dividend_preview())
    for code in BENCHMARKS if not only or {"prices", "dividends"} & only else []:
        try:
            report.setdefault("benchmarks", {})[code] = {
                "prices": summarize(client.prices(code, PRICES_START, refresh=args.refresh)),
                "dividends": summarize(client.dividends(code, EVENTS_START, refresh=args.refresh)),
            }
        except FinMindError as exc:
            log.error("benchmark %s: %s", code, exc)

    for etf in load_etfs() if not args.codes and (not only or {"prices", "dividends"} & only) else []:
        try:
            report.setdefault("etfs", {})[etf["code"]] = {
                "prices": summarize(client.prices(etf["code"], PRICES_START, refresh=args.refresh)),
                "dividends": summarize(client.dividends(etf["code"], EVENTS_START, refresh=args.refresh)),
            }
        except FinMindError as exc:
            log.error("etf %s: %s", etf["code"], exc)

    try:
        report["market_index"] = {
            "prices": summarize(client.prices(MARKET_INDEX, PRICES_START, refresh=args.refresh)),
            "total_return": summarize(client.total_return_index(MARKET_INDEX, PRICES_START, refresh=args.refresh)),
        }
    except FinMindError as exc:
        log.error("market index: %s", exc)

    t0 = time.monotonic()
    for i, stock in enumerate(stocks, 1):
        report["stocks"][stock["code"]] = fetch_stock(client, stock["code"], args.refresh, only)
        log.info("[%d/%d] %s %s done (%.0f min elapsed)", i, len(stocks), stock["code"], stock["name"], (time.monotonic() - t0) / 60)
        REPORT.parent.mkdir(parents=True, exist_ok=True)
        REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")

    if not only or "dividends" in only:
        fill_dividend_gaps(client, [s["code"] for s in stocks] + list(BENCHMARKS) + [e["code"] for e in load_etfs()])

    failed = {c: [k for k, v in r.items() if "error" in v] for c, r in report["stocks"].items()}
    failed = {c: ks for c, ks in failed.items() if ks}
    log.info("finished: %d stocks, %d with errors %s", len(stocks), len(failed), failed)


if __name__ == "__main__":
    main()
