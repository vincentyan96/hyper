"""AI-related news headlines from Google News RSS for the home page (stage 6).

Only the headline, outlet, time and link are kept and shown. Saved to .cache/ai_news.json,
merged by link; selection and de-duplication are in compute/ai_news.py.
"""

from __future__ import annotations

import json
import logging
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from compute.us_news import to_taipei

log = logging.getLogger(__name__)
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "ai_news.json"
# when a feed was last fetched successfully; shown on the home page as "updated at"
FETCHED_AT = CACHE.with_name("ai_news_fetched_at.txt")
URL = "https://news.google.com/rss/search?q={q}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; HYPER data pipeline; +https://hyper-self.vercel.app)"}
KEEP_DAYS = 7


def parse_rss(xml: str, market: str) -> list[dict[str, str]]:
    out = []
    for item in ET.fromstring(xml).iter("item"):
        pub, link = item.findtext("pubDate"), (item.findtext("link") or "").strip()
        if not pub or not link:
            continue
        out.append({"market": market, "title": (item.findtext("title") or "").strip(),
                    "source": (item.findtext("source") or "").strip(), "link": link,
                    "published": to_taipei(parsedate_to_datetime(pub).isoformat())})
    return out


def fetch_ai_news(cfg: dict, timeout_s: float = 30.0) -> int:
    """Fetch each feed in news.yaml and merge into the cache; returns the number of new items."""
    saved: dict[str, Any] = {i["link"]: i for i in load_ai_news()}
    new = 0
    fetched = False
    with httpx.Client(timeout=timeout_s, headers=HEADERS, follow_redirects=True) as client:
        for n, (market, feed) in enumerate(cfg["feeds"].items()):
            if n:
                time.sleep(3)
            for attempt in range(3):
                try:
                    resp = client.get(URL.format(q=quote(feed["query"])))
                    resp.raise_for_status()
                    break
                except httpx.HTTPError as exc:
                    log.warning("google news %s attempt %d: %s", market, attempt + 1, exc)
                    time.sleep(3)
            else:
                continue
            fetched = True
            for i in parse_rss(resp.text, market):
                if i["link"] not in saved:
                    saved[i["link"]] = i
                    new += 1
    newest = max((i["published"] for i in saved.values()), default="")
    cutoff = _days_before(newest, KEEP_DAYS)
    kept = sorted((i for i in saved.values() if i["published"] >= cutoff), key=lambda i: i["published"], reverse=True)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(kept, ensure_ascii=False), encoding="utf-8")
    if fetched:
        FETCHED_AT.write_text(datetime.now().isoformat(timespec="minutes"), encoding="utf-8")
    return new


def _days_before(iso: str, days: int) -> str:
    if not iso:
        return ""
    return (datetime.fromisoformat(iso) - timedelta(days=days)).isoformat(timespec="minutes")


def ai_news_fetched_at() -> str | None:
    if FETCHED_AT.exists():
        return FETCHED_AT.read_text(encoding="utf-8").strip()
    # caches written before the marker existed
    if CACHE.exists():
        return datetime.fromtimestamp(CACHE.stat().st_mtime).isoformat(timespec="minutes")
    return None


def load_ai_news() -> list[dict[str, Any]]:
    return json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else []
