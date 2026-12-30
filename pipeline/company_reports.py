"""Annual-report summaries for the stock page's 市場定位 and 研發擴產 modules.

Usage (from pipeline/): uv run python company_reports.py [codes...]
       uv run python company_reports.py --mix-only [codes...]   # only the 營業比重 pie, from cached texts
       uv run python company_reports.py --outlook-only [codes...]   # only the 產業面 statements, from cached texts
For each stock: find its newest Chinese annual report on the TWSE document server, download it,
read the letter to shareholders and the operations chapter (OCR where the text layer is broken),
and, when ANTHROPIC_API_KEY is set, summarize them once per report file. Reports come out once a
year (May–June), so a weekly run only works on new files. Downloads are 3 seconds apart; OCR is
about a minute a report.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import time
from datetime import date
from pathlib import Path

import httpx

from fetch import load_universe
from sources.annual_report import PAUSE_S, download, latest_report
from sources.annual_report import CACHE as ANNUAL_DIR
from summarize import company_report, industry_outlook, product_mix
from transform.report_text import chapter_text, opens_chapter

log = logging.getLogger("company_reports")


def text_path(pdf):
    return pdf.with_suffix(".json")


def update_mix(client, code: str, report_file: str, text: dict, cfg: dict) -> str:
    """Extract the revenue mix once per report file; returns the record status or 'skipped'."""
    saved = product_mix.load(code)
    if saved and saved["source_file"] == report_file:
        return "unchanged"
    source = product_mix.excerpt(str(text["operations"]))
    if source is None:
        return "skipped"
    record = product_mix.extract(client, code, report_file, source, cfg)
    product_mix.save(record)
    if record["status"] == "rejected":
        log.info("%s mix rejected: %s", code, record["reject_reason"])
    return record["status"]


def update_outlook(client, code: str, report_file: str, text: dict, cfg: dict) -> str:
    """Extract the 產業面 statements once per report file; returns the record status or 'skipped'."""
    saved = industry_outlook.load(code)
    if saved and saved["source_file"] == report_file:
        return "unchanged"
    source = industry_outlook.excerpt(str(text["operations"]))
    if source is None:
        return "skipped"
    record = industry_outlook.extract(client, code, report_file, source, cfg)
    industry_outlook.save(record)
    if record["status"] == "rejected":
        log.info("%s outlook rejected: %s", code, record["reject_reason"])
    return record["status"]


def from_cache(stocks: list[dict], step, cfg: dict, name: str) -> None:
    """One extraction step alone, for every stock whose report text is already cached."""
    import anthropic
    client = anthropic.Anthropic()
    counts: dict[str, int] = {}
    for s in stocks:
        texts = sorted(Path(ANNUAL_DIR, s["code"]).glob("*.json"))
        if not texts:
            continue
        pdf_name = texts[-1].with_suffix(".pdf").name
        try:
            status = step(client, s["code"], pdf_name, json.loads(texts[-1].read_text(encoding="utf-8")), cfg)
        except Exception as exc:  # one company's failure must not stop the others
            log.error("%s %s: %s", name, s["code"], exc)
            status = "failed"
        counts[status] = counts.get(status, 0) + 1
    log.info("%s finished: %s", name, counts)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    for noisy in ("httpx", "RapidOCR", "pypdfium2"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    parser.add_argument("--mix-only", action="store_true")
    parser.add_argument("--outlook-only", action="store_true")
    args = parser.parse_args()
    stocks = [s for s in load_universe() if not args.codes or s["code"] in args.codes]
    if args.mix_only:
        from_cache(stocks, update_mix, product_mix.load_config(), "mix")
        return
    if args.outlook_only:
        from_cache(stocks, update_outlook, industry_outlook.load_config(), "outlook")
        return
    roc_year = date.today().year - 1911

    client = None
    if os.environ.get("ANTHROPIC_API_KEY"):
        import anthropic
        client = anthropic.Anthropic()
        cfg = company_report.load_config()
        mix_cfg = product_mix.load_config()
        outlook_cfg = industry_outlook.load_config()
    else:
        log.warning("ANTHROPIC_API_KEY not set: reports are downloaded and read, not summarized")

    http = httpx.Client(timeout=90, headers={"User-Agent": "Mozilla/5.0"}, follow_redirects=True)
    counts = {"new": 0, "ok": 0, "rejected": 0, "unchanged": 0, "failed": 0}
    for i, s in enumerate(stocks, 1):
        code = s["code"]
        try:
            report = latest_report(http, code, roc_year)
            time.sleep(PAUSE_S)
            if not report:
                log.info("[%d/%d] %s: no annual report listed", i, len(stocks), code)
                continue
            saved = company_report.load(code)
            mix = product_mix.load(code)
            outlook = industry_outlook.load(code)
            if (saved and saved["source_file"] == report["filename"] and saved["status"] == "ok"
                    and mix and mix["source_file"] == report["filename"]
                    and outlook and outlook["source_file"] == report["filename"]):
                counts["unchanged"] += 1
                continue
            pdf = download(http, code, report["filename"])
            cached = text_path(pdf)
            text = json.loads(cached.read_text(encoding="utf-8")) if cached.exists() else None
            if text is None or not opens_chapter(str(text["operations"])):
                text = chapter_text(str(pdf), log=log)
                if not text:
                    log.warning("[%d/%d] %s: contents page or operations chapter not found", i, len(stocks), code)
                    counts["failed"] += 1
                    continue
                cached.write_text(json.dumps(text, ensure_ascii=False), encoding="utf-8")
                counts["new"] += 1
            log.info("[%d/%d] %s %s: %d chars", i, len(stocks), code, report["filename"], len(text["operations"]))
            if client:
                update_mix(client, code, report["filename"], text, mix_cfg)
                update_outlook(client, code, report["filename"], text, outlook_cfg)
            if client and not (saved and saved["source_file"] == report["filename"] and saved["status"] == "ok"):
                record = company_report.summarize(client, code, s["name"], report["filename"], text, cfg)
                company_report.save(record)
                counts[record["status"]] += 1
                if record["status"] == "rejected":
                    log.info("%s rejected: %s", code, record["reject_reason"])
        except Exception as exc:  # one company's failure must not stop the others
            log.error("[%d/%d] %s: %s", i, len(stocks), code, exc)
            counts["failed"] += 1
            time.sleep(PAUSE_S)
    log.info("finished: %s", counts)


if __name__ == "__main__":
    main()
