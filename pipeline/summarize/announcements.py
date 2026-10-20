"""AI summaries of material announcements, with the checks of PLAN.md 4.6.

Each announcement is summarized once and cached in .cache/summaries/{id}.json with
the model, prompt version, token counts and cost. A summary is discarded (status
"rejected") when any number in it is not in the original text, or when it contains
a banned word; the page then shows the official subject instead. Checks are pure
functions; the API call takes an injected client so tests run without a key.
"""

from __future__ import annotations

import json
import logging
import re
import unicodedata
from datetime import date, datetime
from pathlib import Path
from typing import Any

import yaml

PIPELINE = Path(__file__).resolve().parent.parent
CONFIG = PIPELINE / "config" / "summary.yaml"
# one banned-word list for the site and the AI checks (web/lib/compliance/banned-terms.json)
BANNED_TERMS = PIPELINE.parent / "web" / "lib" / "compliance" / "banned-terms.json"
REJECT_LOG = PIPELINE / ".cache" / "summaries" / "_rejected.jsonl"
PROMPTS = PIPELINE / "config" / "prompts"
STORE = PIPELINE / ".cache" / "summaries"
SPEND = STORE / "_spend"

log = logging.getLogger("summarize")

FIELDS = ("what", "numbers", "comparison")
SCHEMA = {
    "type": "object",
    "properties": {f: {"type": "string"} for f in FIELDS},
    "required": list(FIELDS),
    "additionalProperties": False,
}
_NUMBER = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")


def load_config() -> dict[str, Any]:
    cfg = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    cfg["prompt"] = (PROMPTS / f"{cfg['prompt_version']}.md").read_text(encoding="utf-8")
    cfg["banned_words"] = banned_terms()
    return cfg


def banned_terms() -> list[str]:
    """Every word an AI text must not contain: the advice list plus the AI-only list."""
    data = json.loads(BANNED_TERMS.read_text(encoding="utf-8"))
    return [*data["advice"], *data["ai_only"]]


# checks ---------------------------------------------------------------------

def numbers_in(text: str) -> set[float]:
    """Numbers written with digits ('1,234.50' -> 1234.5); full-width digits count too."""
    text = unicodedata.normalize("NFKC", text)
    return {float(m.replace(",", "")) for m in _NUMBER.findall(text)}


def check(summary: dict[str, str], original: str, banned: list[str]) -> str | None:
    """None if the summary passes, else the reason it is rejected."""
    text = "\n".join(summary.get(f, "") for f in FIELDS)
    if not summary.get("what", "").strip():
        return "empty"
    hits = [w for w in banned if w in text]
    if hits:
        return f"banned words: {', '.join(hits)}"
    missing = sorted(numbers_in(text) - numbers_in(original))
    if missing:
        return f"numbers not in original: {', '.join(f'{n:g}' for n in missing)}"
    return None


def original_text(a: dict[str, Any]) -> str:
    return f"公司：{a['code']} {a['name']}\n主旨：{a['subject']}\n符合條款：{a['clause']}\n說明：\n{a['body']}"


def lines(summary: dict[str, str]) -> list[str]:
    return [summary[f].strip() for f in FIELDS if summary.get(f, "").strip()]


# API ------------------------------------------------------------------------

def summarize_one(client: Any, a: dict[str, Any], cfg: dict[str, Any]) -> dict[str, Any]:
    """Call the model for one announcement and return the cache record (never raises on content problems)."""
    source = original_text(a)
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
        "id": a["id"],
        "model": cfg["model"],
        "prompt_version": cfg["prompt_version"],
        "input_tokens": usage.input_tokens,
        "output_tokens": usage.output_tokens,
        "cost": (usage.input_tokens * price["input"] + usage.output_tokens * price["output"]) / 1e6,
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "request_id": getattr(response, "_request_id", None),
        "summary": None,
    }
    if response.stop_reason != "end_turn":
        return {**record, "status": "rejected", "reject_reason": f"stop_reason {response.stop_reason}"}
    text = next((b.text for b in response.content if b.type == "text"), "")
    try:
        summary = {f: str(json.loads(text).get(f, "")) for f in FIELDS}
    except (json.JSONDecodeError, AttributeError):
        return {**record, "status": "rejected", "reject_reason": "invalid json"}
    reason = check(summary, source, cfg["banned_words"])
    record["summary"] = summary  # kept for review even when rejected
    return {**record, "status": "rejected" if reason else "ok", "reject_reason": reason}


def load_summary(ann_id: str, store: Path = STORE) -> dict[str, Any] | None:
    path = store / f"{ann_id}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def _spent_today(spend_dir: Path) -> float:
    path = spend_dir / f"{date.today().isoformat()}.json"
    return json.loads(path.read_text(encoding="utf-8"))["cost"] if path.exists() else 0.0


def _add_spend(spend_dir: Path, cost: float, calls: int) -> None:
    spend_dir.mkdir(parents=True, exist_ok=True)
    path = spend_dir / f"{date.today().isoformat()}.json"
    prev = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"cost": 0.0, "calls": 0}
    path.write_text(json.dumps({"cost": prev["cost"] + cost, "calls": prev["calls"] + calls}), encoding="utf-8")


def run(anns: list[dict[str, Any]], cfg: dict[str, Any], client: Any, store: Path = STORE) -> dict[str, int]:
    """Summarize announcements not yet in the store, within the daily budget. Returns counts."""
    import anthropic  # only needed when a client is used

    spend_dir = store / "_spend"
    todo = [a for a in anns if load_summary(a["id"], store) is None][: cfg["max_calls_per_run"]]
    counts = {"todo": len(todo), "ok": 0, "rejected": 0, "error": 0, "skipped_budget": 0}
    store.mkdir(parents=True, exist_ok=True)
    for i, a in enumerate(todo):
        if _spent_today(spend_dir) >= cfg["daily_budget_usd"]:
            counts["skipped_budget"] = len(todo) - i
            log.warning("daily summary budget of US$%.2f reached; %d left for tomorrow", cfg["daily_budget_usd"], len(todo) - i)
            break
        try:
            record = summarize_one(client, a, cfg)
        except anthropic.RateLimitError as exc:
            log.warning("rate limited, stopping this run: %s", exc.message)
            counts["error"] += 1
            break
        except (anthropic.APIStatusError, anthropic.APIConnectionError) as exc:
            log.warning("summary of %s failed: %s", a["id"], exc)
            counts["error"] += 1
            continue
        (store / f"{a['id']}.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        _add_spend(spend_dir, record["cost"], 1)
        counts[record["status"]] += 1
        if record["status"] == "rejected":
            log.info("rejected %s: %s", a["id"], record["reject_reason"])
            # spec 1.3: a rejected text is not shown, and is written to the log for review
            with (store / "_rejected.jsonl").open("a", encoding="utf-8") as f:
                f.write(json.dumps({"id": a["id"], "reason": record["reject_reason"], "summary": record["summary"],
                                    "at": record["created_at"]}, ensure_ascii=False) + "\n")
    return counts
