"""Daily refresh (run after the close): market-wide quotes, TAIEX, ex-dividend preview.

Usage (from pipeline/): uv run python daily.py
Prints the trading date it saved; build.py then appends it to the history.
About 8 requests in total, so it takes seconds instead of the hour a
per-stock FinMind refresh would need.
"""

from __future__ import annotations

import logging

from fetch import MARKET_INDEX, PRICES_START
from sources.daily_quotes import fetch_daily_quotes
from sources.exchange import fetch_ex_dividend_preview
from sources.finmind import FinMindClient

log = logging.getLogger("daily")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    date, n = fetch_daily_quotes()
    log.info("daily quotes %s: %d codes", date, n)
    log.info("ex-dividend preview: %d rows", len(fetch_ex_dividend_preview()))
    client = FinMindClient()
    close = client.prices(MARKET_INDEX, PRICES_START, refresh=True)
    client.total_return_index(MARKET_INDEX, PRICES_START, refresh=True)
    log.info("TAIEX through %s", close[-1]["date"] if close else None)
    print(date)


if __name__ == "__main__":
    main()
