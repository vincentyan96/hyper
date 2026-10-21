"""Pick the home page's AI-related headlines: allowed outlets only, no advice or tip words,
newest first, and one headline per story (stage 6). Pure functions."""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any, Iterable

_SPACE = re.compile(r"[\s　]+")
_PUNCT = re.compile(r"[^\w]+")


def clean_title(title: str, source: str) -> str:
    """Google News appends " - {outlet}"; outlets often add their section too ("｜股市")."""
    t = title.strip()
    if source and t.endswith(f" - {source}"):
        t = t[: -len(source) - 3]
    t = re.split(r"\s*[|｜]\s*", t)[0]
    t = re.sub(r"\s*-\s*[^\s-]{1,4}$", "", t)  # trailing section such as "- 國際"
    return _SPACE.sub(" ", t).strip(" -")


def _bigrams(title: str, stop: frozenset[str]) -> set[str]:
    t = _PUNCT.sub("", title.lower())
    return {t[i : i + 2] for i in range(len(t) - 1)} - stop


def similarity(a: str, b: str, stop: Iterable[str] = ()) -> float:
    """Character bigrams in common over those of the shorter headline (overlap coefficient), leaving
    out bigrams every headline in the feed shares ("ai", "美股"). Works for Chinese without word
    splitting; reworded copies of one story share their names and numbers."""
    s = frozenset(w.lower() for w in stop)
    x, y = _bigrams(a, s), _bigrams(b, s)
    return len(x & y) / min(len(x), len(y)) if x and y else 0.0


def is_ai(title: str, keywords: Iterable[str]) -> bool:
    low = title.lower()
    return any(k.lower() in low for k in keywords)


def pick(items: list[dict[str, Any]], market: str, now: str, cfg: dict, banned: Iterable[str]) -> list[dict[str, Any]]:
    """`items`: cached headlines ({market, title, source, link, published}); `now`: Taipei time
    'YYYY-MM-DDTHH:MM'. Returns at most cfg['count'] headlines, newest first, one per story."""
    words = [*banned, *cfg.get("banned_extra", []), *cfg.get("off_topic", [])]
    sources = set(cfg["sources"])
    since = (datetime.fromisoformat(now) - timedelta(hours=cfg["max_age_hours"])).isoformat(timespec="minutes")
    out: list[dict[str, Any]] = []
    links: set[str] = set()
    for i in sorted(items, key=lambda i: i["published"], reverse=True):
        if i["market"] != market or i["source"] not in sources or not since <= i["published"] <= now:
            continue
        title = clean_title(i["title"], i["source"])
        if not title or i["link"] in links or not is_ai(title, cfg["keywords"]):
            continue
        if any(w in title for w in words):
            continue
        if any(similarity(title, o["title"], cfg.get("stop_bigrams", ())) >= cfg["similar"] for o in out):
            continue
        links.add(i["link"])
        out.append({"title": title, "source": i["source"], "link": i["link"], "published": i["published"]})
        if len(out) == cfg["count"]:
            break
    return out
