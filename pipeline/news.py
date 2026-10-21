"""Fetch material announcements and summarize those of the stocks in the universe.

Usage (from pipeline/): uv run python news.py [--no-fetch]
Runs every day including weekends (the OpenAPI feeds only hold the latest day).
Without ANTHROPIC_API_KEY it only fetches; the pages then show the official subject.
"""

from __future__ import annotations

import argparse
import logging
import os
from datetime import date, datetime, timedelta
from pathlib import Path

import yaml

from fetch import load_universe
from sources.announcements import CACHE_DIR, fetch_announcements, load_announcements
from sources.google_news import fetch_ai_news
from sources.us_releases import fetch_us_releases
from summarize.announcements import load_config, run

log = logging.getLogger("news")
COPY = Path(__file__).resolve().parent / "config" / "copy_zh_tw.yaml"


def load_copy() -> dict:
    return yaml.safe_load(COPY.read_text(encoding="utf-8"))
LAST_RUN = CACHE_DIR / "_last_run.txt"


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-fetch", action="store_true", help="only summarize what is already saved")
    args = parser.parse_args()

    if not args.no_fetch:
        log.info("new announcements saved: %d", fetch_announcements())
        log.info("new US releases saved: %d", fetch_us_releases(load_copy()))
        news_cfg = yaml.safe_load((Path(__file__).parent / "config" / "news.yaml").read_text(encoding="utf-8"))
        log.info("new AI news headlines saved: %d", fetch_ai_news(news_cfg))
        # shown on the home page as "updated at"
        LAST_RUN.parent.mkdir(parents=True, exist_ok=True)
        LAST_RUN.write_text(datetime.now().isoformat(timespec="minutes"), encoding="utf-8")
    cfg = load_config()
    codes = {s["code"] for s in load_universe()}
    since = (date.today() - timedelta(days=cfg["window_days"])).isoformat()
    anns = [a for a in load_announcements(since) if a["code"] in codes]
    log.info("announcements of universe stocks since %s: %d", since, len(anns))
    if not os.environ.get("ANTHROPIC_API_KEY"):
        log.warning("ANTHROPIC_API_KEY not set: no summaries, the official subject is shown")
        return
    import anthropic

    log.info("summaries: %s", run(anns, cfg, anthropic.Anthropic()))


if __name__ == "__main__":
    main()
