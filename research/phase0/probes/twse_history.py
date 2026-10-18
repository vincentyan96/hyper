"""Probe TWSE website (www.twse.com.tw/rwd) endpoints used for historical backfill.

These are not part of the OpenAPI; they are the JSON endpoints behind the
public report pages. Requests are spaced out to stay polite.
"""

import time

import httpx

from _common import get, save_json

BASE = "https://www.twse.com.tw/rwd/zh"
PAUSE_S = 3.0

PROBES = {
    # NOTE: a full-year TWT49U range timed out (>30 s); one month returns in ~1 s.
    # Per-stock monthly daily prices (2330 = TSMC, 5 years back)
    "STOCK_DAY_2330_202110": f"{BASE}/afterTrading/STOCK_DAY?date=20211001&stockNo=2330&response=json",
    # Whole market close for one date (backfill by date instead of by stock)
    "MI_INDEX_ALLBUT0999_20211001": f"{BASE}/afterTrading/MI_INDEX?date=20211001&type=ALLBUT0999&response=json",
    # Whole market PE / yield / PB for one date
    "BWIBBU_d_20211001": f"{BASE}/afterTrading/BWIBBU_d?date=20211001&selectType=ALL&response=json",
    # Ex-rights / ex-dividend results over a range
    "TWT49U_202507": f"{BASE}/exRight/TWT49U?startDate=20250701&endDate=20250731&response=json",
    # Capital reduction resumption list
    "TWTAUU_2021_2026": f"{BASE}/reducation/TWTAUU?startDate=20210101&endDate=20261017&response=json",
    # Capital reduction preview: has ratio + cash refund, but only upcoming events (date params ignored)
    "TWTAVU_upcoming": f"{BASE}/reducation/TWTAVU?response=json",
    # Par value change (stock split) resumption list
    "TWTB8U_2021_2026": f"{BASE}/change/TWTB8U?startDate=20210101&endDate=20261017&response=json",
    # ETF split / reverse split resumption list (0050 split is here, not in TWTB8U)
    "TWTCAU_2021_2026": f"{BASE}/split/TWTCAU?startDate=20210101&endDate=20261017&response=json",
    # Holiday schedule for a past year
    "holidaySchedule_2021": f"{BASE}/holidaySchedule/holidaySchedule?date=20210101&response=json",
}


def main() -> None:
    for name, url in PROBES.items():
        try:
            resp = get(url)
        except httpx.HTTPError as exc:
            print("  request failed:", type(exc).__name__)
            time.sleep(PAUSE_S)
            continue
        try:
            data = resp.json()
        except ValueError:
            print("  non-JSON:", resp.text[:300])
            time.sleep(PAUSE_S)
            continue
        print("  stat:", data.get("stat"), "| keys:", list(data.keys()))
        if "fields" in data:
            print("  fields:", data["fields"])
            print("  rows:", len(data.get("data", [])), "first:", (data.get("data") or [None])[0])
        for t in data.get("tables", []) or []:
            print("  table:", t.get("title"), "| rows:", len(t.get("data", [])))
            print("    fields:", t.get("fields"))
            if t.get("data"):
                print("    first:", t["data"][0])
        # keep data compact: truncate every list of rows
        compact = dict(data)
        if "data" in compact:
            compact["total_rows"] = len(compact["data"])
            compact["data"] = compact["data"][:5]
        if "tables" in compact:
            compact["tables"] = [
                {**t, "total_rows": len(t.get("data", [])), "data": t.get("data", [])[:5]}
                for t in compact["tables"]
            ]
        save_json(f"twse_history/{name}", compact)
        time.sleep(PAUSE_S)


if __name__ == "__main__":
    main()
