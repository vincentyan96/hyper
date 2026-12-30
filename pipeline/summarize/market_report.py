"""Optional AI analysis of the daily market report (spec 5.2, stage 7). The template report from
compute/market_report.py is the fallback. `analyze` writes analysis sections from the template facts
and recent news headlines; a section is kept only when it passes the number check and the
banned-word check (spec 1.3), and the template stays when too few pass. Rejections are logged.
`rewrite` is the earlier sentence-by-sentence rewrite (prompt v1), kept for comparison.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any

from summarize.announcements import PIPELINE, banned_terms, check, numbers_in

log = logging.getLogger("report")
PROMPT_VERSION = "market_report_v1"
ANALYSIS_PROMPT = "market_report_v2"
# analysis sections: (key, group); titles are copy report.analysis.{key}
ANALYSIS = [("tw_trend", "tw"), ("tw_reasons", "tw"), ("tw_balance", "tw"), ("tw_outlook", "tw"),
            ("gl_trend", "global"), ("gl_reasons", "global"), ("gl_balance", "global"), ("gl_outlook", "global")]
# below this many passing sections the template report is shown instead
MIN_SECTIONS = 6
REJECT_LOG = PIPELINE / ".cache" / "reports" / "_rejected.jsonl"


def rewrite(report: dict[str, Any], client: Any, model: str, max_tokens: int = 4000) -> dict[str, Any]:
    """Return the report with AI-rewritten sections where they pass the checks; source per section."""
    facts = {s["key"]: "\n".join(s["lines"]) for s in report["sections"]}
    prompt = (PIPELINE / "config" / "prompts" / f"{PROMPT_VERSION}.md").read_text(encoding="utf-8")
    schema = {"type": "object", "properties": {k: {"type": "string"} for k in facts}, "required": list(facts), "additionalProperties": False}
    response = client.messages.create(
        model=model, max_tokens=max_tokens, system=prompt,
        messages=[{"role": "user", "content": json.dumps(facts, ensure_ascii=False)}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema}},
    )
    if response.stop_reason != "end_turn":
        log.warning("report rewrite stopped: %s", response.stop_reason)
        return report
    text = next((b.text for b in response.content if b.type == "text"), "{}")
    out = json.loads(text)
    banned = banned_terms()
    sections = []
    for s in report["sections"]:
        new = out.get(s["key"], "")
        reason = check({"what": new, "numbers": "", "comparison": ""}, facts[s["key"]], banned)
        if reason is None and numbers_in(new) <= numbers_in(facts[s["key"]]):
            sections.append({**s, "text": new, "source": "ai"})
        else:
            REJECT_LOG.parent.mkdir(parents=True, exist_ok=True)
            with REJECT_LOG.open("a", encoding="utf-8") as f:
                f.write(json.dumps({"section": s["key"], "reason": reason, "text": new, "at": datetime.now().isoformat(timespec="seconds")}, ensure_ascii=False) + "\n")
            sections.append(s)
    return {**report, "sections": sections, "model": model, "prompt_version": PROMPT_VERSION}


def _log_reject(section: str, reason: str | None, text: str) -> None:
    REJECT_LOG.parent.mkdir(parents=True, exist_ok=True)
    with REJECT_LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps({"section": section, "reason": reason, "text": text, "at": datetime.now().isoformat(timespec="seconds")},
                           ensure_ascii=False) + "\n")


def check_section(text: str, source: str, banned: list[str]) -> str | None:
    """None if an analysis section passes: not empty, no banned word, every number in the source."""
    reason = check({"what": text, "numbers": "", "comparison": ""}, source, banned)
    if reason is None and not numbers_in(text) <= numbers_in(source):
        return "numbers not in source"
    return reason


def analyze(report: dict[str, Any], headlines: dict[str, list[dict[str, Any]]], client: Any, model: str, copy: dict,
            max_tokens: int = 6000) -> dict[str, Any]:
    """The report with analysis sections when at least MIN_SECTIONS pass the checks, else unchanged.
    `headlines`: home-page news per category ({title, source, ...}); only titles are passed on."""
    facts = {s["key"]: "\n".join(s["lines"]) for s in report["sections"]}
    titles = {m: [h["title"] for h in items] for m, items in headlines.items() if isinstance(items, list)}
    source = "\n".join([*facts.values(), *(t for ts in titles.values() for t in ts)])
    prompt = (PIPELINE / "config" / "prompts" / f"{ANALYSIS_PROMPT}.md").read_text(encoding="utf-8")
    keys = [k for k, _ in ANALYSIS]
    schema = {"type": "object", "properties": {k: {"type": "string"} for k in keys}, "required": keys, "additionalProperties": False}
    response = client.messages.create(
        model=model, max_tokens=max_tokens, system=prompt,
        messages=[{"role": "user", "content": json.dumps({"facts": facts, "headlines": titles}, ensure_ascii=False)}],
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": schema}},
    )
    if response.stop_reason != "end_turn":
        log.warning("report analysis stopped: %s", response.stop_reason)
        return report
    out = json.loads(next((b.text for b in response.content if b.type == "text"), "{}"))
    banned = banned_terms()
    c = copy["report"]
    sections = []
    for key, group in ANALYSIS:
        text = str(out.get(key, "")).strip()
        reason = check_section(text, source, banned)
        if reason is None:
            sections.append({"key": key, "group": c["groups"][group], "title": c["analysis"][key], "lines": [], "text": text,
                             "source": "ai", "scenario": key.endswith("_outlook")})
        else:
            _log_reject(key, reason, text)
    if len(sections) < MIN_SECTIONS:
        log.warning("report analysis: only %d of %d sections passed, keeping the template", len(sections), len(ANALYSIS))
        return report
    return {**report, "sections": sections, "kind": "analysis", "model": model, "prompt_version": ANALYSIS_PROMPT}
