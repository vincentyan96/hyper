"""Probe MOPS financial statement HTML endpoints (alternative to the XBRL zip).

- ajax_t163sb04: income statement summary, all companies of a market for one quarter
- ajax_t163sb05: balance sheet summary, same shape
- ajax_t164sb05: cash flow statement for ONE company (no all-company summary found)
"""

import io
import re
import time

import pandas as pd

from _common import post, save_json

BASE = "https://mopsov.twse.com.tw/mops/web"
PAUSE_S = 3.0


def summary(endpoint: str, typek: str, roc_year: int, season: int) -> list[pd.DataFrame]:
    resp = post(f"{BASE}/{endpoint}", data={
        "encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, "isQuery": "Y",
        "TYPEK": typek, "year": roc_year, "season": f"{season:02d}",
    })
    # the page also contains small header/footnote tables; keep the large data tables
    return sorted((t for t in pd.read_html(io.StringIO(resp.text)) if t.shape[0] > 5), key=len, reverse=True)


def cash_flow(co_id: str, roc_year: int, season: int) -> str:
    resp = post(f"{BASE}/ajax_t164sb05", data={
        "encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, "queryName": "co_id",
        "inpuType": "co_id", "TYPEK": "all", "isnew": "false",
        "co_id": co_id, "year": roc_year, "season": f"{season:02d}",
    })
    return resp.text


def main() -> None:
    for endpoint in ("ajax_t163sb04", "ajax_t163sb05"):
        tables = summary(endpoint, "sii", 114, 2)
        print(f"  {endpoint}: {len(tables)} tables, rows={[len(t) for t in tables]}")
        t = tables[0]
        print("    columns:", list(map(str, t.columns))[:12])
        print("    first:", t.iloc[0].tolist()[:12])
        save_json(f"mops_financials/{endpoint}_sii_114Q2", t.astype(str).to_dict("records"))
        time.sleep(PAUSE_S)

    html = cash_flow("2330", 114, 2)
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))
    unit = re.search(r"單位：[^ ]+", text)
    m = re.search(r"營業活動之淨現金流入（流出） ([\d,\-]+) ([\d,\-]+)", text)
    print("  ajax_t164sb05 2330 114Q2 unit:", unit.group(0) if unit else None, "| operating CF (YTD, prior YTD):", m.groups() if m else None)
    save_json("mops_financials/ajax_t164sb05_2330_114Q2", {"unit": unit.group(0) if unit else None, "text_head": text[:3000]})


if __name__ == "__main__":
    main()
