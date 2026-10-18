"""Probe TPEx website (www.tpex.org.tw/www/zh-tw) JSON endpoints for historical backfill.

Endpoint names were found from the `action:"..."` value in each report page
(e.g. /zh-tw/announce/market/etf-split/reference.html -> bulletin/etfSplitRslt).
Dates use YYYY/MM/DD.
"""

import time

import httpx

from _common import get, save_json

BASE = "https://www.tpex.org.tw/www/zh-tw"
PAUSE_S = 3.0
RANGE = "startDate=2021/01/01&endDate=2026/10/17"

PROBES = {
    # Whole market close for one date
    "dailyQuotes_20211001": f"{BASE}/afterTrading/dailyQuotes?date=2021/10/01&type=EW&response=json",
    # Per-stock monthly daily prices (6488 = GlobalWafers)
    "tradingStock_6488_202110": f"{BASE}/afterTrading/tradingStock?code=6488&date=2021/10/01&response=json",
    # Whole market PE / yield / PB for one date
    "peQryDate_20211001": f"{BASE}/afterTrading/peQryDate?date=2021/10/01&response=json",
    # Ex-rights / ex-dividend results
    "exDailyQ_202507": f"{BASE}/bulletin/exDailyQ?startDate=2025/07/01&endDate=2025/07/31&response=json",
    # Capital reduction resumption reference price
    "revivt_2021_2026": f"{BASE}/bulletin/revivt?{RANGE}&response=json",
    # Par value change resumption reference price
    "pvChgRslt_2021_2026": f"{BASE}/bulletin/pvChgRslt?{RANGE}&response=json",
    # ETF split / reverse split resumption reference price
    "etfSplitRslt_2021_2026": f"{BASE}/bulletin/etfSplitRslt?{RANGE}&response=json",
    "etfRvsRslt_2021_2026": f"{BASE}/bulletin/etfRvsRslt?{RANGE}&response=json",
    # Trading calendar
    "tradingDate_2021": f"{BASE}/bulletin/tradingDate?year=2021&response=json",
}


def main() -> None:
    for name, url in PROBES.items():
        try:
            resp = get(url)
            data = resp.json()
        except (httpx.HTTPError, ValueError) as exc:
            print("  failed:", type(exc).__name__)
            time.sleep(PAUSE_S)
            continue
        print("  stat:", data.get("stat"), "| keys:", list(data.keys()))
        tables = data.get("tables") or []
        for t in tables:
            print("  table:", t.get("title"), "| rows:", len(t.get("data", [])), "| totalCount:", t.get("totalCount"))
            print("    fields:", t.get("fields"))
            for row in t.get("data", [])[:2]:
                print("    row:", row)
        compact = dict(data)
        compact["tables"] = [
            {**t, "total_rows": len(t.get("data", [])), "data": t.get("data", [])[:5]} for t in tables
        ]
        save_json(f"tpex_history/{name}", compact)
        time.sleep(PAUSE_S)


if __name__ == "__main__":
    main()
