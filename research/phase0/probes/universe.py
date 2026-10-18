"""Build config/universe.yaml: Taiwan 50 + Mid-Cap 100 constituents.

The index provider pages are not machine-readable, so holdings of the ETFs
that track them are used as a proxy: 0050 (臺灣50) and 0051 (臺灣中型100).
Holdings are embedded in the Yuanta page's window.__NUXT__ payload, which is
evaluated by tools/nuxt_extract.js inside an empty Node vm context.

Market and industry come from the TWSE / TPEx OpenAPI.
"""

import json
import subprocess
import tempfile
from datetime import date
from pathlib import Path

import yaml

from _common import get

ROOT = Path(__file__).resolve().parents[3]
EXTRACTOR = Path(__file__).resolve().parent.parent / "tools" / "nuxt_extract.js"
ETFS = {"0050": "臺灣50", "0051": "臺灣中型100"}
# Both indexes are TWSE-only; add TPEx stocks so OTC handling gets exercised.
EXTRA = {"6488": "環球晶"}
EXTRA_LABEL = "測試用（上櫃）"
# Report formats from docs/data-sources.md; industry name is used because the
# basic-plan universe has no financial statements format field yet.
FINANCIAL_INDUSTRY = "金融保險業"


def holdings(etf: str) -> dict[str, str]:
    html = get(f"https://www.yuantaetfs.com/product/detail/{etf}/ratio").text
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "page.html"
        page.write_text(html, encoding="utf-8")
        out = subprocess.run(["node", str(EXTRACTOR), str(page)], capture_output=True, text=True, check=True)
    result: dict[str, str] = {}
    for row in json.loads(out.stdout):
        result.setdefault(row["code"], row["name"].rstrip("*").strip())
    return result


def listed() -> dict[str, dict]:
    """code -> {market, industry} from monthly revenue OpenAPI (has Chinese industry names)."""
    info: dict[str, dict] = {}
    for r in get("https://openapi.twse.com.tw/v1/opendata/t187ap05_L").json():
        info[r["公司代號"]] = {"market": "twse", "industry": r["產業別"]}
    for r in get("https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O").json():
        info[r["公司代號"]] = {"market": "tpex", "industry": r["產業別"]}
    return info


def main() -> None:
    info = listed()
    stocks = []
    for etf, index_name in ETFS.items():
        for code, name in sorted(holdings(etf).items()):
            meta = info.get(code, {})
            stocks.append({
                "code": code,
                "name": name,
                "index": index_name,
                "market": meta.get("market"),
                "industry": meta.get("industry"),
                "is_financial": meta.get("industry") == FINANCIAL_INDUSTRY,
            })
    for code, name in EXTRA.items():
        meta = info.get(code, {})
        stocks.append({
            "code": code,
            "name": name,
            "index": EXTRA_LABEL,
            "market": meta.get("market"),
            "industry": meta.get("industry"),
            "is_financial": meta.get("industry") == FINANCIAL_INDUSTRY,
        })
    missing = [s["code"] for s in stocks if s["market"] is None]
    print(f"stocks={len(stocks)} financial={sum(s['is_financial'] for s in stocks)} missing_meta={missing}")

    doc = {
        "source": "元大投信 0050 / 0051 持股（代表臺灣50、臺灣中型100 成分股）",
        "as_of": date.today().isoformat(),
        "stocks": stocks,
    }
    path = ROOT / "config" / "universe.yaml"
    header = "# Stock universe for the basic app. Edit freely; regenerate with research/phase0/probes/universe.py\n"
    path.write_text(header + yaml.safe_dump(doc, allow_unicode=True, sort_keys=False), encoding="utf-8")
    print("wrote", path)


if __name__ == "__main__":
    main()
