"""Generate config/etfs.yaml from TWSE open data.

ETFs are the ones retail investors actually save into: the top of TWSE's
monthly regular-saving (定期定額) account ranking. The tracked index comes from
the fund basic information table. Re-run to refresh; edit the YAML freely.

Usage (from pipeline/): uv run python tools/etf_universe.py
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

import httpx
import yaml

ROOT = Path(__file__).resolve().parents[2]
RANK_URL = "https://openapi.twse.com.tw/v1/ETFReport/ETFRank"
FUND_URL = "https://openapi.twse.com.tw/v1/opendata/t187ap47_L"


def main() -> None:
    with httpx.Client(timeout=60, headers={"User-Agent": "Mozilla/5.0"}) as client:
        rank = client.get(RANK_URL).json()
        funds = {f["基金代號"]: f for f in client.get(FUND_URL).json()}
    etfs = []
    for r in sorted(rank, key=lambda r: int(r["No"])):
        code = r["ETFsSecurityCode"].strip()
        fund = funds.get(code, {})
        etfs.append({
            "code": code,
            "name": r["ETFsName"].strip(),
            "rank": int(r["No"]),
            "saving_accounts": int(r["ETFsNumberofTradingAccounts"]),
            "index": (fund.get("標的指數/追蹤指數名稱") or "").strip() or None,
            "fund_type": (fund.get("基金類型") or "").strip() or None,
        })
    doc = {"source": "臺灣證券交易所 定期定額交易戶數排行（ETF）、基金基本資料彙總表", "as_of": date.today().isoformat(), "etfs": etfs}
    path = ROOT / "config" / "etfs.yaml"
    header = "# ETF universe. Edit freely; regenerate with pipeline/tools/etf_universe.py\n"
    path.write_text(header + yaml.safe_dump(doc, allow_unicode=True, sort_keys=False), encoding="utf-8")
    print(f"wrote {path} ({len(etfs)} ETFs)")


if __name__ == "__main__":
    main()
