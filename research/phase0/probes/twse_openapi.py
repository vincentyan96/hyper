"""Probe TWSE OpenAPI (https://openapi.twse.com.tw/) endpoints relevant to the schema."""

from _common import describe, get, save_json

BASE = "https://openapi.twse.com.tw/v1"

ENDPOINTS = {
    # stocks
    "t187ap03_L": "上市公司基本資料",
    # daily_prices
    "exchangeReport/STOCK_DAY_ALL": "上市個股日成交資訊",
    # daily_valuation
    "exchangeReport/BWIBBU_ALL": "上市個股日本益比、殖利率及股價淨值比",
    # quarterly_financials (no cash flow statement in OpenAPI)
    "t187ap06_L_ci": "上市公司綜合損益表(一般業)",
    "t187ap07_L_ci": "上市公司資產負債表(一般業)",
    # monthly_revenue
    "t187ap05_L": "上市公司每月營業收入彙總表",
    # dividends
    "exchangeReport/TWT48U_ALL": "上市股票除權除息預告表",
    "t187ap45_L": "上市公司股利分派情形",
    # announcements
    "t187ap04_L": "上市公司每日重大訊息",
    # trading calendar
    "holidaySchedule/holidaySchedule": "開休市日期",
    # corporate actions candidates
    "exchangeReport/TWT85U": "集中市場證券變更交易",
    # ETF/fund list
    "t187ap47_L": "基金基本資料彙總表",
}


def main() -> None:
    for path, label in ENDPOINTS.items():
        url = f"{BASE}/{path}" if "/" in path else f"{BASE}/opendata/{path}"
        resp = get(url)
        if resp.status_code != 200:
            continue
        try:
            rows = resp.json()
        except ValueError:
            print("  non-JSON response:", resp.text[:200])
            continue
        describe(rows, label)
        save_json(f"twse_openapi/{path.replace('/', '__')}", rows)


if __name__ == "__main__":
    main()
