"""Choose the next stocks for config/universe.yaml: the largest companies by market value.

Usage (from pipeline/): uv run python -m tools.expand_universe 600

Keeps every stock already covered and adds listed and OTC companies, largest first, until the total is
reached. They go to config/universe_pending.yaml: backfill.py fetches their history, and only then are
they moved into universe.yaml. Market value = latest saved close x common shares.
"""

from __future__ import annotations

import sys
from datetime import date
from pathlib import Path
from typing import Any

import httpx
import yaml

ROOT = Path(__file__).resolve().parent.parent.parent
UNIVERSE = ROOT / "config" / "universe.yaml"
PENDING = ROOT / "config" / "universe_pending.yaml"
FINANCIAL_INDUSTRY = "金融保險業"
# the OTC table names the financial industry differently
INDUSTRY_NAMES = {"金融業": FINANCIAL_INDUSTRY}
# monthly revenue tables: the only official source with the industry names universe.yaml uses
SOURCES = {"twse": "https://openapi.twse.com.tw/v1/opendata/t187ap05_L", "tpex": "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O"}


def choose(companies: dict[str, dict[str, Any]], covered: set[str], total: int) -> list[dict[str, Any]]:
    """The largest companies not covered yet, as many as are missing to `total`; those without a
    market value or an industry are left out."""
    rest = [c for code, c in companies.items() if code not in covered and c["value"] > 0 and c["industry"]]
    rest.sort(key=lambda c: (-c["value"], c["code"]))
    return rest[: max(0, total - len(covered))]


def main() -> None:
    from build import load_overlay
    from compute.shares import shares_by_code
    from sources.twse_market import load_companies, load_tpex_companies

    total = int(sys.argv[1])
    shares = shares_by_code(load_companies(), load_tpex_companies())
    quotes = load_overlay()
    companies = {}
    for market, url in SOURCES.items():
        for r in httpx.get(url, timeout=60, follow_redirects=True).raise_for_status().json():
            code = r["公司代號"].strip()
            close = ((quotes.get(code) or [{}])[-1]).get("close") or 0
            companies[code] = {"code": code, "name": r["公司名稱"].strip().rstrip("*"), "market": market,
                               "industry": INDUSTRY_NAMES.get(r["產業別"].strip(), r["產業別"].strip()), "value": close * shares.get(code, 0)}
    covered = {s["code"] for s in yaml.safe_load(UNIVERSE.read_text(encoding="utf-8"))["stocks"]}
    chosen = choose(companies, covered, total)
    stocks = [{"code": c["code"], "name": c["name"], "index": None, "market": c["market"], "industry": c["industry"],
               "is_financial": c["industry"] == FINANCIAL_INDUSTRY} for c in chosen]
    doc = {"source": f"市值最大的上市櫃公司，補到 {total} 檔", "as_of": date.today().isoformat(), "stocks": stocks}
    PENDING.write_text("# Waiting for their history (pipeline/backfill.py); written by pipeline/tools/expand_universe.py\n"
                       + yaml.safe_dump(doc, allow_unicode=True, sort_keys=False), encoding="utf-8")
    print(f"{len(companies)} companies, {len(covered)} covered, {len(stocks)} chosen; "
          f"smallest market value {chosen[-1]['value'] / 1e8:.0f} 億" if chosen else "nothing to add")


if __name__ == "__main__":
    main()
