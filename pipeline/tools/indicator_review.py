"""Write the review table for content/indicators.yaml (readability spec article 1).

One row per indicator in the order the ⓘ shows it: what (with its character count), why,
how it is computed, source and update time, and the banned-word check. Re-run after every edit.

Usage (from pipeline/): uv run python tools/indicator_review.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content" / "indicators.yaml"
BANNED = ROOT / "web" / "lib" / "compliance" / "banned-terms.json"
OUT = ROOT / "docs" / "indicator-copy-review.md"
WHAT_MAX = 40


def char_count(text: str) -> int:
    return len(re.sub(r"\s", "", text))


def cell(text: str) -> str:
    return text.replace("|", "／").replace("\n", " ")


def banned_in(texts: list[str], terms: list[str]) -> list[str]:
    return [t for t in terms if any(t in s for s in texts)]


def main() -> None:
    content = yaml.safe_load(CONTENT.read_text(encoding="utf-8"))
    terms = json.loads(BANNED.read_text(encoding="utf-8"))["advice"]
    lines = [
        "# 指標 ⓘ 文案審核表",
        "",
        "> 由 `pipeline/tools/indicator_review.py` 依 `content/indicators.yaml` 產生，請改內容檔後重跑，不要直接改這份表。",
        "> 第 3 段「目前狀態」由資料帶入（數值、狀態徽章、和歷史或同業的比較），第 5 段固定為：",
        f"> 「{content['disclaimer']}」",
        "",
        "| # | 畫面標籤 | 1. 這代表什麼 | 字數 | 2. 為什麼值得看 | 4. 怎麼算 | 來源／更新 | 禁用詞 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    problems = 0
    for i, (key, ind) in enumerate(content["indicators"].items(), 1):
        label = ind["label"] + (f"（{ind['term']}）" if ind.get("term") else "")
        n = char_count(ind["what"])
        found = banned_in([str(v) for v in ind.values()], terms)
        problems += bool(found) + (n > WHAT_MAX)
        lines.append(
            f"| {i} | {cell(label)}<br>`{key}` | {cell(ind['what'])} | {n}{' ⚠️' if n > WHAT_MAX else ''} "
            f"| {cell(ind['why'])} | {cell(ind['calc'])} | {cell(ind['source'])}／{cell(ind['update'])} "
            f"| {'⚠️ ' + '、'.join(found) if found else '通過'} |"
        )
    lines += ["", "## 只收進名詞小辭典的名詞", "", "| 名詞 | 說明 | 字數 |", "|---|---|---|"]
    for ind in content["glossary_extra"].values():
        lines.append(f"| {cell(ind['term'])} | {cell(ind['what'])} | {char_count(ind['what'])} |")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(content['indicators'])} indicators, {problems} problems")


if __name__ == "__main__":
    main()
