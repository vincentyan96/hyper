"""Pick the home page's headlines for each news category: allowed outlets only, no advice or tip
words, one headline per story, the stories most outlets carry first. Pure functions."""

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


def _bigrams(title: str, stop: tuple[str, ...]) -> set[str]:
    t = title.lower()
    for w in stop:
        t = t.replace(w, " ")
    # pairs do not reach across a removed word or punctuation
    return {part[i : i + 2] for part in _PUNCT.sub(" ", t).split() for i in range(len(part) - 1)}


def similarity(a: str, b: str, stop: Iterable[str] = ()) -> float:
    """Character bigrams in common over those of the shorter headline (overlap coefficient), leaving
    out words every headline of a category shares ("新台幣"). Works for Chinese without word
    splitting; reworded copies of one story share their names and numbers."""
    s = tuple(w.lower() for w in stop)
    x, y = _bigrams(a, s), _bigrams(b, s)
    return len(x & y) / min(len(x), len(y)) if x and y else 0.0


def category(title: str, categories: dict[str, dict[str, Any]]) -> str | None:
    """The first category (in config order) with a keyword in the headline."""
    low = title.lower()
    return next((k for k, c in categories.items() if any(w.lower() in low for w in c["keywords"])), None)


def _hours_before(now: str, hours: int) -> str:
    return (datetime.fromisoformat(now) - timedelta(hours=hours)).isoformat(timespec="minutes")


def pick(items: list[dict[str, Any]], now: str, cfg: dict, banned: Iterable[str]) -> dict[str, list[dict[str, Any]]]:
    """`items`: cached headlines ({title, source, link, published}); `now`: Taipei time
    'YYYY-MM-DDTHH:MM'. Per category at most cfg['count'] headlines: headlines of the last
    fresh_hours first, then up to max_age_hours; within each, the stories carried by the most
    outlets first, then the newest. A story shows its newest headline from an allowed outlet."""
    words = [*banned, *cfg.get("banned_extra", []), *cfg.get("off_topic", [])]
    sources, stop = set(cfg["sources"]), cfg.get("stop_words", ())
    since, fresh = _hours_before(now, cfg["max_age_hours"]), _hours_before(now, cfg["fresh_hours"])
    stories: dict[str, list[dict[str, Any]]] = {k: [] for k in cfg["categories"]}
    rest: dict[str, list[tuple[str, str]]] = {k: [] for k in cfg["categories"]}
    links: set[str] = set()
    for i in sorted(items, key=lambda i: i["published"], reverse=True):
        if not since <= i["published"] <= now or i["link"] in links:
            continue
        links.add(i["link"])
        title = clean_title(i["title"], i["source"])
        key = category(title, cfg["categories"]) if title else None
        if key is None:
            continue
        same = next((s for s in stories[key] if similarity(title, s["title"], stop) >= cfg["similar"]), None)
        if same:
            same["outlets"].add(i["source"])
        elif i["source"] in sources and not any(w in title for w in words):
            stories[key].append({"title": title, "source": i["source"], "link": i["link"],
                                 "published": i["published"], "outlets": {i["source"]}})
        else:
            rest[key].append((title, i["source"]))
    out: dict[str, list[dict[str, Any]]] = {}
    for key in cfg["order"]:
        for s in stories[key]:  # outlets off the list still count towards how widely a story is carried
            s["outlets"] |= {src for title, src in rest[key] if similarity(title, s["title"], stop) >= cfg["similar"]}
        ranked = sorted(stories[key], key=lambda s: (s["published"] >= fresh, len(s["outlets"]), s["published"]), reverse=True)
        out[key] = [{**{k: s[k] for k in ("title", "source", "link", "published")}, "outlets": len(s["outlets"])}
                    for s in ranked[: cfg["count"]]]
    return out
