"""Daily close and valuation for the whole market from the TWSE / TPEx websites and OpenAPI.

Four requests cover every listed stock and ETF, versus one FinMind request per
stock. Each run saves the trading day it returns as .cache/daily/{date}.json;
build.py appends those days to the FinMind history (docs/data-sources.md A.2).
"""

from __future__ import annotations

import json
import logging
import time
import datetime as dt
from pathlib import Path
from typing import Any

import httpx

from sources import exchange_web
from sources.exchange import roc_to_iso

log = logging.getLogger(__name__)

CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "daily"
URLS = {
    "twse_quotes": "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL",
    "twse_valuation": "https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL",
    "tpex_quotes": "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes",
    "tpex_valuation": "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis",
}
QUOTE_TABLES = ("twse_quotes", "tpex_quotes")


def _num(value: Any) -> float | None:
    """'1,234.5' -> 1234.5; '', '--', '---' -> None."""
    s = str(value or "").replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return None


def normalize(raw: dict[str, list[dict]]) -> dict[str, dict[str, Any]]:
    """Merge the four tables into {code: {date, close, open, high, low, volume, turnover, per, pbr, dividend_yield}}.

    TWSE rows also carry change (vs the reference price), used for the TAIEX attribution.
    A valuation row from another day than the stock's quote is left out: the valuation tables come
    out hours after the quotes, and yesterday's ratios must not be saved as today's.
    """
    out: dict[str, dict[str, Any]] = {}

    def row(code: str, date: str) -> dict[str, Any]:
        return out.setdefault(code.strip(), {"date": date})

    for r in raw.get("twse_quotes", []):
        d = row(r["Code"], roc_to_iso(r["Date"]))
        d.update(close=_num(r.get("ClosingPrice")), open=_num(r.get("OpeningPrice")), high=_num(r.get("HighestPrice")),
                 low=_num(r.get("LowestPrice")), volume=_num(r.get("TradeVolume")), turnover=_num(r.get("TradeValue")),
                 change=_num(r.get("Change")))
    for r in raw.get("tpex_quotes", []):
        d = row(r["SecuritiesCompanyCode"], roc_to_iso(r["Date"]))
        d.update(close=_num(r.get("Close")), open=_num(r.get("Open")), high=_num(r.get("High")),
                 low=_num(r.get("Low")), volume=_num(r.get("TradingShares")), turnover=_num(r.get("TransactionAmount")))
    for r in raw.get("twse_valuation", []):
        d = row(r["Code"], roc_to_iso(r["Date"]))
        if d["date"] != roc_to_iso(r["Date"]):
            continue
        d.update(per=_num(r.get("PEratio")), pbr=_num(r.get("PBratio")), dividend_yield=_num(r.get("DividendYield")))
    for r in raw.get("tpex_valuation", []):
        d = row(r["SecuritiesCompanyCode"], roc_to_iso(r["Date"]))
        if d["date"] != roc_to_iso(r["Date"]):
            continue
        d.update(per=_num(r.get("PriceEarningRatio")), pbr=_num(r.get("PriceBookRatio")), dividend_yield=_num(r.get("YieldRatio")))
    return out


def _get_json(client: httpx.Client, url: str, attempts: int = 3) -> list[dict]:
    """GET with retries: the TPEx quotes table is ~5 MB and can be slow."""
    for attempt in range(1, attempts + 1):
        try:
            resp = client.get(url)
            resp.raise_for_status()
            return resp.json()
        except (httpx.HTTPError, ValueError):
            if attempt == attempts:
                raise
            time.sleep(10 * attempt)
    raise AssertionError("unreachable")


def table_dates(raw: dict[str, list[dict]]) -> dict[str, str | None]:
    """Newest trading day in each of the four tables (they are published at different times after the close)."""
    out: dict[str, str | None] = {}
    for name in URLS:
        dates = [roc_to_iso(r["Date"]) for r in raw.get(name, []) if r.get("Date")]
        out[name] = max(dates) if dates else None
    return out


def saved_dates() -> list[str]:
    """Trading days saved in CACHE_DIR, oldest first."""
    return sorted(p.stem for p in CACHE_DIR.glob("*.json"))


def latest_saved_date() -> str | None:
    """Newest trading day already saved in CACHE_DIR."""
    days = saved_dates()
    return days[-1] if days else None


def _web_tables(day: dt.date, timeout_s: float) -> dict[str, list[dict]] | None:
    """The tables for `day` from the exchange websites, or None until both markets' quotes are out.
    The valuation tables may still be empty: on 2026-12-29 the quotes were out by 15:00 and the
    valuation only after 18:05."""
    try:
        raw = exchange_web.fetch_quote_tables(day, timeout_s)
    except httpx.HTTPError as exc:
        log.warning("exchange websites failed, using the OpenAPI: %s", exc)
        return None
    if not all(raw.values()):
        log.info("websites not complete for %s yet: %s", day, {k: len(v) for k, v in raw.items()})
    return raw if all(raw[name] for name in QUOTE_TABLES) else None


def fetch_daily_quotes(timeout_s: float = 120.0, require_all: bool = False,
                       today: dt.date | None = None) -> tuple[str, int] | None:
    """Fetch the latest trading day; returns (date, number of codes). Re-running a day updates it.

    Today's tables come from the exchange websites as soon as both markets' quotes are published
    (around 14:30-15:00); until then, and on failure, from the OpenAPI, which has a day only the
    next afternoon. The valuation tables follow in the evening and are added to the saved day.

    With require_all, returns None without saving unless both quote tables are on the same day,
    so a poll right after the close never saves a day that is missing one market.
    """
    raw = _web_tables(today or dt.date.today(), timeout_s)
    if raw is None:
        raw = {}
        with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}) as client:
            for name, url in URLS.items():
                raw[name] = _get_json(client, url)
                time.sleep(3)
    dates = table_dates(raw)
    quote_days = {dates[name] for name in QUOTE_TABLES}
    priced = len(quote_days) == 1 and None not in quote_days
    complete = priced and len(set(dates.values())) == 1
    if require_all and not priced:
        return None
    rows = normalize(raw)
    date = max(r["date"] for r in rows.values())
    # TWSE publishes hours after TPEx, so one market can still be on the previous day:
    # merge each row into its own day's file so the lagging market fills in that day later
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    for day in {r["date"] for r in rows.values()}:
        saved = load_day(day)
        for c, r in rows.items():
            if r["date"] == day:  # keep ratios saved earlier when this fetch has quotes only
                saved[c] = {**saved.get(c, {}), **r}
        (CACHE_DIR / f"{day}.json").write_text(json.dumps(saved, ensure_ascii=False), encoding="utf-8")
    rows = load_day(date)
    # a day saved while one market was still on the previous day is partial and gets no marker
    if priced:
        (CACHE_DIR / f"{date}.priced").touch()
    if complete:
        (CACHE_DIR / f"{date}.complete").touch()
    return date, len(rows)


def is_complete(date: str) -> bool:
    """True when the saved day had all four tables (both markets) on that date."""
    return (CACHE_DIR / f"{date}.complete").exists()


def is_priced(date: str) -> bool:
    """True when the saved day has both markets' closes; the valuation tables may still be missing."""
    return (CACHE_DIR / f"{date}.priced").exists() or is_complete(date)


def load_day(date: str) -> dict[str, dict[str, Any]]:
    """One saved trading day, {} if missing."""
    path = CACHE_DIR / f"{date}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def load_overlay() -> dict[str, list[dict[str, Any]]]:
    """{code: [daily rows sorted by date]} from every saved day, valuation gaps filled (fill_valuation)."""
    overlay: dict[str, list[dict[str, Any]]] = {}
    for path in sorted(CACHE_DIR.glob("*.json")):
        for code, r in json.loads(path.read_text(encoding="utf-8")).items():
            overlay.setdefault(code, []).append(r)
    return {code: fill_valuation(rows) for code, rows in overlay.items()}


MAX_MOVE = 0.11  # the daily price limit is 10%; a larger step is a split or a capital reduction


def fill_valuation(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Give a day that has a close but no published ratios yet the ratios at that close: the exchange's
    P/E, P/B and yield are close / EPS, close / book value and dividend / close, so the last published
    EPS, book value and dividend carry over. Such rows have valuation_from = the published day."""
    out: list[dict[str, Any]] = []
    for r in rows:
        prev = out[-1] if out else {}
        if "per" not in r and "per" in prev and r.get("close") and prev.get("close"):
            step = r["close"] / prev["close"]
            if abs(step - 1) <= MAX_MOVE:
                per, pbr, y = prev["per"], prev.get("pbr"), prev.get("dividend_yield")
                r = {**r, "per": per and per * step, "pbr": pbr and pbr * step, "dividend_yield": y and y / step,
                     "valuation_from": prev.get("valuation_from", prev["date"])}
        out.append(r)
    return out


def merge_prices(finmind_rows: list[dict], daily: list[dict]) -> list[dict]:
    """Append daily closes (and open, high, low, volume in shares and turnover in NT$, like FinMind)
    after the last FinMind date, in FinMind's row shape. Without the open the K-line chart would
    leave the day out (kline_payload needs all four prices)."""
    last = max((r["date"] for r in finmind_rows), default="")
    extra = [
        {"date": r["date"], "close": r["close"], **({"Trading_Volume": r["volume"]} if r.get("volume") is not None else {}),
         **({"Trading_money": r["turnover"]} if r.get("turnover") else {}),
         **({"open": r["open"]} if r.get("open") else {}),
         **({"max": r["high"], "min": r["low"]} if r.get("high") and r.get("low") else {})}
        for r in daily if r["date"] > last and r.get("close")
    ]
    return finmind_rows + extra


def merge_valuation(finmind_rows: list[dict], daily: list[dict]) -> list[dict]:
    """Append daily PER / PBR / yield after the last FinMind date. Missing PER (loss) becomes 0 like FinMind."""
    last = max((r["date"] for r in finmind_rows), default="")
    extra = [
        {"date": r["date"], "PER": r.get("per") or 0.0, "PBR": r.get("pbr") or 0.0, "dividend_yield": r.get("dividend_yield") or 0.0}
        for r in daily if r["date"] > last and ("per" in r or "pbr" in r)
    ]
    return finmind_rows + extra
