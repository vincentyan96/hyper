"""AI summaries of a company's annual report for the stock page's 市場定位 and 研發擴產 modules.

Input: the letter to shareholders and the operations chapter (transform/report_text.py). The
model only restates what the report says, as the company's own statements; a summary is
rejected when any number in it is not in the source text or it contains a banned word (the same
checks as summarize/announcements.py). Records are cached per report file in
records/company_reports/{code}.json with model, prompt version, tokens and cost."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

import yaml

from summarize.announcements import CONFIG, PROMPTS, SPEND, _add_spend, banned_terms, numbers_in

STORE = Path(__file__).resolve().parent.parent / "records" / "company_reports"
POSITION = ("business", "products", "market", "ai_role", "advantages", "disadvantages", "transformation")
OUTLOOK = ("rnd", "new_products", "capacity", "plans")


def schema() -> dict[str, Any]:
    def group(fields: tuple[str, ...]) -> dict[str, Any]:
        return {
            "type": "object",
            # structured outputs reject maxItems: the item limit is applied in clean()
            "properties": {f: {"type": "array", "items": {"type": "string"}} for f in fields},
            "required": list(fields),
            "additionalProperties": False,
        }
    return {
        "type": "object",
        "properties": {"position": group(POSITION), "outlook": group(OUTLOOK)},
        "required": ["position", "outlook"],
        "additionalProperties": False,
    }


def load_config() -> dict[str, Any]:
    base = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    cfg = {"model": base["model"], "price_per_mtok": base["price_per_mtok"], **base["company_report"]}
    cfg["prompt"] = (PROMPTS / f"{cfg['prompt_version']}.md").read_text(encoding="utf-8")
    cfg["banned_words"] = banned_terms()
    return cfg


def clean(report: Any, max_items: int) -> dict[str, dict[str, list[str]]]:
    """The model's JSON reduced to the expected fields, lists of non-empty strings."""
    out: dict[str, dict[str, list[str]]] = {}
    for group, fields in (("position", POSITION), ("outlook", OUTLOOK)):
        src = report.get(group) if isinstance(report, dict) else None
        out[group] = {f: [str(x).strip() for x in (src or {}).get(f, []) if str(x).strip()][:max_items] for f in fields}
    return out


def check(report: dict[str, dict[str, list[str]]], source: str, banned: list[str]) -> str | None:
    """None if the summary passes, else the reason it is rejected."""
    text = "\n".join(s for g in report.values() for items in g.values() for s in items)
    if not report["position"]["business"]:
        return "empty"
    hits = [w for w in banned if w in text]
    if hits:
        return f"banned words: {', '.join(hits)}"
    missing = sorted(numbers_in(text) - numbers_in(source))
    if missing:
        return f"numbers not in source: {', '.join(f'{n:g}' for n in missing)}"
    return None


def drop_failing(report: dict[str, dict[str, list[str]]], source: str, banned: list[str]) -> dict[str, dict[str, list[str]]]:
    """The report without the statements that contain a banned word or a number not in the source."""
    known = numbers_in(source)
    return {g: {f: [s for s in items if not any(w in s for w in banned) and numbers_in(s) <= known]
                for f, items in fields.items()} for g, fields in report.items()}


def source_text(name: str, letter: str, operations: str) -> str:
    return f"公司：{name}\n\n【致股東報告書】\n{letter}\n\n【營運概況】\n{operations}"


def summarize(client: Any, code: str, name: str, report_file: str, text: dict[str, Any], cfg: dict[str, Any]) -> dict[str, Any]:
    """The record (status ok or rejected). A summary that fails the checks is sent back with the
    reason, up to cfg["attempts"] calls; what still fails in the last one is left out statement by
    statement, so everything kept has passed the same checks."""
    source = source_text(name, str(text["letter"]), str(text["operations"]))
    messages: list[dict[str, str]] = [{"role": "user", "content": source}]
    system = f"{cfg['prompt']}\n\n禁用字詞（任何句子都不可出現，包含引用原文時，請改寫成其他說法）：{'、'.join(cfg['banned_words'])}"
    record: dict[str, Any] = {}
    cost = 0.0
    for attempt in range(1, cfg["attempts"] + 1):
        record, raw = _call(client, code, report_file, text, source, system, messages, cfg)
        cost += record["cost"]
        reason = record["reject_reason"]
        if record["status"] == "ok" or not record["report"] or reason == "empty":
            break
        if attempt < cfg["attempts"]:
            messages = [messages[0], {"role": "assistant", "content": raw},
                        {"role": "user", "content": f"檢查未通過（{reason}）。請重寫整份 JSON：出現禁用字詞的句子換成其他說法，"
                                                    "原文找不到的數字刪除，其餘內容不變。"}]
        else:
            kept = drop_failing(record["report"], source, cfg["banned_words"])
            left = check(kept, source, cfg["banned_words"])
            record |= {"report": kept, "status": "rejected" if left else "ok", "reject_reason": left, "dropped": reason}
    return {**record, "cost": cost, "calls": attempt}


def _call(client: Any, code: str, report_file: str, text: dict[str, Any], source: str, system: str,
          messages: list[dict[str, str]], cfg: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """One model call: its record and the raw answer."""
    response = client.messages.create(
        model=cfg["model"],
        max_tokens=cfg["max_tokens"],
        system=system,
        messages=messages,
        output_config={"effort": cfg["effort"], "format": {"type": "json_schema", "schema": schema()}},
    )
    usage = response.usage
    price = cfg["price_per_mtok"]
    record: dict[str, Any] = {
        "code": code,
        "source_file": report_file,
        "pages": text.get("pages"),
        "model": cfg["model"],
        "prompt_version": cfg["prompt_version"],
        "input_tokens": usage.input_tokens,
        "output_tokens": usage.output_tokens,
        "cost": (usage.input_tokens * price["input"] + usage.output_tokens * price["output"]) / 1e6,
        "created_at": datetime.now().isoformat(timespec="seconds"),
        "report": None,
    }
    _add_spend(SPEND, record["cost"], 1)
    if response.stop_reason != "end_turn":
        return {**record, "status": "rejected", "reject_reason": f"stop_reason {response.stop_reason}"}, ""
    raw = next((b.text for b in response.content if b.type == "text"), "")
    try:
        report = clean(json.loads(raw), cfg["max_items"])
    except json.JSONDecodeError:
        return {**record, "status": "rejected", "reject_reason": "invalid json"}, raw
    reason = check(report, source, cfg["banned_words"])
    return {**record, "report": report, "status": "rejected" if reason else "ok", "reject_reason": reason}, raw


def load(code: str, store: Path = STORE) -> dict[str, Any] | None:
    path = store / f"{code}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def save(record: dict[str, Any], store: Path = STORE) -> None:
    store.mkdir(parents=True, exist_ok=True)
    (store / f"{record['code']}.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
