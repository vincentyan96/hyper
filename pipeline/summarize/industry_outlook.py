"""Statements on the company's industry and competition from its annual report, for the stock page's
產業面 tab (產業生命週期 and 競爭護城河).

The operations chapter (營運概況) from 產業概況 on is sent once per report file. The model sorts what
the report says into fixed topics, each with a verbatim quote. A statement is kept only when its
quote is found in the source, every number it writes is in the source and it has no banned word; the
stage (導入期 ... 衰退期) is kept only when the report itself states it in the quoted sentence.
Records are cached per report file in records/industry_outlook/{code}.json with model, prompt
version, tokens and cost."""

from __future__ import annotations

import json
import re
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Any

import yaml

from summarize.announcements import CONFIG, PROMPTS, SPEND, _add_spend, banned_terms, numbers_in

STORE = Path(__file__).resolve().parent.parent / "records" / "industry_outlook"
START_AT = ("產業概況", "產業之現況")
MAX_CHARS = 24000
TOPICS = ("supply_chain", "pricing", "customers", "market_share", "demand", "technology", "substitutes", "competitors")
STAGES = ("導入期", "成長期", "成熟期", "衰退期")
NOT_STATED = "未提及"
PER_TOPIC = 2
TEXT_MAX, QUOTE_MIN, QUOTE_MAX = 60, 6, 120

SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "topic": {"type": "string", "enum": list(TOPICS)},
                    "text": {"type": "string"},
                    "quote": {"type": "string"},
                },
                "required": ["topic", "text", "quote"],
                "additionalProperties": False,
            },
        },
        "stage": {
            "type": "object",
            "properties": {"value": {"type": "string", "enum": [*STAGES, NOT_STATED]}, "quote": {"type": "string"}},
            "required": ["value", "quote"],
            "additionalProperties": False,
        },
    },
    "required": ["items", "stage"],
    "additionalProperties": False,
}


def excerpt(operations: str) -> str | None:
    """The chapter from 產業概況 on (from the start when the heading is not found), capped."""
    if len(operations.strip()) < 1000:
        return None  # an unreadable chapter
    starts = [i for i in (operations.find(k) for k in START_AT) if i >= 0]
    start = min(starts) if starts else 0
    return operations[start: start + MAX_CHARS]


def _flat(text: str) -> str:
    """For quote matching: full-width to half-width, no whitespace or punctuation differences."""
    text = unicodedata.normalize("NFKC", text)
    return re.sub(r"[\s，,。．.、；;：:「」『』（）()]", "", text)


def check_item(item: dict[str, str], source_flat: str, source_numbers: set[float], banned: list[str]) -> str | None:
    """None if the statement can be shown, else the reason it is dropped."""
    text, quote = item["text"], item["quote"]
    if not text or len(text) > TEXT_MAX:
        return "empty or long text"
    q = _flat(quote)
    if not QUOTE_MIN <= len(q) <= QUOTE_MAX or q not in source_flat:
        return "quote not in source"
    hits = [w for w in banned if w in text]
    if hits:
        return f"banned words: {', '.join(hits)}"
    missing = sorted(numbers_in(text) - source_numbers)
    if missing:
        return f"numbers not in source: {', '.join(f'{n:g}' for n in missing)}"
    return None


def check(raw: dict[str, Any], source: str, banned: list[str]) -> dict[str, Any]:
    """Kept statements (at most PER_TOPIC per topic), the dropped ones with reasons, and the stage."""
    flat, nums = _flat(source), numbers_in(source)
    kept: list[dict[str, str]] = []
    dropped: list[dict[str, str]] = []
    count: dict[str, int] = {}
    for it in raw.get("items", []):
        item = {k: str(it.get(k, "")).strip() for k in ("topic", "text", "quote")}
        if item["topic"] not in TOPICS:
            continue
        reason = check_item(item, flat, nums, banned)
        if reason is None and count.get(item["topic"], 0) >= PER_TOPIC:
            reason = "too many for topic"
        if reason:
            dropped.append({**item, "reason": reason})
            continue
        count[item["topic"]] = count.get(item["topic"], 0) + 1
        kept.append(item)
    st = raw.get("stage") or {}
    value, quote = str(st.get("value", NOT_STATED)), str(st.get("quote", "")).strip()
    # a stage counts only when the quoted sentence is in the report and names that stage
    if value not in STAGES or value not in quote or _flat(quote) not in flat:
        value, quote = NOT_STATED, ""
    return {"items": kept, "dropped": dropped, "stage": {"value": value, "quote": quote}}


def load_config() -> dict[str, Any]:
    base = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    cfg = {"model": base["model"], "price_per_mtok": base["price_per_mtok"], **base["industry_outlook"]}
    cfg["prompt"] = (PROMPTS / f"{cfg['prompt_version']}.md").read_text(encoding="utf-8")
    cfg["banned_words"] = banned_terms()
    return cfg


def extract(client: Any, code: str, report_file: str, source: str, cfg: dict[str, Any]) -> dict[str, Any]:
    """Call the model once and return the record (status ok when at least one statement is kept)."""
    response = client.messages.create(
        model=cfg["model"],
        max_tokens=cfg["max_tokens"],
        system=cfg["prompt"],
        messages=[{"role": "user", "content": source}],
        output_config={"effort": cfg["effort"], "format": {"type": "json_schema", "schema": SCHEMA}},
    )
    usage = response.usage
    price = cfg["price_per_mtok"]
    record: dict[str, Any] = {
        "code": code,
        "source_file": report_file,
        "model": cfg["model"],
        "prompt_version": cfg["prompt_version"],
        "input_tokens": usage.input_tokens,
        "output_tokens": usage.output_tokens,
        "cost": (usage.input_tokens * price["input"] + usage.output_tokens * price["output"]) / 1e6,
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "result": None,
    }
    _add_spend(SPEND, record["cost"], 1)
    if response.stop_reason != "end_turn":
        return {**record, "status": "rejected", "reject_reason": f"stop_reason {response.stop_reason}"}
    raw = next((b.text for b in response.content if b.type == "text"), "")
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return {**record, "status": "rejected", "reject_reason": "invalid json"}
    result = check(parsed, source, cfg["banned_words"])
    ok = bool(result["items"]) or result["stage"]["value"] != NOT_STATED
    return {**record, "result": result, "status": "ok" if ok else "rejected",
            "reject_reason": None if ok else "no statement passed the checks"}


def load(code: str, store: Path = STORE) -> dict[str, Any] | None:
    path = store / f"{code}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def save(record: dict[str, Any], store: Path = STORE) -> None:
    store.mkdir(parents=True, exist_ok=True)
    (store / f"{record['code']}.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
