"""Probe MOPS quarterly XBRL bulk zip (all companies, one zip per quarter).

Usage:
    python probes/mops_xbrl.py download 2025Q2      # ~110 MB into ../cache/
    python probes/mops_xbrl.py extract  2025Q2 2330 1101 6488

The zip holds one inline-XBRL .html per company, named
tifrs-fr{1|2}-m{1|2}-{industry}-{cr|ir|er}-{code}-{YYYYQn}.html
(m1/m2 and cr/ir meanings to be confirmed; see docs/data-sources.md).
"""

import json
import re
import sys
import zipfile
from pathlib import Path

from _common import SAMPLES_DIR, get

CACHE_DIR = Path(__file__).resolve().parent.parent / "cache"
URL = "https://mopsov.twse.com.tw/server-java/FileDownLoad?step=9&fileName=tifrs-{q}.zip&filePath=/home/html/nas/ifrs/{y}/"

# schema column -> candidate IFRS tags (first match wins)
FIELDS = {
    "revenue": ["ifrs-full:Revenue", "tifrs-bsci-ci:OperatingRevenue"],
    "gross_profit": ["ifrs-full:GrossProfit", "tifrs-bsci-ci:GrossProfitLossFromOperations"],
    "operating_income": ["ifrs-full:ProfitLossFromOperatingActivities", "tifrs-bsci-ci:NetOperatingIncomeLoss"],
    "net_income": ["ifrs-full:ProfitLoss"],
    "net_income_parent": ["ifrs-full:ProfitLossAttributableToOwnersOfParent"],
    "eps": ["ifrs-full:BasicEarningsLossPerShare"],
    "operating_cash_flow": ["ifrs-full:CashFlowsFromUsedInOperatingActivities"],
    "capex": ["ifrs-full:PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities"],
    "total_assets": ["ifrs-full:Assets"],
    "total_liabilities": ["ifrs-full:Liabilities"],
    "current_assets": ["ifrs-full:CurrentAssets"],
    "current_liabilities": ["ifrs-full:CurrentLiabilities"],
}

TAG_RE = re.compile(r"<ix:nonFraction([^>]*)>(.*?)</ix:nonFraction>", re.S)
ATTR_RE = re.compile(r'(\w+)="([^"]*)"')


def download(quarter: str) -> Path:
    CACHE_DIR.mkdir(exist_ok=True)
    path = CACHE_DIR / f"tifrs-{quarter}.zip"
    if not path.exists():
        resp = get(URL.format(q=quarter, y=quarter[:4]), timeout=600)
        resp.raise_for_status()
        path.write_bytes(resp.content)
    return path


def parse_facts(html: str) -> list[dict]:
    facts = []
    for attrs_raw, text in TAG_RE.findall(html):
        attrs = dict(ATTR_RE.findall(attrs_raw))
        raw = re.sub(r"<[^>]+>", "", text).strip().replace(",", "")
        if not raw or raw == "-":
            continue
        value = float(raw) * 10 ** int(attrs.get("scale", "0"))
        if attrs.get("sign") == "-":
            value = -value
        facts.append({"name": attrs.get("name"), "context": attrs.get("contextRef"), "value": value})
    return facts


def extract(quarter: str, codes: list[str]) -> None:
    zf = zipfile.ZipFile(download(quarter))
    names = zf.namelist()
    for code in codes:
        files = [n for n in names if f"-{code}-{quarter}" in n]
        print(f"{code}: {files}")
        if not files:
            continue
        # prefer consolidated (m1) when both exist
        fname = sorted(files)[0]
        facts = parse_facts(zf.read(fname).decode("utf-8", "replace"))
        out = {"file": fname, "fields": {}}
        for col, tags in FIELDS.items():
            for tag in tags:
                hits = [f for f in facts if f["name"] == tag and "_" not in f["context"]]
                if hits:
                    # keep one value per context, e.g. single quarter vs year-to-date
                    out["fields"][col] = {"tag": tag, "by_context": {h["context"]: h["value"] for h in hits}}
                    break
            else:
                out["fields"][col] = None
        for col, v in out["fields"].items():
            print(f"  {col:20s} {v}")
        dest = SAMPLES_DIR / "mops_xbrl" / f"{code}-{quarter}.json"
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    cmd, quarter, *rest = sys.argv[1:]
    if cmd == "download":
        print(download(quarter))
    else:
        extract(quarter, rest)
