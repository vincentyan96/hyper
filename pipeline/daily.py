"""Daily refresh (run after the close): market-wide quotes, TAIEX, ex-dividend preview,
the TWSE index and company tables (TAIEX attribution, market valuation), listed-market
margin and institutional totals, and the NDC business cycle signal.

Usage (from pipeline/): uv run python daily.py [--if-new]
Prints the trading date it saved; build.py then appends it to the history.
With --if-new (used by the after-close poll and the evening runs) it exits with code 3 unless
there is something new: both markets' closes for a new day, or the valuation tables (P/E, P/B,
yield) of a day whose closes were saved before those came out.
About 8 requests in total, so it takes seconds instead of the hour a
per-stock FinMind refresh would need.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from collections.abc import Callable
from datetime import date
from pathlib import Path

from chips import update_from_exchange
from fetch import MARKET_INDEX, PRICES_START
from compute.market_valuation import full_market_day
from compute.shares import shares_by_code
from sources import exchange_web
from sources.daily_quotes import fetch_daily_quotes, is_complete, is_priced, latest_saved_date, load_day, saved_dates
from sources.exchange import fetch_ex_dividend_preview
from sources.finmind import FinMindClient
from sources.holidays import fetch_holidays
from sources.ndc import fetch_business_cycle
from sources.twse_market import fetch_companies, fetch_index, fetch_tpex_companies, load_companies

log = logging.getLogger("daily")
NOT_NEW = 3
FUTURES_START = "2025-01-01"  # enough for the 60-day chart and 20-day changes
LONG_START = "2015-06-01"  # 10 years of TAIEX history plus the longest period, for period positions
US_START = "2025-01-01"
US_SYMBOLS = ("^GSPC", "^DJI", "^IXIC", "^SOX", "^VIX")
# full-market P/E and P/B, one row per trading day; history only exists from when this started
MARKET_VALUATION_HISTORY = Path(__file__).resolve().parent / ".cache" / "exchange" / "market_valuation_history.json"


def optional(label: str, step: Callable[[], object]) -> None:
    """Run a secondary source; a failure is logged and the cached copy stays in use."""
    try:
        log.info("%s: %s", label, step())
    except Exception as exc:  # noqa: BLE001 - any failure here must not stop the price update
        log.warning("%s failed, keeping the cached copy: %s", label, exc)
    time.sleep(3)


def record_market_valuation(date: str) -> str:
    """Append the day's TWSE-listed aggregate P/E and P/B to the history file."""
    row = full_market_day(load_day(date), shares_by_code(load_companies(), []))
    if row is None:
        return "not computed (inputs not the same day)"
    history = json.loads(MARKET_VALUATION_HISTORY.read_text(encoding="utf-8")) if MARKET_VALUATION_HISTORY.exists() else {}
    history[row["date"]] = row
    MARKET_VALUATION_HISTORY.write_text(json.dumps(dict(sorted(history.items())), ensure_ascii=False), encoding="utf-8")
    return f"{row['date']} P/E {row['pe']:.2f}, P/B {row['pb']:.2f} ({len(history)} days recorded)"


def fetch_flows(client: FinMindClient, today: date | None = None) -> None:
    """Margin, institutional and futures totals; published later than the close. FinMind has
    institutional data only late in the evening, so today's totals and per-stock rows also come
    straight from the exchange websites (around 15:00-16:30) and are merged into the same caches."""
    day = today or date.today()
    optional("margin totals rows", lambda: len(client.total_margin(PRICES_START, refresh=True)))
    optional("institutional totals rows", lambda: len(client.total_institutional(PRICES_START, refresh=True)))
    optional("institutional totals from TWSE (new rows)", lambda: client.merge_cached(
        "TaiwanStockTotalInstitutionalInvestors", None, PRICES_START,
        exchange_web.fetch_total_institutional(day), ("date", "name")))
    optional("per-stock institutional, margin and foreign holdings from TWSE/TPEx (days stored)", lambda: update_from_exchange(day, saved_dates()))
    optional("TX futures institutional rows", lambda: len(client.futures_institutional(FUTURES_START, refresh=True)))


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("--if-new", action="store_true", help="exit 3 unless a complete new trading day is available")
    parser.add_argument("--flows", action="store_true", help="only re-fetch margin, institutional and futures totals (evening run)")
    args = parser.parse_args()
    if args.flows:
        fetch_flows(FinMindClient())
        return
    prev = latest_saved_date()
    # MI_INDEX is small, so the poll checks it first and stops early on most runs
    index_day = fetch_index()
    # new = a later day, or the same day saved earlier while one market had not published yet
    if args.if_new and (index_day is None or (index_day <= (prev or "") and is_complete(index_day))):
        log.info("no new index day yet (index %s, last saved %s)", index_day, prev)
        sys.exit(NOT_NEW)
    time.sleep(3)
    priced_before = index_day is not None and is_priced(index_day)
    result = fetch_daily_quotes(require_all=args.if_new)
    if args.if_new and (result is None or result[0] != index_day):
        log.info("quote tables not complete for %s yet (last saved %s)", index_day, prev)
        sys.exit(NOT_NEW)
    if args.if_new and priced_before and not is_complete(index_day):
        log.info("closes of %s already saved, valuation tables not published yet", index_day)
        sys.exit(NOT_NEW)
    assert result is not None
    date, n = result
    log.info("daily quotes %s: %d codes; MI_INDEX %s", date, n, index_day)
    time.sleep(3)
    log.info("listed companies: %d", fetch_companies())
    time.sleep(3)
    optional("TPEx companies", fetch_tpex_companies)
    optional("full-market valuation", lambda: record_market_valuation(date))
    optional("NDC business cycle months", fetch_business_cycle)
    optional("ex-dividend preview rows", lambda: len(fetch_ex_dividend_preview()))
    client = FinMindClient()
    close = client.prices(MARKET_INDEX, PRICES_START, refresh=True)
    client.total_return_index(MARKET_INDEX, PRICES_START, refresh=True)
    fetch_flows(client)
    optional("TAIEX long history rows", lambda: len(client.prices(MARKET_INDEX, LONG_START, refresh=True)))
    optional("TPEx index rows", lambda: len(client.prices("TPEx", US_START, refresh=True)))
    for sym in US_SYMBOLS:
        optional(f"{sym} rows", lambda sym=sym: len(client.us_price(sym, US_START, refresh=True)))
    optional("market holidays", fetch_holidays)
    log.info("TAIEX through %s", close[-1]["date"] if close else None)
    print(date)


if __name__ == "__main__":
    main()
