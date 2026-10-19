"""Daily refresh (run after the close): market-wide quotes, TAIEX, ex-dividend preview,
and the TWSE index and company tables for the TAIEX change attribution.

Usage (from pipeline/): uv run python daily.py [--if-new]
Prints the trading date it saved; build.py then appends it to the history.
With --if-new (used by the after-close poll) it exits with code 3 and saves
nothing unless the OpenAPI has a complete trading day newer than the last saved one
(all four quote tables and MI_INDEX on that day).
About 8 requests in total, so it takes seconds instead of the hour a
per-stock FinMind refresh would need.
"""

from __future__ import annotations

import argparse
import logging
import sys
import time

from fetch import MARKET_INDEX, PRICES_START
from sources.daily_quotes import fetch_daily_quotes, latest_saved_date
from sources.exchange import fetch_ex_dividend_preview
from sources.finmind import FinMindClient
from sources.twse_market import fetch_companies, fetch_index

log = logging.getLogger("daily")
NOT_NEW = 3


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("--if-new", action="store_true", help="exit 3 unless a complete new trading day is available")
    args = parser.parse_args()
    prev = latest_saved_date()
    # MI_INDEX is small, so the poll checks it first and stops early on most runs
    index_day = fetch_index()
    if args.if_new and (index_day is None or index_day <= (prev or "")):
        log.info("no new index day yet (index %s, last saved %s)", index_day, prev)
        sys.exit(NOT_NEW)
    time.sleep(3)
    result = fetch_daily_quotes(require_all=args.if_new)
    if args.if_new and (result is None or result[0] != index_day):
        log.info("quote tables not complete for %s yet (last saved %s)", index_day, prev)
        sys.exit(NOT_NEW)
    assert result is not None
    date, n = result
    log.info("daily quotes %s: %d codes; MI_INDEX %s", date, n, index_day)
    time.sleep(3)
    log.info("listed companies: %d", fetch_companies())
    log.info("ex-dividend preview: %d rows", len(fetch_ex_dividend_preview()))
    client = FinMindClient()
    close = client.prices(MARKET_INDEX, PRICES_START, refresh=True)
    client.total_return_index(MARKET_INDEX, PRICES_START, refresh=True)
    log.info("TAIEX through %s", close[-1]["date"] if close else None)
    print(date)


if __name__ == "__main__":
    main()
