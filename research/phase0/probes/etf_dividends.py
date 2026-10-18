"""Check ETF distribution completeness: TWSE TWT49U (ex-right results) vs FinMind, for 2025."""

import time

import httpx

from _common import get, save_json

ETFS = ["0050", "0056", "00878", "00929"]


def twse_ex_rights_2025() -> list[list]:
    rows = []
    for m in range(1, 13):
        end = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
        url = f"https://www.twse.com.tw/rwd/zh/exRight/TWT49U?startDate=2025{m:02d}01&endDate=2025{m:02d}{end}&response=json"
        try:
            rows += get(url).json().get("data", [])
        except httpx.HTTPError as exc:
            print("  failed", m, type(exc).__name__)
        time.sleep(3)
    return rows


def main() -> None:
    twse = [r for r in twse_ex_rights_2025() if r[1] in ETFS]
    result = {}
    for code in ETFS:
        t = sorted((r[0], r[5]) for r in twse if r[1] == code)
        fm = get("https://api.finmindtrade.com/api/v4/data", params={
            "dataset": "TaiwanStockDividend", "data_id": code, "start_date": "2024-06-01"}).json()["data"]
        f = sorted((d["CashExDividendTradingDate"], d["CashEarningsDistribution"] + d["CashStatutorySurplus"])
                   for d in fm if d["CashExDividendTradingDate"].startswith("2025"))
        print(f"  {code}: TWSE TWT49U {len(t)} rows {t}")
        print(f"  {code}: FinMind     {len(f)} rows {f}")
        result[code] = {"twse_twt49u": t, "finmind": f}
        time.sleep(2)
    save_json("etf_dividends/compare_2025", result)


if __name__ == "__main__":
    main()
