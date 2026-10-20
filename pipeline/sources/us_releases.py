"""US government press releases for the home page (spec 6.4): Federal Reserve monetary policy
releases and BLS CPI / Employment Situation / PPI releases.

Works of the US federal government are in the public domain; only the title, link and our own
one-line description are shown. Saved to .cache/us_releases.json, merged by link.
"""

from __future__ import annotations

import json
import logging
import time
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

import httpx

from compute.us_news import describe, to_taipei

log = logging.getLogger(__name__)
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "us_releases.json"
FEEDS = {
    "fed": "https://www.federalreserve.gov/feeds/press_monetary.xml",
    "cpi": "https://www.bls.gov/feed/cpi.rss",
    "empsit": "https://www.bls.gov/feed/empsit.rss",
    "ppi": "https://www.bls.gov/feed/ppi.rss",
}
# BLS refuses requests without a user agent that identifies the client and how to reach it
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; HYPER data pipeline; +https://hyper-self.vercel.app)"}
ATOM = "{http://www.w3.org/2005/Atom}"


def parse_rss(xml: str) -> list[dict[str, str]]:
    """Federal Reserve RSS 2.0."""
    out = []
    for item in ET.fromstring(xml).iter("item"):
        pub = item.findtext("pubDate")
        if not pub:
            continue
        out.append({"title": (item.findtext("title") or "").strip(), "link": (item.findtext("link") or "").strip(),
                    "content": "", "published": parsedate_to_datetime(pub).isoformat()})
    return out


def parse_atom(xml: str) -> list[dict[str, str]]:
    """BLS Atom feeds."""
    out = []
    for e in ET.fromstring(xml).iter(f"{ATOM}entry"):
        link = e.find(f"{ATOM}link")
        out.append({"title": (e.findtext(f"{ATOM}title") or "").strip(), "link": link.get("href", "") if link is not None else "",
                    "content": (e.findtext(f"{ATOM}content") or "").strip(), "published": e.findtext(f"{ATOM}published") or ""})
    return [i for i in out if i["published"]]


def fetch_us_releases(copy: dict, timeout_s: float = 30.0) -> int:
    """Fetch every feed and merge into the cache; returns the number of new releases."""
    saved: dict[str, Any] = {i["link"]: i for i in json.loads(CACHE.read_text(encoding="utf-8"))} if CACHE.exists() else {}
    new = 0
    with httpx.Client(timeout=timeout_s, headers=HEADERS, follow_redirects=True) as client:
        for n, (feed, url) in enumerate(FEEDS.items()):
            if n:
                time.sleep(3)
            for attempt in range(3):
                try:
                    resp = client.get(url)
                    resp.raise_for_status()
                    break
                except httpx.HTTPError as exc:
                    log.warning("%s attempt %d: %s", feed, attempt + 1, exc)
                    time.sleep(3)
            else:
                continue
            for i in (parse_rss if feed == "fed" else parse_atom)(resp.text):
                if not i["link"] or i["link"] in saved:
                    continue
                saved[i["link"]] = {"feed": feed, "source": copy["us_news"]["sources"]["fed" if feed == "fed" else "bls"],
                                    "title": i["title"], "link": i["link"], "published": to_taipei(i["published"]),
                                    "summary": describe(feed, i["title"], i["content"], copy)}
                new += 1
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(sorted(saved.values(), key=lambda i: i["published"]), ensure_ascii=False), encoding="utf-8")
    return new


def load_us_releases() -> list[dict[str, Any]]:
    return json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else []
