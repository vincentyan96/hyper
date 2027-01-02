"""FinMind API client with retry, timeout, rate limiting and a local file cache.

Free tier facts (docs/data-sources.md A.2):
- 300 requests/hour anonymous, 600/hour with FINMIND_TOKEN
- most datasets require data_id; TaiwanStockSplitPrice works market-wide
- amounts are NTD; income statement is single-quarter, cash flow is year-to-date
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

log = logging.getLogger(__name__)

API_URL = "https://api.finmindtrade.com/api/v4/data"
DEFAULT_CACHE_DIR = Path(__file__).resolve().parent.parent / ".cache" / "finmind"

HOURLY_LIMIT_ANONYMOUS = 300
HOURLY_LIMIT_TOKEN = 600
# FinMind answers 402 when the hourly quota is used up
QUOTA_EXCEEDED_STATUS = 402
# the quota is counted over an hour: waiting longer than that means something else is wrong
MAX_QUOTA_WAITS = 15


class FinMindError(RuntimeError):
    pass


@dataclass
class FinMindClient:
    token: str | None = field(default_factory=lambda: os.environ.get("FINMIND_TOKEN") or None)
    cache_dir: Path = DEFAULT_CACHE_DIR
    timeout_s: float = 60.0
    max_retries: int = 5
    quota_wait_s: float = 300.0
    # cache only: never call the API (used by build.py)
    offline: bool = False
    # requests an hour to stay under; None = the plan's limit
    hourly_limit: int | None = None
    _last_request_at: float = 0.0
    _client: httpx.Client | None = None

    @property
    def min_interval_s(self) -> float:
        limit = self.hourly_limit or (HOURLY_LIMIT_TOKEN if self.token else HOURLY_LIMIT_ANONYMOUS)
        # 5% margin under the hourly quota
        return 3600 / limit * 1.05

    def fetch(
        self,
        dataset: str,
        data_id: str | None = None,
        start_date: str | None = None,
        end_date: str | None = None,
        *,
        refresh: bool = False,
        keep: bool = True,
        cache_only: bool = False,
    ) -> list[dict[str, Any]]:
        """Return rows for one query, from cache unless `refresh` is set; `keep=False` skips writing the cache;
        `cache_only=True` returns [] instead of requesting when the query is not cached."""
        params = {"dataset": dataset}
        if data_id:
            params["data_id"] = data_id
        if start_date:
            params["start_date"] = start_date
        if end_date:
            params["end_date"] = end_date

        path = self._cache_path(params)
        if path.exists() and not refresh:
            return json.loads(path.read_text(encoding="utf-8"))["data"]

        if cache_only:
            return []
        if self.offline:
            raise FinMindError(f"{params}: not in cache (offline mode)")
        rows = self._request(params)
        if not keep:
            return rows
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {"params": params, "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "data": rows}
        path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return rows

    def merge_cached(self, dataset: str, data_id: str | None, start_date: str, rows: list[dict[str, Any]],
                     key: tuple[str, ...]) -> int:
        """Merge rows from another source (the exchange websites) into a cached query, replacing rows
        with the same key; returns how many were new. The query must already be cached."""
        params = {"dataset": dataset, **({"data_id": data_id} if data_id else {}), "start_date": start_date}
        path = self._cache_path(params)
        if not path.exists() or not rows:
            return 0
        payload = json.loads(path.read_text(encoding="utf-8"))
        merged = {tuple(r.get(k) for k in key): r for r in payload["data"]}
        new = sum(tuple(r.get(k) for k in key) not in merged for r in rows)
        merged.update({tuple(r.get(k) for k in key): r for r in rows})
        payload["data"] = sorted(merged.values(), key=lambda r: tuple(str(r.get(k)) for k in key))
        path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return new

    # dataset helpers --------------------------------------------------------

    def prices(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        return self.fetch("TaiwanStockPrice", code, start, end, **kw)

    def valuation(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        return self.fetch("TaiwanStockPER", code, start, end, **kw)

    def income_statements(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        return self.fetch("TaiwanStockFinancialStatements", code, start, end, **kw)

    def balance_sheets(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        return self.fetch("TaiwanStockBalanceSheet", code, start, end, **kw)

    def cash_flows(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        return self.fetch("TaiwanStockCashFlowsStatement", code, start, end, **kw)

    def splits(self, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Market-wide; includes par value changes and ETF splits."""
        return self.fetch("TaiwanStockSplitPrice", None, start, end, **kw)

    def dividends(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Dividend policy rows; stock dividends need share-basis adjustment."""
        return self.fetch("TaiwanStockDividend", code, start, end, **kw)

    def total_return_index(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Index level including reinvested dividends (e.g. TAIEX)."""
        return self.fetch("TaiwanStockTotalReturnIndex", code, start, end, **kw)

    def capital_reductions(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        return self.fetch("TaiwanStockCapitalReductionReferencePrice", code, start, end, **kw)

    def total_margin(self, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Listed-market margin totals: MarginPurchase / ShortSale (lots) and MarginPurchaseMoney (NTD)."""
        return self.fetch("TaiwanStockTotalMarginPurchaseShortSale", None, start, end, **kw)

    def us_price(self, symbol: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """US index or stock daily prices, e.g. ^GSPC, ^VIX (fields: date, Close, ...)."""
        return self.fetch("USStockPrice", symbol, start, end, **kw)

    def futures_institutional(self, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """TAIEX futures (TX) trades and open interest by institutional investor type, in contracts."""
        return self.fetch("TaiwanFuturesInstitutionalInvestors", "TX", start, end, **kw)

    def total_institutional(self, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Market-wide institutional buy / sell value (NTD) by investor type, e.g. Foreign_Investor."""
        return self.fetch("TaiwanStockTotalInstitutionalInvestors", None, start, end, **kw)

    def institutional(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Per-stock institutional buy / sell in shares, one row per investor type per day."""
        return self.fetch("TaiwanStockInstitutionalInvestorsBuySell", code, start, end, **kw)

    def margin(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Per-stock margin purchase and short sale balances and limits, in lots."""
        return self.fetch("TaiwanStockMarginPurchaseShortSale", code, start, end, **kw)

    def shareholding(self, code: str, start: str, end: str | None = None, **kw: Any) -> list[dict]:
        """Per-stock foreign holdings: ForeignInvestmentShares, ForeignInvestmentSharesRatio (%),
        NumberOfSharesIssued, one row per trading day."""
        return self.fetch("TaiwanStockShareholding", code, start, end, **kw)

    # internals --------------------------------------------------------------

    def _cache_path(self, params: dict[str, str]) -> Path:
        key = "&".join(f"{k}={v}" for k, v in sorted(params.items()))
        digest = hashlib.sha1(key.encode()).hexdigest()[:12]
        name = f"{params.get('data_id', 'all')}_{params.get('start_date', '')}_{params.get('end_date', '')}_{digest}.json"
        return self.cache_dir / params["dataset"] / name

    def _throttle(self) -> None:
        wait = self._last_request_at + self.min_interval_s - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        self._last_request_at = time.monotonic()

    def _http(self) -> httpx.Client:
        if self._client is None:
            headers = {"Authorization": f"Bearer {self.token}"} if self.token else {}
            self._client = httpx.Client(timeout=self.timeout_s, headers=headers)
        return self._client

    def _request(self, params: dict[str, str]) -> list[dict[str, Any]]:
        backoff = 5.0
        quota_waits = 0
        attempt = 0
        while attempt < self.max_retries:
            attempt += 1
            self._throttle()
            try:
                resp = self._http().get(API_URL, params=params)
            except httpx.HTTPError as exc:
                log.warning("FinMind %s attempt %d failed: %s", params, attempt, exc)
                time.sleep(backoff)
                backoff *= 2
                continue

            if resp.status_code == QUOTA_EXCEEDED_STATUS:
                # not a failure of this request: another job may be using the same hourly quota
                quota_waits += 1
                if quota_waits > MAX_QUOTA_WAITS:
                    break
                attempt -= 1
                log.warning("FinMind quota exceeded; waiting %.0f s", self.quota_wait_s)
                time.sleep(self.quota_wait_s)
                continue
            if resp.status_code >= 500:
                log.warning("FinMind HTTP %d for %s (attempt %d)", resp.status_code, params, attempt)
                time.sleep(backoff)
                backoff *= 2
                continue

            body = resp.json()
            if body.get("status") != 200:
                # e.g. 400 "Your level is free" — not retryable
                raise FinMindError(f"{params}: status={body.get('status')} msg={body.get('msg')!r}")
            return body.get("data", [])

        raise FinMindError(f"{params}: giving up after {self.max_retries} attempts")
