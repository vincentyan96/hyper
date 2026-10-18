"""Probe MOPS monthly revenue history pages (one static page per market per month).

URL: /nas/t21/{sii|otc}/t21sc03_{roc_year}_{month}_0.html  (_0 = domestic, _1 = foreign companies)
Encoding is cp950 (Big5). Amounts are in thousand NTD. Tables are split by industry.
"""

import io
import time

import pandas as pd

from _common import get, save_json

BASE = "https://mopsov.twse.com.tw/nas/t21"
PAUSE_S = 3.0


def fetch(market: str, roc_year: int, month: int, foreign: int = 0) -> pd.DataFrame:
    resp = get(f"{BASE}/{market}/t21sc03_{roc_year}_{month}_{foreign}.html")
    html = resp.content.decode("cp950", errors="replace")
    frames = []
    for t in pd.read_html(io.StringIO(html)):
        if t.shape[1] < 10:
            continue
        t.columns = [" ".join(dict.fromkeys(map(str, c))) if isinstance(c, tuple) else str(c) for c in t.columns]
        frames.append(t)
    df = pd.concat(frames, ignore_index=True)
    # drop per-industry subtotal rows
    return df[~df.iloc[:, 0].astype(str).str.contains("合計")]


def main() -> None:
    for market, year, month in [("sii", 110, 9), ("otc", 110, 9), ("sii", 115, 9)]:
        df = fetch(market, year, month)
        print(f"  {market} {year}/{month}: rows={len(df)}")
        print("    columns:", list(df.columns))
        print("    first:", df.iloc[0].tolist())
        save_json(f"mops_revenue/{market}_{year}_{month}", df.astype(str).to_dict("records"))
        time.sleep(PAUSE_S)


if __name__ == "__main__":
    main()
