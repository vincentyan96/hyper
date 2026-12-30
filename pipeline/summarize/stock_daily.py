"""One short AI summary per stock and trading day, shared by every reader (AI1 持股 AI 助理).

The input is only what the site already shows for the stock (facts() below). Which stocks a reader
holds never leaves the phone: the page picks the summaries it needs from daily_brief.json. A summary
that contains a banned word or a number not in its input is sent back once with the reason and then
left out; the page shows the template events instead. Records are cached per stock in
.cache/stock_daily/{code}.json with the hash of their input, so unchanged facts cost nothing."""

from __future__ import annotations

import hashlib
import json
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any

import yaml

from summarize.announcements import CONFIG, PROMPTS, SPEND, _add_spend, _spent_today, banned_terms, numbers_in

log = logging.getLogger("stock_daily")

STORE = Path(__file__).resolve().parent.parent / ".cache" / "stock_daily"
MAX_POINTS = 3
SCHEMA = {
    "type": "object",
    "properties": {"points": {"type": "array", "items": {"type": "string"}}},
    "required": ["points"],
    "additionalProperties": False,
}


def load_config() -> dict[str, Any]:
    base = yaml.safe_load(CONFIG.read_text(encoding="utf-8"))
    cfg = {k: base[k] for k in ("model", "price_per_mtok", "daily_budget_usd")} | base["stock_daily"]
    cfg["prompt"] = (PROMPTS / f"{cfg['prompt_version']}.md").read_text(encoding="utf-8")
    cfg["banned_words"] = banned_terms()
    return cfg


def _pct(v: float | None) -> str | None:
    return None if v is None else f"{abs(v) * 100:.1f}%"


def _move(v: float | None) -> str | None:
    return None if v is None else ("上漲 " if v > 0 else "下跌 " if v < 0 else "變動 ") + str(_pct(v))


def facts(doc: dict[str, Any], brief: dict[str, Any], news_days: int = 3) -> dict[str, Any]:
    """What the model may use, from a stock document and its template brief. Pure."""
    as_of = brief["date"] or ""
    technical, valuation = doc.get("technical") or {}, doc.get("valuation") or {}
    returns = technical.get("returns") or {}
    out = {
        "股票": f"{doc['name']}（{doc['code']}）",
        "產業": doc.get("industry"),
        "日期": as_of,
        "當天": brief["price"],
        "近 5 個交易日": _move(returns.get("5")),
        "近 20 個交易日": _move(returns.get("20")),
        "其他事實": [e["text"] for e in brief["events"] if e["kind"] != "news"],
        "財報期別": doc.get("financials_period"),
        "財報健檢": [f"{h['title']}：{h['text']}" for h in doc.get("health") or [] if h.get("text")],
    }
    if valuation.get("available") and valuation.get("percentile") is not None:
        out["估值"] = (f"{valuation['metric_name']} {valuation['current']:.1f} 倍，"
                     f"高於近 {valuation['years']:.0f} 年 {valuation['percentile'] * 100:.0f}% 的交易日")
    recent = [n for n in doc.get("news") or [] if as_of and _days_between(n["date"], as_of) <= news_days]
    return {"facts": {k: v for k, v in out.items() if v},
            "news": [{"日期": n["date"], "重點": n["summary"] or [n["subject"].replace("\n", "")]} for n in recent[:3]]}


def _days_between(a: str, b: str) -> int:
    return (datetime.fromisoformat(b) - datetime.fromisoformat(a)).days


def digest(source: str, cfg: dict[str, Any]) -> str:
    return hashlib.sha256(f"{cfg['prompt_version']}|{cfg['model']}|{source}".encode()).hexdigest()[:16]


def check(points: list[str], source: str, banned: list[str]) -> str | None:
    """None if the summary can be shown, else the reason."""
    if not points:
        return "empty"
    text = "\n".join(points)
    hits = [w for w in banned if w in text]
    if hits:
        return f"banned words: {', '.join(hits)}"
    missing = sorted(numbers_in(text) - numbers_in(source))
    return f"numbers not in source: {', '.join(f'{n:g}' for n in missing)}" if missing else None


def summarize(client: Any, code: str, day: str, source: str, cfg: dict[str, Any]) -> dict[str, Any]:
    system = f"{cfg['prompt']}\n\n禁用字詞（不可出現，請換成其他說法）：{'、'.join(cfg['banned_words'])}"
    messages: list[dict[str, str]] = [{"role": "user", "content": source}]
    cost, reason, points = 0.0, None, []
    for _ in range(cfg["attempts"]):
        r = client.messages.create(
            model=cfg["model"], max_tokens=cfg["max_tokens"], system=system, messages=messages,
            output_config={"effort": cfg["effort"], "format": {"type": "json_schema", "schema": SCHEMA}},
        )
        p = cfg["price_per_mtok"]
        cost += (r.usage.input_tokens * p["input"] + r.usage.output_tokens * p["output"]) / 1e6
        raw = next((b.text for b in r.content if b.type == "text"), "")
        try:
            points = [str(x).strip() for x in json.loads(raw)["points"] if str(x).strip()][:MAX_POINTS]
            reason = check(points, source, cfg["banned_words"])
        except (json.JSONDecodeError, KeyError, TypeError):
            points, reason = [], f"unreadable answer ({r.stop_reason})"
        if reason is None:
            break
        messages = [messages[0], {"role": "assistant", "content": raw or "{}"},
                    {"role": "user", "content": f"檢查未通過（{reason}）。請重寫：換掉禁用字詞，只用資料裡出現的數字。"}]
    return {"code": code, "date": day, "input": digest(source, cfg), "points": points if reason is None else [],
            "status": "ok" if reason is None else "rejected", "reject_reason": reason, "model": cfg["model"],
            "prompt_version": cfg["prompt_version"], "cost": cost, "created_at": datetime.now().isoformat(timespec="seconds")}


def load(code: str, store: Path = STORE) -> dict[str, Any] | None:
    path = store / f"{code}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def save(record: dict[str, Any], store: Path = STORE) -> None:
    store.mkdir(parents=True, exist_ok=True)
    (store / f"{record['code']}.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")


def run(client: Any, items: dict[str, tuple[str, str]], cfg: dict[str, Any], store: Path = STORE, spend: Path = SPEND) -> dict[str, int]:
    """Summarize each stock whose input changed: `items` is {code: (day, source)}. A few calls run at
    a time; it stops at the daily budget shared with the announcement summaries. Returns counts."""
    todo = []
    for code, (day, source) in items.items():
        saved = load(code, store)
        if not saved or saved["input"] != digest(source, cfg):
            todo.append((code, day, source))
    counts = {"todo": len(todo), "ok": 0, "rejected": 0, "error": 0, "skipped_budget": 0}
    size = cfg["parallel"]
    with ThreadPoolExecutor(size) as pool:
        for i in range(0, len(todo), size):
            if _spent_today(spend) >= cfg["daily_budget_usd"]:
                counts["skipped_budget"] = len(todo) - i
                log.warning("daily summary budget reached; %d stocks keep the template", len(todo) - i)
                break
            for job in [pool.submit(summarize, client, *t, cfg) for t in todo[i:i + size]]:
                try:
                    record = job.result()
                except Exception as exc:  # noqa: BLE001 - one stock's failure keeps its template brief
                    log.warning("stock summary failed: %s", exc)
                    counts["error"] += 1
                    continue
                save(record, store)
                _add_spend(spend, record["cost"], 1)
                counts[record["status"]] += 1
                if record["status"] == "rejected":
                    log.info("%s rejected: %s", record["code"], record["reject_reason"])
            if counts["error"] >= size and not counts["ok"]:
                break  # the service is down or the key is wrong
    return counts


def points_for(code: str, day: str | None, store: Path = STORE) -> list[str]:
    """The summary to show with that day's close; empty when there is none for the day."""
    r = load(code, store)
    return r["points"] if r and r["status"] == "ok" and r["date"] == day else []
