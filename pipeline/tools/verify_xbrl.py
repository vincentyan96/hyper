"""Phase 1 acceptance: compare cached FinMind data with MOPS XBRL filings.

Usage (from pipeline/):
    uv run python tools/verify_xbrl.py 2330 6488 2327 2884 1101

Reads FinMind data from the local cache only (run fetch.py first) and the
quarterly XBRL zips downloaded in Phase 0 (research/phase0/cache/). Prints a
Markdown table. Checks:
- 2025Q2: single-quarter revenue / EPS / net income, YTD operating cash flow,
  and balance sheet items, against the XBRL contexts of the same period
- 2024Q4: XBRL only has full-year figures, so FinMind's four 2024 quarters are
  summed (cash flow: our YTD->quarterly conversion is summed) and compared
"""

from __future__ import annotations

import re
import sys
import zipfile
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fetch import EVENTS_START, STATEMENTS_START  # noqa: E402
from sources.finmind import FinMindClient  # noqa: E402
from transform.adjust import (  # noqa: E402
    reduction_events,
    resolve_reductions,
    split_events,
    stock_dividend_events,
    to_current_basis,
)
from transform.quarterly import pivot_statements, ytd_to_quarterly  # noqa: E402

XBRL_DIR = Path(__file__).resolve().parents[2] / "research" / "phase0" / "cache"
TAG_RE = re.compile(r"<ix:nonFraction([^>]*)>(.*?)</ix:nonFraction>", re.S)
ATTR_RE = re.compile(r'(\w+)="([^"]*)"')

# relative tolerance for amounts; EPS uses an absolute tolerance
REL_TOL = 0.001
EPS_TOL = 0.011
# summing four quarterly EPS does not exactly equal the annual EPS (weighted shares
# change during the year): allow NT$0.05 or 1%, whichever is larger
EPS_SUM_TOL = 0.05
EPS_SUM_REL_TOL = 0.01


def eps_sum_tol(annual: float | None) -> float:
    return max(EPS_SUM_TOL, EPS_SUM_REL_TOL * abs(annual or 0))


def xbrl_facts(quarter: str, code: str) -> tuple[str, dict[tuple[str, str], float]] | None:
    zf = zipfile.ZipFile(XBRL_DIR / f"tifrs-{quarter}.zip")
    names = [n for n in zf.namelist() if f"-{code}-{quarter}" in n]
    # consolidated (cr) first, then individual (ir); never parent-only (er)
    for kind in ("-cr-", "-ir-"):
        hit = [n for n in names if kind in n]
        if hit:
            break
    else:
        return None
    html = zf.read(hit[0]).decode("utf-8", "replace")
    facts = {}
    for attrs_raw, text in TAG_RE.findall(html):
        attrs = dict(ATTR_RE.findall(attrs_raw))
        raw = re.sub(r"<[^>]+>", "", text).strip().replace(",", "")
        ctx = attrs.get("contextRef", "")
        if not raw or raw == "-" or "_" in ctx:
            continue
        value = float(raw) * 10 ** int(attrs.get("scale", "0"))
        facts[(attrs["name"], ctx)] = -value if attrs.get("sign") == "-" else value
    return hit[0], facts


def compare(rows: list, code: str, period: str, item: str, ours: float | None, theirs: float | None, tol: float | None = None, eps: bool = False) -> None:
    if ours is None or theirs is None or pd.isna(ours):
        rows.append((code, period, item, ours, theirs, "", "n/a"))
        return
    if eps:
        ok = abs(ours - theirs) <= (tol if tol is not None else EPS_TOL)
        diff = f"{ours - theirs:+.2f}"
    else:
        rel = abs(ours - theirs) / abs(theirs) if theirs else abs(ours)
        ok = rel <= (tol if tol is not None else REL_TOL)
        diff = f"{rel:.3%}"
    rows.append((code, period, item, ours, theirs, diff, "✅" if ok else "❌"))


def verify(code: str, client: FinMindClient, rows: list) -> None:
    income = pivot_statements(client.income_statements(code, STATEMENTS_START))
    balance = pivot_statements(client.balance_sheets(code, STATEMENTS_START))
    cash_ytd = pivot_statements(client.cash_flows(code, STATEMENTS_START), ["CashFlowsFromOperatingActivities"])
    cash_q = ytd_to_quarterly(cash_ytd)

    def fm(df: pd.DataFrame, col: str, d: str) -> float | None:
        ts = pd.Timestamp(d)
        return float(df.at[ts, col]) if col in df.columns and ts in df.index and pd.notna(df.at[ts, col]) else None

    got = xbrl_facts("2025Q2", code)
    if got:
        _, x = got
        q, ytd, asof = "From20250401To20250630", "From20250101To20250630", "AsOf20250630"
        compare(rows, code, "2025Q2", "營收（單季）", fm(income, "Revenue", "2025-06-30"), x.get(("ifrs-full:Revenue", q)))
        compare(rows, code, "2025Q2", "EPS（單季）", fm(income, "EPS", "2025-06-30"), x.get(("ifrs-full:BasicEarningsLossPerShare", q)), eps=True)
        compare(rows, code, "2025Q2", "稅後淨利（單季，合併）", fm(income, "IncomeAfterTaxes", "2025-06-30"), x.get(("ifrs-full:ProfitLoss", q)))
        compare(rows, code, "2025Q2", "營業現金流（累計）", fm(cash_ytd, "CashFlowsFromOperatingActivities", "2025-06-30"), x.get(("ifrs-full:CashFlowsFromUsedInOperatingActivities", ytd)))
        q1q2 = sum(v for v in (fm(cash_q, "CashFlowsFromOperatingActivities", d) for d in ("2025-03-31", "2025-06-30")) if v is not None)
        compare(rows, code, "2025Q2", "營業現金流（換算後 Q1+Q2）", q1q2, x.get(("ifrs-full:CashFlowsFromUsedInOperatingActivities", ytd)))
        for col, tag, label in [
            ("TotalAssets", "ifrs-full:Assets", "總資產"),
            ("Liabilities", "ifrs-full:Liabilities", "總負債"),
            ("CurrentAssets", "ifrs-full:CurrentAssets", "流動資產"),
            ("CurrentLiabilities", "ifrs-full:CurrentLiabilities", "流動負債"),
        ]:
            compare(rows, code, "2025Q2", label, fm(balance, col, "2025-06-30"), x.get((tag, asof)))
    else:
        rows.append((code, "2025Q2", "XBRL 檔案", None, None, "", "找不到"))

    got = xbrl_facts("2024Q4", code)
    if got:
        _, x = got
        year = "From20240101To20241231"
        quarters = ["2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31"]

        def total(df: pd.DataFrame, col: str) -> float | None:
            vals = [fm(df, col, d) for d in quarters]
            return sum(vals) if all(v is not None for v in vals) else None

        compare(rows, code, "2024 全年", "營收（四季加總）", total(income, "Revenue"), x.get(("ifrs-full:Revenue", year)))
        compare(rows, code, "2024 全年", "EPS（四季加總，原始公告值）", total(income, "EPS"), x.get(("ifrs-full:BasicEarningsLossPerShare", year)), tol=eps_sum_tol(x.get(("ifrs-full:BasicEarningsLossPerShare", year))), eps=True)
        # put the four quarters on the year-end share basis (events up to the annual report date)
        events = [e for e in share_events(client, code, balance) if e.date <= pd.Timestamp("2025-03-31")]
        eps_2024 = to_current_basis(income["EPS"].loc["2024-01-01":"2024-12-31"], events)
        compare(rows, code, "2024 全年", "EPS（四季加總，股本還原後）", float(eps_2024.sum()) if len(eps_2024) == 4 else None, x.get(("ifrs-full:BasicEarningsLossPerShare", year)), tol=eps_sum_tol(x.get(("ifrs-full:BasicEarningsLossPerShare", year))), eps=True)
        compare(rows, code, "2024 全年", "稅後淨利（四季加總）", total(income, "IncomeAfterTaxes"), x.get(("ifrs-full:ProfitLoss", year)))
        compare(rows, code, "2024 全年", "營業現金流（換算後四季加總）", total(cash_q, "CashFlowsFromOperatingActivities"), x.get(("ifrs-full:CashFlowsFromUsedInOperatingActivities", year)))
    else:
        rows.append((code, "2024Q4", "XBRL 檔案", None, None, "", "找不到"))


def share_events(client: FinMindClient, code: str, balance: pd.DataFrame) -> list:
    splits = split_events(client.splits(EVENTS_START), code)
    reductions, unresolved = reduction_events(client.capital_reductions(code, EVENTS_START))
    derived, _ = resolve_reductions(unresolved, balance.get("OrdinaryShare", pd.Series(dtype=float)))
    return splits + reductions + derived + stock_dividend_events(client.dividends(code, EVENTS_START), splits)


def fmt(v: float | None) -> str:
    if v is None or pd.isna(v):
        return "—"
    return f"{v:,.2f}" if abs(v) < 1000 else f"{v:,.0f}"


def main() -> None:
    client = FinMindClient()
    rows: list = []
    for code in sys.argv[1:]:
        verify(code, client, rows)
    print("| 代號 | 期間 | 項目 | FinMind | XBRL | 差異 | 結果 |")
    print("|---|---|---|---:|---:|---:|---|")
    for code, period, item, ours, theirs, diff, ok in rows:
        print(f"| {code} | {period} | {item} | {fmt(ours)} | {fmt(theirs)} | {diff} | {ok} |")
    bad = [r for r in rows if r[-1] == "❌"]
    print(f"\n比對 {len(rows)} 項，不一致 {len(bad)} 項。")


if __name__ == "__main__":
    main()
