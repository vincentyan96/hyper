"""Same-day after-close tables from the TWSE / TPEx websites, reshaped into the OpenAPI rows.

The OpenAPI publishes a trading day only the next afternoon; the websites have it around
14:00-14:30 (docs/data-sources.md A.18). Each fetcher returns rows with the OpenAPI field names
and an ROC 'Date', so normalize() and the MI_INDEX readers stay unchanged. An empty list means
the day is not published yet (or was not a trading day).

Website content: automated use needs the exchanges' consent, requested by Vincent (data-sources §4).
"""

from __future__ import annotations

import logging
import re
import time
from datetime import date
from typing import Any

import httpx

from sources.http import get_json

TWSE_MI_INDEX = "https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX"
TWSE_BWIBBU = "https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d"
TPEX_QUOTES = "https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes"
TPEX_PE = "https://www.tpex.org.tw/www/zh-tw/afterTrading/peQryDate"
log = logging.getLogger(__name__)
PAUSE_S = 3  # at least 3 seconds between requests to the exchanges (CLAUDE.md)

_TAG = re.compile(r"<[^>]*>")


def roc(day: date) -> str:
    """date(2026, 11, 17) -> '1151117'."""
    return f"{day.year - 1911}{day:%m%d}"


def sign(cell: Any) -> str:
    """'<p style= color:green>-</p>' -> '-'; '+' -> '+'; anything else (unchanged, X) -> ''."""
    s = _TAG.sub("", str(cell or "")).strip()
    return s if s in ("+", "-") else ""


def _signed(sign_cell: Any, amount: Any) -> str:
    """Sign cell plus unsigned amount -> signed amount string; '' when there is no comparison."""
    s = sign(sign_cell)
    a = str(amount or "").replace(",", "").strip()
    if not a:
        return ""
    if s == "-":
        return f"-{a}"
    if s == "+":
        return a
    try:
        return a if float(a) == 0 else ""
    except ValueError:
        return ""


def _table(payload: dict, first_field: str) -> list[dict]:
    """Tables of a MI_INDEX-style payload whose first column is `first_field`, rows as dicts."""
    out: list[dict] = []
    for t in payload.get("tables") or []:
        fields = t.get("fields") or []
        if fields and fields[0] == first_field:
            out.extend(dict(zip(fields, row)) for row in t.get("data") or [])
    return out


def _ok(payload: dict) -> bool:
    return str(payload.get("stat", "")).upper() == "OK"


def twse_index_rows(payload: dict, day: date) -> list[dict]:
    """MI_INDEX payload -> OpenAPI MI_INDEX rows (price and return index tables, in page order)."""
    if not _ok(payload):
        return []
    out = []
    for t in payload.get("tables") or []:
        fields = t.get("fields") or []
        if not fields or fields[0] not in ("指數", "報酬指數"):
            continue
        for row in t.get("data") or []:
            r = dict(zip(fields, row))
            out.append({
                "日期": roc(day), "指數": r[fields[0]], "收盤指數": str(r.get("收盤指數", "")).replace(",", ""),
                "漲跌": sign(r.get("漲跌(+/-)")), "漲跌點數": r.get("漲跌點數", ""),
                "漲跌百分比": r.get("漲跌百分比(%)", ""), "特殊處理註記": r.get("特殊處理註記", ""),
            })
    return out


def twse_quote_rows(payload: dict, day: date) -> list[dict]:
    """MI_INDEX (ALLBUT0999) payload -> OpenAPI STOCK_DAY_ALL rows."""
    if not _ok(payload):
        return []
    return [{
        "Date": roc(day), "Code": r["證券代號"].strip(), "Name": r.get("證券名稱", "").strip(),
        "TradeVolume": r.get("成交股數"), "TradeValue": r.get("成交金額"), "OpeningPrice": r.get("開盤價"),
        "HighestPrice": r.get("最高價"), "LowestPrice": r.get("最低價"), "ClosingPrice": r.get("收盤價"),
        "Change": _signed(r.get("漲跌(+/-)"), r.get("漲跌價差")), "Transaction": r.get("成交筆數"),
    } for r in _table(payload, "證券代號")]


def twse_valuation_rows(payload: dict, day: date) -> list[dict]:
    """BWIBBU_d payload -> OpenAPI BWIBBU_ALL rows."""
    if not _ok(payload):
        return []
    fields = payload.get("fields") or []
    rows = [dict(zip(fields, row)) for row in payload.get("data") or []]
    return [{
        "Date": roc(day), "Code": str(r["證券代號"]).strip(), "Name": str(r.get("證券名稱", "")).strip(),
        "PEratio": r.get("本益比"), "DividendYield": r.get("殖利率(%)"), "PBratio": r.get("股價淨值比"),
    } for r in rows]


def tpex_quote_rows(payload: dict, day: date) -> list[dict]:
    """dailyQuotes payload -> OpenAPI tpex_mainboard_daily_close_quotes rows."""
    if not _ok(payload):
        return []
    return [{
        "Date": roc(day), "SecuritiesCompanyCode": r["代號"].strip(), "CompanyName": r.get("名稱", "").strip(),
        "Close": r.get("收盤"), "Change": str(r.get("漲跌", "")).strip(), "Open": r.get("開盤"), "High": r.get("最高"),
        "Low": r.get("最低"), "TradingShares": r.get("成交股數"), "TransactionAmount": r.get("成交金額(元)"),
    } for r in _table(payload, "代號")]


def tpex_valuation_rows(payload: dict, day: date) -> list[dict]:
    """peQryDate payload -> OpenAPI tpex_mainboard_peratio_analysis rows."""
    if not _ok(payload):
        return []
    return [{
        "Date": roc(day), "SecuritiesCompanyCode": r["股票代號"].strip(), "CompanyName": r.get("公司名稱", "").strip(),
        "PriceEarningRatio": r.get("本益比"), "YieldRatio": r.get("殖利率(%)"), "PriceBookRatio": r.get("股價淨值比"),
    } for r in _table(payload, "股票代號")]


def _client(timeout_s: float) -> httpx.Client:
    return httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"})


def fetch_index(day: date, timeout_s: float = 60.0) -> list[dict]:
    """TWSE index closes for `day` as OpenAPI MI_INDEX rows ([] when not published)."""
    with _client(timeout_s) as c:
        return twse_index_rows(get_json(c, TWSE_MI_INDEX, {"date": f"{day:%Y%m%d}", "type": "IND", "response": "json"}), day)


def fetch_quote_tables(day: date, timeout_s: float = 120.0) -> dict[str, list[dict]]:
    """The four quote tables for `day`, keyed like daily_quotes.URLS; a table not yet published is []."""
    ymd, slash = f"{day:%Y%m%d}", f"{day:%Y/%m/%d}"
    steps = {
        "twse_quotes": (TWSE_MI_INDEX, {"date": ymd, "type": "ALLBUT0999", "response": "json"}, twse_quote_rows),
        "twse_valuation": (TWSE_BWIBBU, {"date": ymd, "selectType": "ALL", "response": "json"}, twse_valuation_rows),
        "tpex_quotes": (TPEX_QUOTES, {"date": slash, "type": "EW", "response": "json"}, tpex_quote_rows),
        "tpex_valuation": (TPEX_PE, {"date": slash, "response": "json"}, tpex_valuation_rows),
    }
    out: dict[str, list[dict]] = {}
    with _client(timeout_s) as c:
        for i, (name, (url, params, convert)) in enumerate(steps.items()):
            if i:
                time.sleep(PAUSE_S)
            try:
                out[name] = convert(get_json(c, url, params), day)
            except (httpx.HTTPError, ValueError) as exc:
                # the closes are enough to publish the day; the ratios are added by a later run
                if not name.endswith("_valuation"):
                    raise
                log.warning("%s failed, treated as not published yet: %s", name, exc)
                out[name] = []
    return out


# institutional investors (published around 15:00-16:30) ------------------------------------------

TWSE_BFI82U = "https://www.twse.com.tw/rwd/zh/fund/BFI82U"
TWSE_T86 = "https://www.twse.com.tw/rwd/zh/fund/T86"
TPEX_INSTI = "https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade"

# BFI82U unit names -> FinMind TaiwanStockTotalInstitutionalInvestors names
TOTAL_NAMES = {
    "自營商(自行買賣)": "Dealer_self",
    "自營商(避險)": "Dealer_Hedging",
    "投信": "Investment_Trust",
    "外資及陸資(不含外資自營商)": "Foreign_Investor",
    "外資自營商": "Foreign_Dealer_Self",
    "合計": "total",
}
# T86 (buy, sell) columns per FinMind name
T86_COLUMNS = {
    "Foreign_Investor": ("外陸資買進股數(不含外資自營商)", "外陸資賣出股數(不含外資自營商)"),
    "Foreign_Dealer_Self": ("外資自營商買進股數", "外資自營商賣出股數"),
    "Investment_Trust": ("投信買進股數", "投信賣出股數"),
    "Dealer_self": ("自營商買進股數(自行買賣)", "自營商賣出股數(自行買賣)"),
    "Dealer_Hedging": ("自營商買進股數(避險)", "自營商賣出股數(避險)"),
}
# TPEx dailyTrade: (buy, sell) column positions; the header repeats 買進股數 so names cannot be used.
# Groups of three after code and name: foreign excl. dealers, foreign dealers, foreign total,
# investment trust, dealers own, dealers hedging, dealers total, then the overall net.
TPEX_POSITIONS = {
    "Foreign_Investor": (2, 3),
    "Foreign_Dealer_Self": (5, 6),
    "Investment_Trust": (11, 12),
    "Dealer_self": (14, 15),
    "Dealer_Hedging": (17, 18),
}
TPEX_INSTI_WIDTH = 24


def _int(value: Any) -> int:
    s = str(value or "").replace(",", "").strip()
    try:
        return int(float(s))
    except ValueError:
        return 0


def total_institutional_rows(payload: dict, day: date) -> list[dict]:
    """BFI82U payload -> FinMind TaiwanStockTotalInstitutionalInvestors rows (NT$)."""
    if not _ok(payload):
        return []
    fields = payload.get("fields") or []
    out = []
    for row in payload.get("data") or []:
        r = dict(zip(fields, row))
        name = TOTAL_NAMES.get(str(r.get("單位名稱", "")).strip())
        if name:
            out.append({"date": day.isoformat(), "name": name, "buy": _int(r.get("買進金額")), "sell": _int(r.get("賣出金額"))})
    return out


def twse_institutional_rows(payload: dict, day: date) -> list[dict]:
    """T86 payload -> FinMind TaiwanStockInstitutionalInvestorsBuySell rows (shares)."""
    if not _ok(payload):
        return []
    fields = payload.get("fields") or []
    out = []
    for row in payload.get("data") or []:
        r = dict(zip(fields, row))
        code = str(r.get("證券代號", "")).strip()
        for name, (buy, sell) in T86_COLUMNS.items():
            out.append({"date": day.isoformat(), "stock_id": code, "name": name, "buy": _int(r.get(buy)), "sell": _int(r.get(sell))})
    return out


def tpex_institutional_rows(payload: dict, day: date) -> list[dict]:
    """TPEx dailyTrade payload -> FinMind TaiwanStockInstitutionalInvestorsBuySell rows (shares)."""
    if not _ok(payload):
        return []
    out = []
    for t in payload.get("tables") or []:
        if len(t.get("fields") or []) != TPEX_INSTI_WIDTH:
            continue
        for row in t.get("data") or []:
            code = str(row[0]).strip()
            for name, (buy, sell) in TPEX_POSITIONS.items():
                out.append({"date": day.isoformat(), "stock_id": code, "name": name, "buy": _int(row[buy]), "sell": _int(row[sell])})
    return out


def fetch_total_institutional(day: date, timeout_s: float = 60.0) -> list[dict]:
    """Listed-market institutional totals for `day` ([] when not published)."""
    with _client(timeout_s) as c:
        return total_institutional_rows(
            get_json(c, TWSE_BFI82U, {"type": "day", "dayDate": f"{day:%Y%m%d}", "response": "json"}), day)


def fetch_stock_institutional(day: date, timeout_s: float = 120.0) -> dict[str, list[dict]]:
    """Per-stock institutional rows for `day`, both markets, keyed by code ({} when not published)."""
    with _client(timeout_s) as c:
        rows = twse_institutional_rows(
            get_json(c, TWSE_T86, {"date": f"{day:%Y%m%d}", "selectType": "ALLBUT0999", "response": "json"}), day)
        time.sleep(PAUSE_S)
        rows += tpex_institutional_rows(
            get_json(c, TPEX_INSTI, {"type": "Daily", "sect": "EW", "date": f"{day:%Y/%m/%d}", "response": "json"}), day)
    out: dict[str, list[dict]] = {}
    for r in rows:
        out.setdefault(r["stock_id"], []).append(r)
    return out


# per-stock margin balances (around 21:00) and foreign holdings (the evening) -----------------------

TWSE_MARGIN = "https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN"
TPEX_MARGIN = "https://www.tpex.org.tw/www/zh-tw/margin/balance"
TWSE_FOREIGN = "https://www.twse.com.tw/rwd/zh/fund/MI_QFIIS"
TPEX_FOREIGN = "https://www.tpex.org.tw/www/zh-tw/insti/qfii"

# the TWSE table repeats its column names for 融資 and 融券, so both tables are read by position
MARGIN_FIELDS = ("MarginPurchaseTodayBalance", "MarginPurchaseLimit", "ShortSaleTodayBalance")
TWSE_MARGIN_COLUMNS = (6, 7, 12)
TWSE_MARGIN_HEAD = ["代號", "名稱", "買進", "賣出", "現金償還", "前日餘額", "今日餘額", "次一營業日限額",
                    "買進", "賣出", "現券償還", "前日餘額", "今日餘額"]
TPEX_MARGIN_COLUMNS = (6, 9, 14)
TPEX_MARGIN_HEAD = ["代號", "名稱", "前資餘額(張)", "資買", "資賣", "現償", "資餘額", "資屬證金", "資使用率(%)", "資限額",
                    "前券餘額(張)", "券賣", "券買", "券償", "券餘額"]


def margin_rows(payload: dict, day: date, head: list[str], columns: tuple[int, ...]) -> list[dict]:
    """Per-stock margin table -> FinMind TaiwanStockMarginPurchaseShortSale rows (lots)."""
    if not _ok(payload):
        return []
    return [{"date": day.isoformat(), "stock_id": str(row[0]).strip(), **{f: _int(row[i]) for f, i in zip(MARGIN_FIELDS, columns)}}
            for t in payload.get("tables") or [] if (t.get("fields") or [])[: len(head)] == head for row in t.get("data") or []]


def foreign_rows(table: dict, day: date, names: tuple[str, str, str]) -> list[dict]:
    """Foreign holdings table -> FinMind TaiwanStockShareholding rows (shares); `names` are the
    columns of the code, the issued shares and the foreign holdings."""
    fields = table.get("fields") or []
    if any(n not in fields for n in names):
        return []
    code, issued, held = (fields.index(n) for n in names)
    return [{"date": day.isoformat(), "stock_id": str(r[code]).strip(), "NumberOfSharesIssued": _int(r[issued]),
             "ForeignInvestmentShares": _int(r[held])} for r in table.get("data") or []]


def _by_code(twse: list[dict], tpex: list[dict]) -> dict[str, list[dict]]:
    """{} unless both markets are out, so that a day is never kept half."""
    out: dict[str, list[dict]] = {}
    for r in twse + tpex if twse and tpex else []:
        out.setdefault(r["stock_id"], []).append(r)
    return out


def fetch_stock_margin(day: date, timeout_s: float = 120.0) -> dict[str, list[dict]]:
    with _client(timeout_s) as c:
        twse = margin_rows(get_json(c, TWSE_MARGIN, {"date": f"{day:%Y%m%d}", "selectType": "ALL", "response": "json"}),
                           day, TWSE_MARGIN_HEAD, TWSE_MARGIN_COLUMNS)
        time.sleep(PAUSE_S)
        tpex = margin_rows(get_json(c, TPEX_MARGIN, {"date": f"{day:%Y/%m/%d}", "response": "json"}),
                           day, TPEX_MARGIN_HEAD, TPEX_MARGIN_COLUMNS)
    return _by_code(twse, tpex)


def fetch_foreign_holdings(day: date, timeout_s: float = 120.0) -> dict[str, list[dict]]:
    with _client(timeout_s) as c:
        a = get_json(c, TWSE_FOREIGN, {"date": f"{day:%Y%m%d}", "selectType": "ALLBUT0999", "response": "json"})
        time.sleep(PAUSE_S)
        b = get_json(c, TPEX_FOREIGN, {"date": f"{day:%Y/%m/%d}", "response": "json"})
    twse = foreign_rows(a, day, ("證券代號", "發行股數", "全體外資及陸資持有股數")) if _ok(a) else []
    tpex = [r for t in (b.get("tables") or [] if _ok(b) else [])
            for r in foreign_rows(t, day, ("代號", "發行股數(A)", "僑外資及陸資持有股數(C)"))]
    return _by_code(twse, tpex)
