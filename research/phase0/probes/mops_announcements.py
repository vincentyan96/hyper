"""Probe MOPS material announcements (重大訊息).

- Real-time list: ajax_t05sr01_1 step=0 (the page itself auto-refreshes every 180 s)
- Detail (full body): same endpoint, step=1 with the hidden fields from the row's button
- Per-company history: ajax_t05st01 by co_id + year (for Phase 3 test set)
"""

import re
import time
from datetime import datetime

from bs4 import BeautifulSoup

from _common import post, save_json

BASE = "https://mopsov.twse.com.tw/mops/web"
PAUSE_S = 3.0
BUTTON_RE = re.compile(
    r"SEQ_NO\.value='(\d+)'.*?SPOKE_TIME\.value='(\d+)'.*?SPOKE_DATE\.value='(\d+)'"
    r".*?COMPANY_ID\.value='([^']+)'.*?skey\.value='([^']+)'"
)


def realtime_list() -> list[dict]:
    resp = post(f"{BASE}/ajax_t05sr01_1", data={"encodeURIComponent": 1, "step": 0, "firstin": 1, "off": 1, "TYPEK": "all"})
    soup = BeautifulSoup(resp.text, "lxml")
    rows = []
    for tr in soup.select("table.hasBorder tr")[1:]:
        tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
        m = BUTTON_RE.search(str(tr))
        if len(tds) >= 5 and m:
            seq, spoke_time, spoke_date, co_id, skey = m.groups()
            rows.append({
                "code": tds[0], "name": tds[1], "date": tds[2], "time": tds[3], "title": tds[4],
                "seq_no": seq, "spoke_time": spoke_time, "spoke_date": spoke_date, "co_id": co_id, "skey": skey,
            })
    return rows


def detail(row: dict) -> str:
    resp = post(f"{BASE}/ajax_t05sr01_1", data={
        "TYPEK": "all", "step": 1, "firstin": "true", "skey": row["skey"],
        "COMPANY_ID": row["co_id"], "SPOKE_DATE": row["spoke_date"],
        "SPOKE_TIME": row["spoke_time"], "SEQ_NO": row["seq_no"],
    })
    return BeautifulSoup(resp.text, "lxml").get_text("\n", strip=True)


def company_history(co_id: str, roc_year: int) -> list[list[str]]:
    resp = post(f"{BASE}/ajax_t05st01", data={
        "encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, "keyword4": "", "code1": "",
        "TYPEK2": "", "checkbtn": "", "queryName": "co_id", "inpuType": "co_id", "TYPEK": "all",
        "co_id": co_id, "year": roc_year, "month": "", "b_date": "", "e_date": "",
    })
    soup = BeautifulSoup(resp.text, "lxml")
    return [[td.get_text(" ", strip=True) for td in tr.find_all("td")] for tr in soup.select("table.hasBorder tr")[1:]]


def main() -> None:
    fetched_at = datetime.now().isoformat(timespec="seconds")
    rows = realtime_list()
    print(f"  realtime rows={len(rows)} (fetched_at={fetched_at})")
    for r in rows[:3]:
        print("   ", r["code"], r["date"], r["time"], r["title"][:40])
    save_json("mops_announcements/realtime_list", {"fetched_at": fetched_at, "rows": rows})

    if rows:
        time.sleep(PAUSE_S)
        body = detail(rows[0])
        print("  detail chars:", len(body))
        print("   ", body[:300].replace("\n", " | "))
        save_json("mops_announcements/detail_first", {"row": rows[0], "body": body})

    time.sleep(PAUSE_S)
    hist = company_history("2330", 113)
    print(f"  2330 history 113 rows={len(hist)}; first={hist[:1]}")
    save_json("mops_announcements/history_2330_113", hist)


if __name__ == "__main__":
    main()
