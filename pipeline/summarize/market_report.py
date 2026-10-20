"""Optional AI rewrite of the daily market report (spec 5.2). The template report from
compute/market_report.py is the fallback: a section is replaced only when its rewrite passes
the number check and the banned-word check (spec 1.3); rejections are logged.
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
