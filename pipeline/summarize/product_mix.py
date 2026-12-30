"""Revenue mix by product from the annual report, for the pie chart in the stock page's 市場定位.

Only the passage around the first 「比重」 in the operations chapter is sent (the 營業比重 table sits
at the start of 業務範圍), so a call is small. The model copies the shares as written; a result is
kept only when every share is a number in that passage, there are at least two items and they add
up to roughly 100% (so a partial or misread table never becomes a chart). Records are cached per
report file in records/product_mix/{code}.json with model, prompt version, tokens and cost."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

import yaml

from summarize.announcements import CONFIG, PROMPTS, SPEND, _add_spend, banned_terms, numbers_in

STORE = Path(__file__).resolve().parent.parent / "records" / "product_mix"
BEFORE, AFTER = 300, 2500  # characters kept around the first 「比重」
MIN_ITEMS, MAX_ITEMS = 2, 8
SUM_RANGE = (90.0, 105.0)  # the listed shares must add up to about the whole

SCHEMA = {
    "type": "object",
    "properties": {
        "year": {"type": "string"},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"name": {"type": "string"}, "share": {"type": "number"}},
                "required": ["name", "share"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["year", "items"],
    "additionalProperties": False,
}


def excerpt(operations: str) -> str | None:
    """The passage around the first 「營業比重」, else the first 「比重」; None when there is neither."""
    i = operations.find("營業比重")
    if i < 0:
        i = operations.find("比重")
    return None if i < 0 else operations[max(0, i - BEFORE): i + AFTER]


def check(mix: dict[str, Any], source: str, banned: list[str]) -> str | None:
    """None if the mix can be drawn, else the reason it is rejected."""
    items = mix["items"]
    if len(items) < MIN_ITEMS:
        return "fewer than two items"
    if any(not (0 < it["share"] <= 100) or not it["name"] for it in items):
        return "share out of range or empty name"
    names = " ".join(it["name"] for it in items)
    hits = [w for w in banned if w in names]
    if hits:
        return f"banned words: {', '.join(hits)}"
    missing = sorted({float(it["share"]) for it in items} - numbers_in(source))
    if missing:
        return f"numbers not in source: {', '.join(f'{n:g}' for n in missing)}"
    total = sum(it["share"] for it in items)
    if not SUM_RANGE[0] <= total <= SUM_RANGE[1]:
        return f"shares add up to {total:g}"
    return None


def clean(raw: Any) -> dict[str, Any]:
    items = raw.get("items", []) if isinstance(raw, dict) else []
    out = []
    for it in items[:MAX_ITEMS]:
        try:
            if float(it["share"]) == 0:
                continue  # a category listed with 0% has no slice (2059, 2337)
            out.append({"name": str(it["name"]).strip(), "share": float(it["share"])})
        except (KeyError, TypeError, ValueError):
            continue
    return {"year": str(raw.get("year", "")).strip() if isinstance(raw, dict) else "", "items": out}


def load_config() -> dict[str, Any]:
    base = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    cfg = {"model": base["model"], "price_per_mtok": base["price_per_mtok"], **base["product_mix"]}
    cfg["prompt"] = (PROMPTS / f"{cfg['prompt_version']}.md").read_text(encoding="utf-8")
    cfg["banned_words"] = banned_terms()
    return cfg


def extract(client: Any, code: str, report_file: str, source: str, cfg: dict[str, Any]) -> dict[str, Any]:
    """Call the model once and return the record (status ok or rejected)."""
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
        "mix": None,
    }
    _add_spend(SPEND, record["cost"], 1)
    if response.stop_reason != "end_turn":
        return {**record, "status": "rejected", "reject_reason": f"stop_reason {response.stop_reason}"}
    raw = next((b.text for b in response.content if b.type == "text"), "")
    try:
        mix = clean(json.loads(raw))
    except json.JSONDecodeError:
        return {**record, "status": "rejected", "reject_reason": "invalid json"}
    if not mix["items"]:
        return {**record, "mix": mix, "status": "rejected", "reject_reason": "no shares in source"}
    reason = check(mix, source, cfg["banned_words"])
    return {**record, "mix": mix, "status": "rejected" if reason else "ok", "reject_reason": reason}


def load(code: str, store: Path = STORE) -> dict[str, Any] | None:
    path = store / f"{code}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def save(record: dict[str, Any], store: Path = STORE) -> None:
    store.mkdir(parents=True, exist_ok=True)
    (store / f"{record['code']}.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
