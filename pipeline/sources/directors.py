"""Monthly director and supervisor holdings of every listed company (董監事持股餘額明細).

TWSE OpenAPI t187ap11_L and TPEx mopsfin_t187ap11_O, one request each. Each row is one insider
under one title; a company that sits on the board is listed again as 大股東, and a person can be
listed under several titles, so holdings are summed once per name over the board titles.
Saved per data month in .cache/holders/directors/{YYYY-MM}.json as {code: shares}, so a month
can be compared with the one before (docs/data-sources.md A.13)."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import httpx

URLS = (
    "https://openapi.twse.com.tw/v1/opendata/t187ap11_L",
    "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap11_O",
)
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "holders" / "directors"
# 董事本人, 董事長之法人代表人, 獨立董事本人, 監察人本人 ... (not 大股東, managers or 其他)
BOARD_WORDS = ("董事", "監察人")


def _int(v: Any) -> int:
    try:
        return int(str(v).replace(",", "").strip() or 0)
    except ValueError:
        return 0


def board_holdings(rows: list[dict]) -> tuple[str | None, dict[str, int]]:
    """(data month YYYY-MM, {code: shares held by directors and supervisors}). Pure."""
    seen: dict[str, dict[str, int]] = {}
    month = None
    for r in rows:
        title = str(r.get("職稱", ""))
        if not any(w in title for w in BOARD_WORDS):
            continue
        code = str(r.get("公司代號", "")).strip()
        name = str(r.get("姓名", "")).strip()
        seen.setdefault(code, {})[name] = max(seen.get(code, {}).get(name, 0), _int(r.get("目前持股")))
        ym = str(r.get("資料年月", "")).strip()  # ROC year + month, e.g. 11509
        if len(ym) >= 4 and month is None:
            month = f"{int(ym[:-2]) + 1911}-{ym[-2:]}"
    return month, {code: sum(names.values()) for code, names in seen.items()}


def fetch_directors(client: httpx.Client | None = None, pause_s: float = 3.0) -> str | None:
    """Fetch both lists and save the month's snapshot; returns the data month."""
    own = client is None
    client = client or httpx.Client(timeout=60, headers={"User-Agent": "Mozilla/5.0"})
    rows: list[dict] = []
    try:
        for i, url in enumerate(URLS):
            if i:
                time.sleep(pause_s)
            r = client.get(url)
            r.raise_for_status()
            rows += r.json()
    finally:
        if own:
            client.close()
    month, holdings = board_holdings(rows)
    if month and holdings:
        CACHE.mkdir(parents=True, exist_ok=True)
        (CACHE / f"{month}.json").write_text(json.dumps(holdings, ensure_ascii=False), encoding="utf-8")
    return month


def load_directors() -> tuple[tuple[str, dict[str, int]] | None, tuple[str, dict[str, int]] | None]:
    """(latest month, previous month) snapshots as (YYYY-MM, {code: shares}), None when missing."""
    files = sorted(CACHE.glob("*.json"))
    snap = [(f.stem, json.loads(f.read_text(encoding="utf-8"))) for f in files[-2:]]
    latest = snap[-1] if snap else None
    previous = snap[-2] if len(snap) > 1 else None
    return latest, previous
