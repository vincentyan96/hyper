"""Probe TPEx OpenAPI (https://www.tpex.org.tw/openapi/) endpoints relevant to the schema."""

from _common import describe, get, save_json

BASE = "https://www.tpex.org.tw/openapi/v1"

ENDPOINTS = {
    "mopsfin_t187ap03_O": "上櫃股票基本資料",
    "tpex_mainboard_daily_close_quotes": "上櫃股票行情",
    "tpex_mainboard_peratio_analysis": "上櫃個股本益比、殖利率、股價淨值比",
    "mopsfin_t187ap06_O_ci": "上櫃公司綜合損益表(一般業)",
    "mopsfin_t187ap07_O_ci": "上櫃公司資產負債表(一般業)",
    "mopsfin_t187ap05_O": "上櫃公司每月營業收入彙總表",
    "tpex_exright_prepost": "上櫃除權除息預告表",
    "tpex_exright_daily": "上櫃除權除息計算結果表",
    "mopsfin_t187ap39_O": "上櫃股利分派情形-董事會通過",
    "mopsfin_t187ap04_O": "上櫃公司每日重大訊息",
}


def main() -> None:
    for path, label in ENDPOINTS.items():
        resp = get(f"{BASE}/{path}")
        if resp.status_code != 200:
            continue
        try:
            rows = resp.json()
        except ValueError:
            print("  non-JSON response:", resp.text[:200])
            continue
        describe(rows, label)
        save_json(f"tpex_openapi/{path}", rows)


if __name__ == "__main__":
    main()
