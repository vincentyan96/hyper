"""Build the static site data: cached FinMind data -> health check + valuation -> JSON.

Usage (from pipeline/):
    uv run python build.py              # every stock in config/universe.yaml
    uv run python build.py 2330 2327    # only these codes

Reads the local cache only (run fetch.py first). Writes
web/public/data/{code}.json, index.json and copy.json, and a build report with
the reason for every stock that could not be built.
"""

from __future__ import annotations

import argparse
import json
import os
import logging
from datetime import date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

from compute.dividends import cash_per_share, dividend_events, history_by_year, next_ex_dividend, yield_position
from compute.indicator_status import load_rules
from compute.industry import PRIMARY_METRIC, TIED_SHARE, compare, peer_groups, peer_key, peer_values
from compute.business_cycle import cycle_summary
from compute.index_attribution import attribute
from compute.industry_map import industry_map, theme_tiles
from compute.groups import (KY_KEY, TRANSFORM_KEY, group_tiles, industry_metrics, memberships, official_key, own_figures, stock_groups,
                            ttm_from_ytd, ttm_metrics)
from sources import mops_summary
from compute.market import index_summary, industry_overview, thermometer
from compute.volume_profile import volume_profile
from compute.holders import holder_distribution
from sources.directors import load_directors
from compute.kline import index_kline_payload, kline_payload
from compute.capex import capex_by_year
from compute.moat import cost_shock, group_revenue, lifecycle_stage, margin_stability, working_days
from compute.risk import credit_moods, credit_risk, group_risk, stress_test
from compute.scenario import scenario_inputs
from summarize import company_report, industry_outlook, product_mix, stock_daily
from compute.technical import risk_summary, technical_summary
from compute.chips import chip_summary, daily_net
from compute.brief import chart_facts, etf_brief, stock_brief
from chips import load_chips, load_holders
from sources.logos import OUT_DIR as LOGO_DIR
from compute.market_flows import DEALER, FOREIGN, TRUST, foreign_summary, futures_summary, margin_and_short, year_ends
from compute.market_facts import (
    fact_sentences, period_positions, preset_alerts, recent_change, streak, upcoming_events, week_calendar, week_change, week_facts,
)
from compute.indicator_status import status as indicator_status
from compute.market_report import build_report, earnings_snapshot
from compute.valuation import percentile_rank as _pr
from compute.market_valuation import universe_valuation
from compute.shares import shares_by_code
from compute.etf import etf_summary
from compute.explain import explain_metrics, quarterly_history, rules
from compute.health import fmt_pct, fmt_times, health_check, light_mood, metrics_from_statements, overall_mood, render_text
from compute.valuation import daily_per_share, percentile_rank, position_label, valuation
from fetch import BENCHMARKS, EVENTS_START, MARKET_INDEX, PRICES_START, STATEMENTS_START, load_etfs, load_universe
from sources.daily_quotes import is_priced, latest_saved_date, load_day, load_overlay, merge_prices, merge_valuation, saved_dates
from sources.exchange import load_ex_dividend_preview
from sources.ex_rights import load_official_cash
from sources.google_news import load_news, news_fetched_at
from sources.holidays import load_holidays
from compute.news import pick as pick_news
from sources.finmind import FinMindClient, FinMindError
from sources.announcements import load_announcements
from sources.ndc import load_business_cycle
from summarize.announcements import lines as summary_lines
from summarize.announcements import load_config as load_summary_config
from summarize.announcements import BANNED_TERMS, load_summary
from sources.twse_market import load_companies, load_index, load_tpex_companies
from transform.adjust import (
    ShareEvent,
    cumulative_factor,
    reduction_events,
    resolve_reductions,
    split_events,
    stock_dividend_events,
    supplementary_splits,
    eps_to_current_basis,
    to_current_basis,
)
from transform.dividends import clean_dividends
from transform.quarterly import fix_q4_eps, pivot_statements, ttm, ytd_to_quarterly
from transform.roc_year import western_report, western_years

PIPELINE = Path(__file__).resolve().parent
OUT_DIR = PIPELINE.parent / "web" / "public" / "data"
ETF_DIR = OUT_DIR / "etf"
DCA_DIR = OUT_DIR / "dca"
KLINE_DIR = OUT_DIR / "kline"
DIVIDEND_HISTORY_YEARS = 6
REPORT = PIPELINE / ".cache" / "build_report.json"

log = logging.getLogger("build")

# Daily closes from the exchange OpenAPI, appended after the FinMind history (set in main)
DAILY: dict[str, list[dict]] = {}
# (latest, previous) monthly director holdings; loaded in main()
DIRECTORS: tuple = (None, None)
# exchange cash dividends for FinMind rows that have none; loaded in main()
OFFICIAL_CASH: dict[tuple[str, str], float] = {}


def price_rows_for(client: FinMindClient, code: str) -> list[dict]:
    return merge_prices(client.prices(code, PRICES_START), DAILY.get(code, []))


def dividend_rows_for(client: FinMindClient, code: str) -> list[dict]:
    """FinMind dividends with repeated rows merged and missing cash filled from TWSE (transform/dividends.py)."""
    return clean_dividends(client.dividends(code, EVENTS_START), code, OFFICIAL_CASH)


def valuation_rows_for(client: FinMindClient, code: str) -> list[dict]:
    return merge_valuation(client.valuation(code, PRICES_START), DAILY.get(code, []))


def load_config() -> tuple[dict, dict]:
    th = yaml.safe_load((PIPELINE / "config" / "thresholds.yaml").read_text(encoding="utf-8"))
    # percentile cut-offs live only in indicator_rules.yaml (spec 4.1)
    th["valuation"].update(load_rules()["percentile_levels"])
    copy = yaml.safe_load((PIPELINE / "config" / "copy_zh_tw.yaml").read_text(encoding="utf-8"))
    return th, copy


def series(rows: list[dict], value: str, positive_only: bool = False) -> pd.Series:
    if not rows:
        return pd.Series(dtype=float)
    df = pd.DataFrame(rows)
    s = pd.Series(df[value].astype(float).values, index=pd.to_datetime(df["date"])).sort_index()
    s = s[~s.index.duplicated(keep="last")]
    return s[s > 0] if positive_only else s


@lru_cache
def extra_splits() -> list[dict]:
    return yaml.safe_load((PIPELINE / "config" / "share_events.yaml").read_text(encoding="utf-8"))["splits"]


def share_events(client: FinMindClient, code: str, splits_all: list[dict], ordinary_share: pd.Series) -> tuple[list[ShareEvent], list[dict]]:
    splits = split_events(splits_all, code) + supplementary_splits(extra_splits(), code)
    reductions, unresolved = reduction_events(client.capital_reductions(code, EVENTS_START))
    derived, unresolved = resolve_reductions(unresolved, ordinary_share)
    dividends = stock_dividend_events(dividend_rows_for(client, code), splits)
    return sorted(splits + reductions + derived + dividends, key=lambda e: e.date), unresolved


def cash_series(dividend_rows: list[dict], events: list[ShareEvent]) -> pd.Series:
    """Cash dividend per share by ex-date, on the current share basis."""
    cash = pd.Series(
        {pd.Timestamp(r["CashExDividendTradingDate"]): cash_per_share(r) for r in dividend_rows
         if r.get("CashExDividendTradingDate") and cash_per_share(r) > 0},
        dtype=float,
    )
    return to_current_basis(cash, events) if len(cash) else cash


def dca_payload(code: str, name: str, prices: pd.Series, dividend_rows: list[dict], events: list[ShareEvent]) -> dict[str, Any]:
    """Daily close and cash dividends per share, both on the current share basis.

    With everything on one basis the browser-side backtest needs no event logic:
    a stock dividend or split shows up as cheaper earlier shares. Cash refunds
    from capital reductions are not included.
    """
    cash = cash_series(dividend_rows, events)
    return {
        "code": code,
        "name": name,
        "as_of": prices.index[-1].strftime("%Y-%m-%d"),
        "dates": [d.strftime("%Y-%m-%d") for d in prices.index],
        "close": [round(float(v), 4) for v in prices.values],
        "dividends": [[d.strftime("%Y-%m-%d"), round(float(v), 6)] for d, v in cash.sort_index().items()],
    }


def build_benchmark(code: str, name: str, client: FinMindClient, splits_all: list[dict]) -> dict[str, Any]:
    events = split_events(splits_all, code)
    prices = to_current_basis(series(price_rows_for(client, code), "close", positive_only=True), events)
    return dca_payload(code, name, prices, dividend_rows_for(client, code), events)


def valuation_text(v: dict[str, Any], th: dict, copy: dict) -> dict[str, Any]:
    vc = copy["valuation"]
    if not v.get("available"):
        return {"summary": vc["unavailable"], "notes": []}
    metric_name = vc["metric_name"][v["metric"]]
    years = v["years"] if v["short_history"] else th["valuation"]["years"]
    summary = vc["summary"].format(
        metric=metric_name, current=f"{v['current']:,.1f}", years=years,
        percentile=fmt_pct(v["percentile"]), label=vc["labels"][v["label"]],
    )
    notes = []
    if v["metric"] == "pb":
        notes.append(vc["pb_note"])
    if v["short_history"]:
        notes.append(vc["short_history"].format(years=v["years"]))
    notes.append(vc["band_note"].format(metric=metric_name, per_share=vc["per_share"][v["metric"]]))
    return {"summary": summary, "notes": notes}


def company_report_doc(code: str) -> dict[str, Any] | None:
    """The annual-report summary for the page: only summaries that passed the checks."""
    r = company_report.load(code)
    if not r or r.get("status") != "ok":
        return None
    western = int(r["source_file"][:4])
    return {
        **western_report(r["report"]),
        "report_year": western,
        # the document list of the meeting year (ROC), where the PDF can be opened
        "source_url": f"https://doc.twse.com.tw/server-java/t57sb01?step=1&colorchg=1&co_id={code}&year={western - 1911 + 1}&mtype=F",
        "model": r["model"],
        "created_at": r["created_at"][:10],
        # 營業比重 for the pie chart, only when it passed its own checks (summarize/product_mix.py)
        "product_mix": mix["mix"] if (mix := product_mix.load(code)) and mix.get("status") == "ok" else None,
    }


def industry_view(code: str, income: pd.DataFrame, balance: pd.DataFrame, cfg: dict[str, Any]) -> dict[str, Any]:
    """產業面 facts: pricing power and bargaining figures from the statements, and the annual-report
    statements sorted into 產業生命週期 and 競爭護城河 (group revenue growth is in groups.json)."""
    view: dict[str, Any] = {
        "margin": margin_stability(income, cfg["margin_quarters"]),
        "cost_shock": cost_shock(income, tuple(cfg["cost_shock"]["base"]), tuple(cfg["cost_shock"]["shock"])),
        "working_days": working_days(income, balance),
        "report": None,
    }
    r = industry_outlook.load(code)
    if r and r.get("status") == "ok":
        western = int(r["source_file"][:4])
        items = r["result"]["items"]
        view["report"] = {
            **{sec: [{**i, "text": western_years(i["text"])} for i in items if i["topic"] in topics] for sec, topics in cfg["sections"].items()},
            "stage": r["result"]["stage"],
            "report_year": western,
            "source_url": f"https://doc.twse.com.tw/server-java/t57sb01?step=1&colorchg=1&co_id={code}&year={western - 1911 + 1}&mtype=F",
            "model": r["model"],
            "created_at": r["created_at"][:10],
        }
    return view


_MARKET_CLOSE: list[pd.Series] = []


def _change(close: pd.Series, days: str) -> float | None:
    """Change of the close over the last `days` trading days."""
    n = int(days)
    return float(close.iloc[-1] / close.iloc[-1 - n] - 1) if len(close) > n else None


def market_close(client: FinMindClient) -> pd.Series:
    """TAIEX daily close, for the stress test (read once per run)."""
    if not _MARKET_CLOSE:
        _MARKET_CLOSE.append(series(client.prices(MARKET_INDEX, PRICES_START), "close", positive_only=True))
    return _MARKET_CLOSE[0]


CAPEX = "PropertyAndPlantAndEquipment"  # FinMind: purchase of property, plant and equipment (negative)


def fcf_ttm(cash: pd.DataFrame) -> float | None:
    """Free cash flow over the last four quarters: operating cash flow + capex (capex is negative).
    None unless the last four quarters are consecutive and complete."""
    need = ["CashFlowsFromOperatingActivities", CAPEX]
    if cash.empty or any(c not in cash.columns for c in need):
        return None
    last = cash[need].tail(4)
    if len(last) < 4 or last.isna().any().any() or (last.index[-1] - last.index[0]).days > 300:
        return None
    return float(last.sum().sum())


def build_stock(stock: dict, client: FinMindClient, splits_all: list[dict], preview: list[dict], th: dict, copy: dict) -> dict[str, Any]:
    code = stock["code"]
    income = pivot_statements(client.income_statements(code, STATEMENTS_START))
    balance = pivot_statements(client.balance_sheets(code, STATEMENTS_START))
    cash = ytd_to_quarterly(pivot_statements(client.cash_flows(code, STATEMENTS_START),
                                             ["CashFlowsFromOperatingActivities", CAPEX, "Depreciation"]))
    price_rows = price_rows_for(client, code)
    val_rows = valuation_rows_for(client, code)
    if income.empty or "EPS" not in income.columns:
        raise ValueError("沒有損益表資料")
    if not price_rows:
        raise ValueError("沒有股價資料")

    events, unresolved = share_events(client, code, splits_all, balance.get("OrdinaryShare", pd.Series(dtype=float)))
    net_income = income.get("EquityAttributableToOwnersOfParent", income.get("IncomeAfterTaxes", pd.Series(dtype=float)))
    eps_q = eps_to_current_basis(fix_q4_eps(income["EPS"].dropna(), net_income, balance.get("OrdinaryShare"), events), net_income, events)
    prices = to_current_basis(series(price_rows, "close", positive_only=True), events)
    vp = th["volume_profile"]
    traded = [r for r in price_rows if r.get("Trading_Volume") is not None]
    vol = series(traded, "Trading_Volume")
    factor = cumulative_factor(pd.DatetimeIndex(vol.index), events)
    profile = volume_profile(series(traded, "close", positive_only=True) / factor, vol * factor, vp["days"], vp["bins"])
    last_raw = price_rows[-1] if price_rows[-1].get("close") else {}
    prev_raw = price_rows[-2].get("close") if len(price_rows) > 1 else None
    technical = technical_summary(prices, vol * factor, th["technical"], last_raw.get("max"), last_raw.get("min"), prev_raw)
    chip_rows = load_chips(code)
    chips = chip_summary(chip_rows["institutional"], chip_rows["margin"], th["chips"])
    holders = holder_distribution(load_holders(code), *DIRECTORS, chips, code)

    doc: dict[str, Any] = {
        "code": code,
        "name": stock["name"],
        "industry": stock["industry"],
        "market": stock["market"],
        "index": stock["index"],
        "as_of": prices.index[-1].strftime("%Y-%m-%d"),
        "supported": not stock["is_financial"],
        "volume_profile": profile,
        "logo": logo_path(code),
        "abbr": ENGLISH_ABBR.get(code),
        "technical": technical,
        "risk": risk_summary(prices, th["risk"]["days"]),
        "chips": chips,
        "holders": holders,
        "credit": (credit := credit_risk(balance)) and {**credit, "moods": credit_moods(credit, th["risk"]["credit"])},
        "company_report": company_report_doc(code),
        "capex_history": capex_by_year(cash, income),
        "industry_view": industry_view(code, income, balance, th["industry_outlook"]),
        "stress": stress_test(prices, market_close(client)),
    }

    # health -----------------------------------------------------------------
    m = metrics_from_statements(
        eps_q,
        income.get("Revenue", pd.Series(dtype=float)),
        income.get("IncomeAfterTaxes", pd.Series(dtype=float)),
        cash.get("CashFlowsFromOperatingActivities", pd.Series(dtype=float)),
        balance,
    )
    doc["financials_period"] = m["period"]
    # shown on every stock page, including financials that have no health check
    doc["eps_ttm"] = m.get("eps_ttm")
    if doc["supported"]:
        results = health_check(m, th)
        history = quarterly_history(eps_q, income.get("Revenue", pd.Series(dtype=float)),
                                    income.get("IncomeAfterTaxes", pd.Series(dtype=float)),
                                    cash.get("CashFlowsFromOperatingActivities", pd.Series(dtype=float)), balance)
        doc["health_mood"] = overall_mood([r.light for r in results if r.light != "na"], th["health"]["overall"])
        doc["health"] = [
            {"dimension": r.dimension, "title": copy["dimensions"][r.dimension], "mood": light_mood(r.light),
             "values": r.values, "text": render_text(r, copy),
             "details": explain_metrics(r.values, th["health"], copy),
             "history": history_block(r.dimension, history[r.dimension], th["health"], copy)}
            for r in results
        ]
    else:
        doc["health"] = []
        doc["unsupported_reason"] = copy["unsupported"]["financial"]

    # valuation --------------------------------------------------------------
    eps_ttm_daily = daily_per_share(ttm(eps_q), pd.DatetimeIndex(prices.index))
    pbr = series(val_rows, "PBR")
    v = valuation(prices, eps_ttm_daily, pbr, th["valuation"])
    yields = series(val_rows, "dividend_yield")
    dividend_yield = float(yields.iloc[-1]) / 100 if len(yields) else None
    texts = valuation_text(v, th, copy)
    if dividend_yield is not None:
        published = (DAILY.get(code) or [{}])[-1].get("valuation_from")
        if published:
            texts["notes"] = [*texts["notes"], copy["valuation"]["carried_note"].format(date=published)]
        texts["dividend_yield_text"] = copy["valuation"]["dividend_yield"].format(dividend_yield=fmt_pct(dividend_yield))
    doc["valuation"] = {
        "available": v.get("available", False),
        "metric": v.get("metric"),
        "metric_name": copy["valuation"]["metric_name"].get(v.get("metric"), ""),
        "current": v.get("current"),
        "percentile": v.get("percentile"),
        "label": copy["valuation"]["labels"][v["label"]] if v.get("available") else None,
        "zone": v.get("label"),
        "years": v.get("years"),
        "short_history": v.get("short_history"),
        "dividend_yield": dividend_yield,
        "band_percentiles": th["valuation"]["band_percentiles"],
        "low_below": th["valuation"]["low_below"],
        "high_above": th["valuation"]["high_above"],
        "band_levels": v.get("band_levels"),
        "explain": valuation_explain(v, dividend_yield, copy),
        "series": v.get("series", []),
        **texts,
    }
    doc["scenarios"] = scenario_inputs([float(x) for x in eps_q.tail(8)], v.get("band_levels")) if v.get("metric") == "pe" and v.get("available") else None
    market = market_close(client)
    doc["relative"] = {d: (r - m) if (r := _change(prices, d)) is not None and (m := _change(market, d)) is not None else None
                       for d in ("20", "60")}

    # dividends -------------------------------------------------------------
    dividend_rows = dividend_rows_for(client, code)
    as_of = prices.index[-1]
    position = yield_position(yields, th["valuation"])
    raw_close = series(price_rows, "close", positive_only=True)
    doc["dividends"] = {
        "history": history_by_year(dividend_rows, DIVIDEND_HISTORY_YEARS, as_of),
        "events": dividend_events(dividend_rows, raw_close, DIVIDEND_HISTORY_YEARS, as_of),
        "yield": {**position, "label": copy["valuation"]["labels"][position["price_zone"]]} if position else None,
        "next": next_ex_dividend(preview, code, as_of),
    }
    doc["latest_close"] = float(raw_close.iloc[-1])
    if len(raw_close) > 1:
        prev = float(raw_close.iloc[-2])
        doc["price"] = {"close": doc["latest_close"], "change": doc["latest_close"] - prev, "change_pct": doc["latest_close"] / prev - 1,
                        "date": raw_close.index[-1].strftime("%Y-%m-%d")}
    pb_window = pbr.where(pbr > 0).dropna()
    pb_window = pb_window[pb_window.index >= pb_window.index[-1] - pd.DateOffset(years=th["valuation"]["years"])] if len(pb_window) else pb_window
    if len(pb_window) >= th["valuation"]["min_history_days"]:
        p = percentile_rank(pb_window, float(pb_window.iloc[-1]))
        doc["valuation"]["pb_position"] = {"current": float(pb_window.iloc[-1]), "percentile": p, "zone": position_label(p, th["valuation"]),
                                           "label": copy["valuation"]["labels"][position_label(p, th["valuation"])]}
    if not doc["supported"]:
        doc["financial_basics"] = financial_basics(income, balance, doc, copy)
    doc["_dca"] = dca_payload(code, stock["name"], prices, dividend_rows, events)
    kline_factor = cumulative_factor(pd.DatetimeIndex([r["date"] for r in price_rows]), events)
    # five-year history fetched once (fetch.py), overlaid by the recent days chips.py keeps current
    foreign = {d: v["foreign"] for d, v in daily_net(client.institutional(code, PRICES_START, cache_only=True)).items()}
    foreign.update({d: v["foreign"] for d, v in daily_net(chip_rows["institutional"]).items()})
    doc["_kline"] = kline_payload(price_rows, kline_factor, foreign)
    # inputs for the aggregate market P/E and P/B (write_market); not written to the stock file
    doc["_agg"] = {"code": code, "prices": prices, "eps_ttm": eps_ttm_daily, "pbr": pbr}
    doc["fcf_ttm"] = fcf_ttm(cash)
    doc["fcf_period"] = "{0.year}Q{0.quarter}".format(pd.Timestamp(cash.index[-1])) if doc["fcf_ttm"] is not None else None

    doc["share_events"] = [
        {"date": e.date.strftime("%Y-%m-%d"), "kind": e.kind, "ratio": e.ratio, "source": e.source} for e in events
    ]
    doc["warnings"] = [f"減資（{r['date']}）無法推算換股比例，股價與 EPS 未就此事件還原" for r in unresolved]
    doc["sources"] = copy["sources"]
    doc["disclaimer"] = copy["disclaimer"]
    doc["generated_at"] = date.today().isoformat()
    return doc


# metric shown in each light's 8-quarter chart, with the thresholds drawn as lines
HISTORY_METRIC = {"growth": "revenue_yoy", "quality": "ratio", "safety": "debt_ratio", "stability": None}
HISTORY_KIND = {"growth": "pct", "quality": "times", "safety": "pct", "stability": "eps"}


def history_block(dim: str, points: list[dict], th: dict, copy: dict) -> dict[str, Any] | None:
    if len(points) < 2:
        return None
    ex = copy["explain"]
    metric = HISTORY_METRIC[dim]
    if metric:
        r = rules(th)[metric]
        lines = [{"value": r[c][1], "label": ex[f"line_{c}"], "tone": c} for c in ("green", "red") if r[c]]
    else:
        lines = [{"value": 0, "label": ex["line_zero"], "tone": "zero"}]
    return {"title": ex["history"][dim], "kind": HISTORY_KIND[dim], "points": points, "lines": lines, "note": ex["combined"]}


def financial_basics(income: pd.DataFrame, balance: pd.DataFrame, doc: dict, copy: dict) -> dict[str, Any]:
    """Basic figures for financial stocks (no lights yet): ROE, P/B position, dividend yield."""
    ni_col = next((c for c in ("EquityAttributableToOwnersOfParent", "IncomeAfterTax", "IncomeAfterTaxes") if c in income.columns), None)
    roe = None
    if ni_col and "Equity" in balance.columns:
        ni_ttm = ttm(income[ni_col].dropna())
        eq = balance["Equity"].dropna()
        common = ni_ttm.index.intersection(eq.index)
        if len(common) and eq[common[-1]] > 0:
            roe = {"value": float(ni_ttm[common[-1]] / eq[common[-1]]), "period": f"{common[-1].year}Q{(common[-1].month - 1) // 3 + 1}"}
    return {"roe": roe, "pb": doc["valuation"].get("pb_position"), "dividend_yield": doc["valuation"].get("dividend_yield")}


def valuation_explain(v: dict[str, Any], dividend_yield: float | None, copy: dict) -> list[dict[str, str]]:
    """Glossary entries for the valuation block, filled with this stock's numbers."""
    gl, labels, out = copy["glossary"], copy["explain"]["labels"], []
    if v.get("available"):
        metric = v["metric"]
        out.append({"key": metric, "label": labels[metric], "what": gl[metric]["what"], "example": gl[metric]["example"].format(value_plain=f"{v['current']:,.2f}")})
        out.append({"key": "percentile", "label": labels["percentile"], "what": gl["percentile"]["what"],
                    "example": gl["percentile"]["example"].format(value=fmt_pct(v["percentile"]), years=v["years"])})
    if dividend_yield:
        out.append({"key": "dividend_yield", "label": labels["dividend_yield"], "what": gl["dividend_yield"]["what"],
                    "example": gl["dividend_yield"]["example"].format(per100k=f"{dividend_yield * 100_000:,.0f}")})
    return out


def about_copy(th: dict, copy: dict) -> dict[str, Any]:
    """Fill the about page with the thresholds actually in use."""
    h, v = th["health"], th["valuation"]
    pct = lambda x: f"{abs(x) * 100:g}%"  # noqa: E731
    fields = {
        "growth_green_revenue": pct(h["growth"]["green"]["revenue_yoy_above"]),
        "growth_red_revenue": pct(h["growth"]["red"]["revenue_yoy_below"]),
        "growth_red_eps": pct(h["growth"]["red"]["eps_ttm_yoy_below"]),
        "quality_green": f"{h['quality']['green_at_least']:g}",
        "quality_yellow": f"{h['quality']['yellow_at_least']:g}",
        "safety_green_debt": pct(h["safety"]["green"]["debt_ratio_below"]),
        "safety_green_current": pct(h["safety"]["green"]["current_ratio_above"]),
        "safety_red_debt": pct(h["safety"]["red"]["debt_ratio_above"]),
        "safety_red_current": pct(h["safety"]["red"]["current_ratio_below"]),
        "valuation_years": v["years"],
        "valuation_low": f"{v['low_below'] * 100:g}",
        "valuation_high": f"{v['high_above'] * 100:g}",
    }
    about = copy["about"]
    return {**about, "sections": [{"title": s["title"], "body": s["body"].format(**fields)} for s in about["sections"]],
            "cards": about_cards(h, v, copy)}


def about_cards(h: dict, v: dict, copy: dict) -> list[dict[str, Any]]:
    """Visual cards for the about page: each light's question, formula and red / yellow / green scale."""
    pct = lambda x: f"{x * 100:g}%"  # noqa: E731
    g, q, s, st = h["growth"], h["quality"], h["safety"], h["stability"]
    mid = copy["about"]["scale_middle"]
    seg = lambda *items: [{"tone": tone, "text": mid if text is None else text} for tone, text in items]  # noqa: E731
    scales = {
        "growth": [
            ("revenue_yoy", seg(("red", f"< {pct(g['red']['revenue_yoy_below'])}"), ("yellow", None), ("green", f"> {pct(g['green']['revenue_yoy_above'])}"))),
            ("eps_ttm_yoy", seg(("red", f"< {pct(g['red']['eps_ttm_yoy_below'])}"), ("yellow", None), ("green", f"> {pct(g['green']['eps_ttm_yoy_above'])}"))),
        ],
        "quality": [("ratio", seg(("red", f"< {q['yellow_at_least']:g}"), ("yellow", f"{q['yellow_at_least']:g}–{q['green_at_least']:g}"), ("green", f"≥ {q['green_at_least']:g}")))],
        "safety": [
            ("debt_ratio", seg(("green", f"< {pct(s['green']['debt_ratio_below'])}"), ("yellow", None), ("red", f"> {pct(s['red']['debt_ratio_above'])}"))),
            ("current_ratio", seg(("red", f"< {pct(s['red']['current_ratio_below'])}"), ("yellow", None), ("green", f"> {pct(s['green']['current_ratio_above'])}"))),
        ],
        "stability": [("positive_quarters", seg(("red", f"≤ {st['yellow_positive_quarters_at_least'] - 1} 季"), ("yellow", f"{st['yellow_positive_quarters_at_least']}–{st['green_positive_quarters'] - 1} 季"), ("green", f"{st['green_positive_quarters']} 季")))],
    }
    cards = copy["about"]["cards"]
    labels = copy["ui"]["value_labels"]
    return [{"key": k, **cards[k], "scales": [{"name": labels[m], "segments": sg} for m, sg in scales[k]]} for k in scales] + [{
        "key": "valuation", **cards["valuation"],
        # neutral zones: a historical position, not good or bad
        "scales": [{"name": copy["about"]["valuation_scale"], "segments": [
            {"tone": "low", "text": f"{copy['valuation']['labels']['low']} < {v['low_below'] * 100:g}%"},
            {"tone": "mid", "text": copy["valuation"]["labels"]["mid"]},
            {"tone": "high", "text": f"{copy['valuation']['labels']['high']} > {v['high_above'] * 100:g}%"},
        ]}],
    }]


PEER_FORMAT = {
    "revenue_yoy": fmt_pct, "eps_ttm_yoy": fmt_pct, "debt_ratio": fmt_pct, "current_ratio": fmt_pct,
    "ratio": fmt_times, "eps_ttm": lambda x: f"{x:,.2f} 元", "positive_quarters": lambda x: f"{x:g} 季",
}


def add_peer_comparison(docs, peers: dict, groups: dict, copy: dict) -> None:
    """Attach the peer group's (or industry's) median and rank to each health item (PLAN.md 4.2)."""
    sizes = {k: max((len(v) for v in metrics.values()), default=0) for k, metrics in peers.items()}
    for doc in docs:
        if not doc["supported"]:
            continue
        key = peer_key(doc, groups, sizes)
        doc["peer_group"] = key
        industry_values = peers.get(key, {})
        for item in doc["health"]:
            item["peers"] = {
                metric: c for metric in item["values"]
                if metric in PEER_FORMAT and (c := compare(doc["code"], industry_values.get(metric, {}), metric)) is not None
            }
            for metric, c in item["peers"].items():
                c["median_text"] = PEER_FORMAT[metric](c["median"])
            primary = item["peers"].get(PRIMARY_METRIC[item["dimension"]])
            if primary is None:
                item["peer_text"] = copy["ui"]["peer_insufficient"]
            elif primary["equal_share"] >= TIED_SHARE:
                item["peer_text"] = copy["ui"]["peer_line_tied"].format(
                    group=key, count=primary["count"], median=primary["median_text"], share=fmt_pct(primary["equal_share"]))
            else:
                item["peer_text"] = copy["ui"]["peer_line"].format(
                    group=key, count=primary["count"], median=primary["median_text"], share=fmt_pct(primary["better_share"]))


PEER_TABLE_SIZE = 6
# a peer group is listed in full up to this many members
GROUP_TABLE_SIZE = 10


def add_peer_tables(docs: dict, population: dict, groups: dict) -> None:
    """Side-by-side table of the stock's peer group (pipeline/config/themes.yaml), or of the largest
    same-industry stocks when it has no group, ordered by market value and always including the
    stock itself. Group members the site does not cover come from the exchanges' daily data
    (latest close, P/E and yield; no five-year position)."""
    shares = shares_by_code(load_companies(), load_tpex_companies())

    def row(d: dict) -> dict[str, Any]:
        v = d.get("valuation") or {}
        ok = v.get("available")
        return {"code": d["code"], "name": d["name"], "covered": True,
                "valuation_zone": v.get("zone") if ok else None,
                "valuation_percentile": v.get("percentile") if ok else None,
                "pe": v.get("current") if ok and v.get("metric") == "pe" else None,
                "dividend_yield": v.get("dividend_yield"), "value": d.get("latest_close", 0) * shares.get(d["code"], 0)}

    def outside(code: str, name: str) -> dict[str, Any] | None:
        days = DAILY.get(code)
        if not days:
            return None
        last = days[-1]
        y = last.get("dividend_yield")
        return {"code": code, "name": name, "covered": False, "valuation_zone": None, "valuation_percentile": None,
                "pe": last.get("per") or None, "dividend_yield": y / 100 if y is not None else None,
                "value": (last.get("close") or 0) * shares.get(code, 0)}

    names = {m["code"]: m["name"] for g in groups.values() for m in g.get("members", [])}
    by_industry: dict[str, list[dict]] = {}
    for d in population.values():
        if d.get("supported"):
            by_industry.setdefault(d["industry"], []).append(row(d))
    for doc in docs.values():
        if not doc["supported"]:
            doc["peer_table"] = []
            continue
        g = groups.get(doc["code"])
        rows: list[dict] = []
        if g:
            for code in g["codes"]:
                d = population.get(code)
                r = row(d) if d and d.get("supported") else outside(code, names.get(code, code))
                if r:
                    rows.append(r)
        if len(rows) >= 2:
            doc["peer_table_group"] = g["name"]
            size = GROUP_TABLE_SIZE
        else:
            rows = by_industry.get(doc["industry"], [])
            doc["peer_table_group"] = doc["industry"]
            size = PEER_TABLE_SIZE
        rows = sorted(rows, key=lambda r: -r["value"])
        if len(rows) < 2:
            doc["peer_table"] = []
            continue
        top = rows[:size]
        if doc["code"] not in {r["code"] for r in top}:
            top = rows[: size - 1] + [r for r in rows if r["code"] == doc["code"]]
        doc["peer_table"] = [{k: v for k, v in r.items() if k != "value"} for r in top]


def build_etf(etf: dict, client: FinMindClient, splits_all: list[dict], preview: list[dict], th: dict, copy: dict) -> dict[str, Any]:
    code = etf["code"]
    events = split_events(splits_all, code)
    prices = to_current_basis(series(price_rows_for(client, code), "close", positive_only=True), events)
    if prices.empty:
        raise ValueError("沒有價格資料")
    dividend_rows = dividend_rows_for(client, code)
    as_of = prices.index[-1]
    summary = etf_summary(prices, cash_series(dividend_rows, events), th["valuation"]["years"])
    # day change on the split-adjusted series, so a split day does not show as a fall
    change_pct = float(prices.iloc[-1] / prices.iloc[-2] - 1) if len(prices) > 1 else None
    return {
        "code": code,
        "name": etf["name"],
        "index": etf.get("index"),
        "fund_type": etf.get("fund_type"),
        "saving_rank": etf.get("rank"),
        "saving_accounts": etf.get("saving_accounts"),
        **summary,
        "change_pct": change_pct,
        "dividends": {
            "history": history_by_year(dividend_rows, DIVIDEND_HISTORY_YEARS, as_of),
            "yield": None,
            "next": next_ex_dividend(preview, code, as_of),
        },
        "share_events": [{"date": e.date.strftime("%Y-%m-%d"), "kind": e.kind, "ratio": e.ratio, "source": e.source} for e in events],
        "sources": copy["sources"],
        "disclaimer": copy["disclaimer"],
        "_dca": dca_payload(code, etf["name"], prices, dividend_rows, events),
    }


def write_etfs(client: FinMindClient, splits_all: list[dict], preview: list[dict], th: dict, copy: dict, failed: dict) -> None:
    ETF_DIR.mkdir(parents=True, exist_ok=True)
    rows = []
    for etf in load_etfs():
        try:
            doc = build_etf(etf, client, splits_all, preview, th, copy)
        except (FinMindError, ValueError, KeyError) as exc:
            failed[etf["code"]] = "資料尚未抓取（快取中沒有）" if isinstance(exc, FinMindError) else str(exc)
            log.warning("etf %s: %s", etf["code"], failed[etf["code"]])
            continue
        (DCA_DIR / f"{etf['code']}.json").write_text(json.dumps(doc.pop("_dca"), ensure_ascii=False), encoding="utf-8")
        (ETF_DIR / f"{etf['code']}.json").write_text(json.dumps(to_json(doc), ensure_ascii=False), encoding="utf-8")
        rows.append({k: doc[k] for k in ("code", "name", "index", "saving_rank", "close", "trailing_yield", "frequency", "payouts_12m", "change_pct")}
                    | {"one_year": doc["returns"]["one_year"]})
    (OUT_DIR / "etfs.json").write_text(json.dumps(to_json({"generated_at": date.today().isoformat(), "etfs": rows}), ensure_ascii=False), encoding="utf-8")


MARKET_VALUATION_HISTORY = PIPELINE / ".cache" / "exchange" / "market_valuation_history.json"


def market_valuation(agg: list[dict] | None, th: dict) -> dict[str, Any] | None:
    """Universe aggregate P/E and P/B position, plus the full-market days recorded so far.

    agg is None when only some stocks were rebuilt: the previous result is kept then.
    """
    if agg is None:
        path = OUT_DIR / "market.json"
        return json.loads(path.read_text(encoding="utf-8")).get("valuation") if path.exists() else None
    shares = shares_by_code(load_companies(), load_tpex_companies())
    result = universe_valuation([{**a, "shares": shares.get(a["code"])} for a in agg], th["valuation"])
    if result is None:
        # keep the last good result rather than publish an unrepresentative one
        log.warning("universe valuation not built; keeping the previous result")
        path = OUT_DIR / "market.json"
        return json.loads(path.read_text(encoding="utf-8")).get("valuation") if path.exists() else None
    missing = [a["code"] for a in agg if a["code"] not in shares]
    if missing:
        log.warning("universe valuation: no share count for %s", missing)
    history = json.loads(MARKET_VALUATION_HISTORY.read_text(encoding="utf-8")) if MARKET_VALUATION_HISTORY.exists() else {}
    days = sorted(history)
    result["full_market"] = {"latest": history[days[-1]], "days": len(days), "first": days[0]} if days else None
    log.info("universe valuation %s: P/E %s, P/B %s, %d of %d stocks, full-market days %d", result["as_of"],
             result["pe"] and round(result["pe"]["current"], 2), result["pb"] and round(result["pb"]["current"], 2),
             result["count"], result["universe_count"], len(days))
    return result


FUTURES_START = "2025-01-01"  # daily.py fetches from the same date (cache key)


def market_flows(client: FinMindClient, th: dict) -> tuple[dict | None, ...]:
    m = th["market"]
    try:
        margin, short = margin_and_short(client.total_margin(PRICES_START), m["margin_years"], m["balance_periods"])
    except FinMindError as exc:
        log.warning("margin totals not built: %s", exc)
        margin = short = None
    try:
        inst = client.total_institutional(PRICES_START)
        bp = tuple(m["balance_periods"])
        foreign = foreign_summary(inst, m["foreign_days"], tuple(m["foreign_sums"]), periods=bp, years=m["margin_years"])
        trust = foreign_summary(inst, m["foreign_days"], tuple(m["foreign_sums"]), TRUST, bp, m["margin_years"])
        dealer = foreign_summary(inst, m["foreign_days"], tuple(m["foreign_sums"]), DEALER, bp, m["margin_years"])
    except FinMindError as exc:
        log.warning("institutional totals not built: %s", exc)
        foreign = trust = dealer = None
    try:
        futures = futures_summary(client.futures_institutional(FUTURES_START), m["foreign_days"], m["recent_days"],
                                  tuple(m["balance_periods"]))
    except FinMindError as exc:
        log.warning("futures open interest not built: %s", exc)
        futures = None
    return margin, short, foreign, trust, dealer, futures


LONG_START = "2015-06-01"  # daily.py fetches TAIEX from the same date (cache key)
US_START = "2025-01-01"


def tpex_summary(tp: pd.Series, days: list[int]) -> dict[str, Any]:
    """OTC index: the day's move, the change over each period, and the closes behind the longest
    period (for the same period tabs as TAIEX on the market page)."""
    last = float(tp.iloc[-1])
    n = max(days) + 1
    year = tp[tp.index > tp.index[-1] - pd.DateOffset(years=1)]
    return {"close": last, "change": float(last - tp.iloc[-2]), "change_pct": float(last / tp.iloc[-2] - 1),
            "as_of": tp.index[-1].strftime("%Y-%m-%d"),
            "periods": [{"days": d, "change": float(last / tp.iloc[-1 - d] - 1)} for d in days if len(tp) > d],
            # one-year range for the report, like TAIEX (index_summary)
            "low_52w": float(year.min()), "high_52w": float(year.max()),
            "closes": [{"date": i.strftime("%Y-%m-%d"), "close": float(v)} for i, v in tp.iloc[-n:].items()]}


def market_facts(client: FinMindClient, th: dict, doc: dict) -> dict[str, Any]:
    """Period positions, US indices and VIX, the week's calendar and fact sentences."""
    copy = load_config()[1]
    out: dict[str, Any] = {}
    try:
        taiex = series(client.prices(MARKET_INDEX, LONG_START), "close", positive_only=True)
        out["periods"] = {"items": period_positions(taiex, th["periods"]["days"], th["periods"]["history_years"]),
                          "years": th["periods"]["history_years"], "as_of": taiex.index[-1].strftime("%Y-%m-%d")}
    except FinMindError as exc:
        log.warning("period positions not built: %s", exc)
        taiex, out["periods"] = None, None
    us: dict[str, pd.Series] = {}
    for sym in [*th["us_indices"], th["us_vix"]]:
        try:
            us[sym] = series(client.us_price(sym, US_START), "Close", positive_only=True)
        except FinMindError as exc:
            log.warning("%s not built: %s", sym, exc)
    out["us"] = [{"symbol": s, "name": n, **c} for s, n in th["us_indices"].items() if s in us and (c := recent_change(us[s], 5))]
    vix = us.get(th["us_vix"])
    out["vix"] = recent_change(vix, 5) if vix is not None else None
    cal = yaml.safe_load((PIPELINE / "config" / "econ_calendar.yaml").read_text(encoding="utf-8"))["events"]
    out["calendar"] = week_calendar(cal, date.today())
    try:
        inst = client.total_institutional(PRICES_START)
        net = pd.Series({pd.Timestamp(d): 0.0 for d in {r["date"] for r in inst}}).sort_index()
        for r in inst:
            if r["name"] in ("Foreign_Investor", "Foreign_Dealer_Self"):
                net[pd.Timestamp(r["date"])] += float(r["buy"]) - float(r["sell"])
        foreign_streak = streak(net)
    except FinMindError:
        foreign_streak = None
    weeks = {"taiex_week": week_change(taiex) if taiex is not None else None,
             "vix_week": week_change(vix) if vix is not None else None,
             "spx_week": week_change(us["^GSPC"]) if "^GSPC" in us else None}
    streak_min = th["events"]["streak_min_days"]
    out["events"] = fact_sentences(**weeks, foreign_streak=foreign_streak, calendar=out["calendar"], streak_min=streak_min, copy=copy)
    mv = doc.get("valuation") or {}
    rules = load_rules()
    vix_pct = _pr(vix, float(vix.iloc[-1])) if vix is not None and len(vix) > 20 else None
    out["vix_position"] = ({"percentile": vix_pct, "since": vix.index[0].strftime("%Y-%m-%d"), "prev": float(vix.iloc[-2]),
                            "year_ends": year_ends(vix)}
                           if vix_pct is not None else None)
    out["alerts"] = preset_alerts(pe=mv.get("pe"), pb=mv.get("pb"), margin=doc.get("margin"), short=doc.get("short"),
                                  vix_pct=vix_pct, vix_value=float(vix.iloc[-1]) if vix is not None else None,
                                  vix_since=out["vix_position"]["since"] if out["vix_position"] else None,
                                  foreign_streak=foreign_streak, periods=(out["periods"] or {}).get("items", []),
                                  cfg=th["alerts"], rules=rules, copy=copy)
    # three months of scheduled events (spec 5.3)
    universe_names = {s["code"]: s["name"] for s in load_universe()}
    out["events_3m"] = upcoming_events(cal, load_ex_dividend_preview()[1], universe_names, date.today(), EVENTS_AHEAD_DAYS, 7)
    # OTC index for the report
    try:
        tp = series(client.prices("TPEx", US_START), "close", positive_only=True)
        out["tpex"] = tpex_summary(tp, th["periods"]["days"])
        write_index_kline(client, "TPEx", US_START, with_foreign=False)
    except (FinMindError, IndexError) as exc:
        log.warning("TPEx index not built: %s", exc)
        out["tpex"], tp = None, None
    others = {"tpex": tp, "dji": us.get("^DJI"), "ixic": us.get("^IXIC"), "sox": us.get("^SOX")}
    out["week"] = week_facts(**weeks, foreign_streak=foreign_streak, streak_min=streak_min,
                             others={k: week_change(s) if s is not None else None for k, s in others.items()})
    # every data date on the page, so readers can see which source is how fresh
    out["dates"] = {k: v for k, v in {
        "quotes": (doc.get("index") or {}).get("as_of"), "valuation": mv.get("as_of"), "margin": (doc.get("margin") or {}).get("as_of"),
        "foreign": (doc.get("foreign") or {}).get("as_of"), "futures": (doc.get("futures") or {}).get("as_of"),
        "us": out["us"][0]["as_of"] if out["us"] else None, "periods": (out["periods"] or {}).get("as_of"),
        "short": (doc.get("short") or {}).get("as_of"),
    }.items() if v}
    return out


def add_statuses(doc: dict) -> None:
    """Attach the badge (level, words, ⓘ text) from the single status function to each indicator (spec 4.2)."""
    rules = load_rules()
    st = lambda key, v: indicator_status(key, v, rules)  # noqa: E731
    mv = doc.get("valuation") or {}
    for k, key in (("pe", "market_pe"), ("pb", "market_pb")):
        if mv.get(k):
            mv[k]["status"] = st(key, mv[k]["percentile"])
    if doc.get("thermometer"):
        doc["thermometer"]["status"] = st("thermometer", doc["thermometer"]["median"])
    if doc.get("cycle"):
        doc["cycle"]["status"] = st("cycle_signal", doc["cycle"]["score"])
    if doc.get("vix_position"):
        doc["vix_position"]["status"] = st("us_vix", doc["vix_position"]["percentile"])
    for key, rule, change_rule in (("margin", "margin_balance", "margin_change"), ("short", "short_balance", "short_change")):
        b = doc.get(key)
        if b:
            b["status"] = st(rule, b["percentile"])
            for p in b["periods"]:
                p["status"] = st(change_rule, p["percentile"])
    for p in (doc.get("periods") or {}).get("items", []):
        p["status"] = st("index_move", p["percentile"])


REPORT_DIR = PIPELINE / ".cache" / "reports"


def market_report(doc: dict, stocks_docs: list[dict]) -> dict[str, Any] | None:
    """Daily report (spec 5.2): template from site data, AI-rewritten when a key is set and the checks pass.
    Saved per data day; if building fails, the last good report is shown and marked."""
    copy = load_config()[1]
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    try:
        report = build_report(doc, doc.get("tpex"), earnings_snapshot(stocks_docs), copy)
        report.update(as_of=(doc.get("index") or {}).get("as_of"), generated_at=datetime.now().isoformat(timespec="minutes"),
                      source="template", stale=False)
        if os.environ.get("ANTHROPIC_API_KEY"):
            try:
                import anthropic

                from summarize.market_report import analyze
                analysed = analyze(report, home_news()["categories"], anthropic.Anthropic(), load_summary_config()["model"], copy)
                if analysed is not report:
                    report = {**analysed, "source": "ai"}
            except Exception as exc:  # noqa: BLE001 - the template report stays valid
                log.warning("report rewrite failed, keeping the template: %s", exc)
        (REPORT_DIR / f"{report['as_of']}.json").write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")
        return report
    except Exception as exc:  # noqa: BLE001 - spec 5.2: show the previous day's report, marked
        log.warning("report not built: %s", exc)
        saved = sorted(REPORT_DIR.glob("*.json"))
        return {**json.loads(saved[-1].read_text(encoding="utf-8")), "stale": True} if saved else None


def write_index_kline(client: FinMindClient, index: str = MARKET_INDEX, start: str = PRICES_START,
                      with_foreign: bool = True) -> None:
    """kline/{index}.json for the index detail page: daily candles with turnover, plus foreign net buy
    for TAIEX (the listed-market total; there is no OTC-only figure, so TPEx has none)."""
    foreign: dict[str, float] = {}
    if with_foreign:
        try:
            for r in client.total_institutional(PRICES_START):
                if r["name"] in FOREIGN:
                    foreign[r["date"]] = foreign.get(r["date"], 0.0) + float(r["buy"]) - float(r["sell"])
        except FinMindError as exc:
            log.warning("foreign net buy for the index chart not read: %s", exc)
    payload = index_kline_payload(client.prices(index, start), foreign)
    KLINE_DIR.mkdir(parents=True, exist_ok=True)
    (KLINE_DIR / f"{index}.json").write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")


def write_market(client: FinMindClient, stocks: list[dict], th: dict, agg: list[dict] | None, stocks_docs: list[dict] | None = None) -> None:
    """market.json: index facts, valuation thermometer and industry overview from the built stocks,
    plus the aggregate market valuation, margin and foreign flows, and the business cycle signal."""
    doc: dict[str, Any] = {"generated_at": date.today().isoformat()}
    try:
        close = series(client.prices(MARKET_INDEX, PRICES_START), "close", positive_only=True)
        tr = series(client.total_return_index(MARKET_INDEX, PRICES_START), "price", positive_only=True)
        doc["index"] = index_summary(close, tr, th["valuation"]["years"])
        write_index_kline(client)
    except FinMindError as exc:
        log.warning("market index not built: %s", exc)
        doc["index"] = None
    pct = [s["valuation"]["percentile"] if s.get("valuation") else None for s in stocks]
    doc["thermometer"] = thermometer(pct, th["valuation"])
    doc["industries"] = industry_overview(
        ({"industry": s["industry"], "percentile": s["valuation"]["percentile"] if s.get("valuation") else None} for s in stocks),
        th["valuation"],
    )
    doc["low_below"], doc["high_above"] = th["valuation"]["low_below"], th["valuation"]["high_above"]
    doc["attribution"] = build_attribution(th)
    doc["industry_map"] = industry_map(
        doc["industries"],
        stocks_docs or [],
        doc["attribution"]["industries"] if doc["attribution"] else None,
        th["industry_map"]["min_count"],
        doc["attribution"]["as_of"] if doc["attribution"] else doc["generated_at"],
    )
    themes = yaml.safe_load((PIPELINE / "config" / "themes.yaml").read_text(encoding="utf-8"))["themes"]
    doc["industry_map"]["themes"] = theme_tiles(themes, stocks_docs or [], th["valuation"])
    doc["valuation"] = market_valuation(agg, th)
    doc["margin"], doc["short"], doc["foreign"], doc["trust"], doc["dealer"], doc["futures"] = market_flows(client, th)
    doc["cycle"] = cycle_summary(load_business_cycle(), th["market"]["cycle_months"])
    doc.update(market_facts(client, th, doc))
    add_statuses(doc)
    doc["report"] = market_report(doc, stocks_docs or [])
    (OUT_DIR / "market.json").write_text(json.dumps(to_json(doc), ensure_ascii=False), encoding="utf-8")


def build_attribution(th: dict) -> dict[str, Any] | None:
    """TAIEX change split into stocks and industries for the newest saved day, or None if it does not reconcile."""
    day = latest_saved_date()
    industries = yaml.safe_load((PIPELINE / "config" / "twse_industries.yaml").read_text(encoding="utf-8"))
    quotes = {c: r for c, r in load_day(day).items() if "change" in r} if day else {}
    result = attribute(quotes, load_companies(), load_index(), industries, th["attribution"])
    if result is None:
        log.warning("TAIEX attribution not published for %s (inputs not the same day, or total does not reconcile)", day)
    else:
        log.info("TAIEX attribution %s: official %+.2f, stocks sum %+.2f, residual %+.2f; unverified industries %s",
                 result["as_of"], result["change"], result["attributed"], result["residual"], result["unverified_industries"] or "none")
    return result


# market page "events ahead": one month (the field keeps its older name events_3m)
EVENTS_AHEAD_DAYS = 31
HOLDINGS_DAYS = 30


def home_news() -> dict[str, Any]:
    """Headlines for the home page's four news categories (config/news.yaml): allowed outlets, no
    advice or tip words, one headline per story."""
    cfg = yaml.safe_load((PIPELINE / "config" / "news.yaml").read_text(encoding="utf-8"))
    # the headlines' own fetch time, not the announcements run (they are fetched at different times)
    updated = news_fetched_at()
    now = datetime.now().strftime("%Y-%m-%dT%H:%M")
    banned = json.loads(BANNED_TERMS.read_text(encoding="utf-8"))["advice"]
    return {"updated_at": updated, "categories": pick_news(load_news(), now, cfg, banned)}


def holdings_info(preview: list[dict]) -> dict[str, dict[str, Any]]:
    """Per code, for the home holdings module: material announcements in the last 30 days and the
    ex-dividend date when one is announced within the next 30 days."""
    today = date.today()
    out: dict[str, dict[str, Any]] = {}
    for a in load_announcements((today - timedelta(days=HOLDINGS_DAYS)).isoformat()):
        out.setdefault(a["code"], {"news_30d": 0, "ex": None})["news_30d"] += 1
    end = (today + timedelta(days=HOLDINGS_DAYS)).isoformat()
    for r in sorted(preview, key=lambda r: r["ex_date"], reverse=True):
        if today.isoformat() <= r["ex_date"] <= end:
            out.setdefault(r["code"], {"news_30d": 0, "ex": None})["ex"] = {"date": r["ex_date"], "cash": r["cash"] or None}
    return out


def write_brief(holdings: dict[str, dict[str, Any]], th: dict, copy: dict) -> None:
    """daily_brief.json for the AI assistant page, from the documents on disk (so stocks not
    rebuilt in this run keep their last facts)."""
    today = date.today()
    out: dict[str, dict[str, Any]] = {}
    sources: dict[str, tuple[str, str]] = {}
    docs: dict[str, dict[str, Any]] = {}
    for s in load_universe():
        path = OUT_DIR / f"{s['code']}.json"
        if path.exists():
            doc = docs[s["code"]] = json.loads(path.read_text(encoding="utf-8"))
            brief = out[s["code"]] = stock_brief(doc, holdings.get(s["code"], {}).get("ex"), today, th["brief"], copy["brief"])
            if brief["date"]:
                sources[s["code"]] = (brief["date"], json.dumps(stock_daily.facts(doc, brief), ensure_ascii=False))
    if os.environ.get("ANTHROPIC_API_KEY"):
        try:
            import anthropic
            log.info("stock summaries: %s", stock_daily.run(anthropic.Anthropic(), sources, stock_daily.load_config()))
        except Exception as exc:  # noqa: BLE001 - the template brief stays valid
            log.warning("stock summaries failed, keeping the template: %s", exc)
    for code in sources:
        out[code]["ai"] = stock_daily.points_for(code, out[code]["date"])
    for path in sorted(ETF_DIR.glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        docs[doc["code"]] = doc
        out[doc["code"]] = etf_brief(doc, holdings.get(doc["code"], {}).get("ex"), today, th["brief"], copy["brief"])
    dates = [b["date"] for b in out.values() if b["date"]]
    as_of = max(dates) if dates else None
    # the charts share one set of trading days: the index's, up to the day of the stock prices
    index = json.loads((KLINE_DIR / f"{MARKET_INDEX}.json").read_text(encoding="utf-8"))
    days = [(d, c) for d, c in zip(index["date"], index["close"]) if as_of and d <= as_of][-(th["brief"]["chart_days"] + 1):]
    for code, doc in docs.items():
        path = DCA_DIR / f"{code}.json"
        history = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
        out[code]["chart"] = chart_facts(doc, history, [d for d, _ in days])
    body = {"generated_at": datetime.now().isoformat(timespec="minutes"), "as_of": as_of,
            "days": [d for d, _ in days], "index": [c for _, c in days], "stocks": out}
    (OUT_DIR / "daily_brief.json").write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")


def news_by_code() -> dict[str, list[dict[str, Any]]]:
    """Recent material announcements per stock, newest first, with the AI summary when it passed the checks."""
    cfg = load_summary_config()
    since = (date.today() - timedelta(days=cfg["window_days"])).isoformat()
    out: dict[str, list[dict[str, Any]]] = {}
    for a in sorted(load_announcements(since), key=lambda a: (a["date"], a["time"]), reverse=True):
        items = out.setdefault(a["code"], [])
        if len(items) >= cfg["show_per_stock"]:
            continue
        record = load_summary(a["id"])
        ok = record is not None and record["status"] == "ok"
        items.append({
            "date": a["date"], "time": a["time"], "subject": a["subject"], "clause": a["clause"], "body": a["body"],
            "summary": summary_lines(record["summary"]) if ok else None,
        })
    return out


def quotes_date(index_day: str | None) -> str | None:
    """The day whose close is on the site: the index and both markets' quote tables (the valuation
    tables follow in the evening). The index
    is published before the stock tables, so on its own it would mark the day done too early."""
    if index_day is None or is_priced(index_day):
        return index_day
    earlier = [d for d in saved_dates() if d < index_day]
    return earlier[-1] if earlier else index_day


def write_status() -> None:
    """status.json for the "data update delayed" notice (spec 7.3): the data date of each source,
    when the news last updated, market holidays around today, and the last result of each
    scheduled task. The site compares these with the current time."""
    market = json.loads((OUT_DIR / "market.json").read_text(encoding="utf-8"))
    news = json.loads((OUT_DIR / "home_news.json").read_text(encoding="utf-8"))
    runs = PIPELINE / ".cache" / "run_status.json"
    lo, hi = (date.today() - timedelta(days=30)).isoformat(), (date.today() + timedelta(days=60)).isoformat()
    status = {
        "generated_at": datetime.now().strftime("%Y-%m-%dT%H:%M"),
        "dates": {
            "quotes": quotes_date(market["dates"].get("quotes")),
            **{k: market["dates"].get(k) for k in ("margin", "foreign")},
        },
        "news_updated_at": news.get("updated_at"),
        "holidays": [d for d in load_holidays() if lo <= d <= hi],
        "runs": json.loads(runs.read_text(encoding="utf-8")) if runs.exists() else {},
    }
    (OUT_DIR / "status.json").write_text(json.dumps(status, ensure_ascii=False), encoding="utf-8")


def english_abbr() -> dict[str, str]:
    """English short name per code for the badge: the official abbreviation, or config/logos.yaml's."""
    out = {r["公司代號"]: r.get("英文簡稱") or "" for r in load_companies()}
    out.update({r["SecuritiesCompanyCode"]: r.get("Symbol") or "" for r in load_tpex_companies()})
    cfg = yaml.safe_load((PIPELINE / "config" / "logos.yaml").read_text(encoding="utf-8")) or {}
    out.update({str(k): v for k, v in (cfg.get("abbr") or {}).items()})
    return {k: " ".join(v.split()) for k, v in out.items() if v and v.strip()}


ENGLISH_ABBR = english_abbr()


def logo_path(code: str) -> str | None:
    """Site path of the company's website logo saved by logos.py, if any."""
    for ext in ("svg", "png"):
        if (LOGO_DIR / f"{code}.{ext}").exists():
            return f"/logos/{code}.{ext}"
    return None


def signals(doc: dict[str, Any]) -> dict[str, Any]:
    """Compact facts for the watchlist horizon views (day / short / long term) in index.json."""
    t, c, r = doc.get("technical") or {}, doc.get("chips") or {}, doc.get("risk") or {}
    ma = {m["days"]: m["gap"] for m in t.get("ma", [])}
    return {
        "amplitude": t.get("amplitude"),
        "volume_ratio": t.get("volume_ratio"),
        "ret": t.get("returns"),
        "ma5_gap": ma.get(5),
        "ma20_gap": ma.get(20),
        "ma60_gap": ma.get(60),
        "year_position": t.get("year_position"),
        "foreign_5d": (c.get("net") or {}).get("foreign", {}).get("5"),
        "trust_5d": (c.get("net") or {}).get("trust", {}).get("5"),
        "margin_5d": ((c.get("margin") or {}).get("change") or {}).get("5"),
        "volatility": r.get("volatility"),
    }


def to_json(obj: Any) -> Any:
    if isinstance(obj, float) and pd.isna(obj):
        return None
    if isinstance(obj, dict):
        return {k: to_json(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [to_json(v) for v in obj]
    return obj


# official industry codes missing from twse_industries.yaml (no TWSE sector index)
EXTRA_INDUSTRIES = {"32": "文化創意", "33": "農業科技", "34": "電子商務", "91": "存託憑證"}


INDUSTRY_METRICS = ("operating_margin", "revenue_yoy", "revenue_qoq", "profit_yoy", "profit_qoq", "forward_pe", "fcf",
                    "fcf_margin", "eps_ttm_yoy", "peg", "roe")


def write_groups(population: dict) -> None:
    """groups.json: every listed and OTC company with its groups (primary first), trailing-four-quarter
    EPS and gross margin (MOPS summaries) and the latest exchange P/E; one tile per group with its
    average P/E, ordered from high to low."""
    names = yaml.safe_load((PIPELINE / "config" / "twse_industries.yaml").read_text(encoding="utf-8")) | EXTRA_INDUSTRIES
    themes = yaml.safe_load((PIPELINE / "config" / "themes.yaml").read_text(encoding="utf-8"))["themes"]
    companies = [{"code": c["公司代號"].strip(), "name": c["公司簡稱"].strip(), "industry_code": c["產業別"].strip(), "market": "twse"}
                 for c in load_companies()]
    companies += [{"code": c["SecuritiesCompanyCode"].strip(), "name": c["CompanyAbbreviation"].strip(),
                   "industry_code": c["SecuritiesIndustryCode"].strip(), "market": "tpex"} for c in load_tpex_companies()]
    rows = memberships(companies, themes)

    latest = mops_summary.last_ended_quarter(date.today())
    tables: dict[tuple[int, int], dict] = {}
    def table(p):
        return tables.setdefault(p, mops_summary.load(p))
    balances: dict[tuple[int, int], dict] = {}
    def balance(p):
        return balances.setdefault(p, mops_summary.load(p, "balance"))
    shares = shares_by_code(load_companies(), load_tpex_companies())
    stocks, values, missing = {}, {}, []
    years = mops_summary.history_years(date.today())
    rules = load_config()[0]["industry_outlook"]["lifecycle"]
    annual = {y: {code: r.get("revenue") for code, r in table((y, 4)).items()} for y in years}
    ttm_now, ttm_ago = {}, {}
    for c in companies:
        code = c["code"]
        period = next((p for p in (latest, mops_summary.previous(latest))
                       if (table(p).get(code) or {}).get("eps") is not None), None)
        m = {"eps": None, "gross_margin": None}
        last = (DAILY.get(code) or [{}])[-1]
        fcf = (population.get(code) or {}).get("fcf_ttm")
        fcf_label = (population.get(code) or {}).get("fcf_period")
        fcf_period = (int(fcf_label[:4]), int(fcf_label[-1])) if fcf_label else None
        im = {k: None for k in INDUSTRY_METRICS}
        if period:
            y, q = period
            m = ttm_metrics(table(period)[code], table((y - 1, 4)).get(code), table((y - 1, q)).get(code), q)
            ytd = {p: table(p).get(code) for p in mops_summary.periods_needed(date.today())}
            equity = (balance(period).get(code) or {}).get("equity")
            im = industry_metrics(ytd, period, equity, last.get("close"), fcf, fcf_period)
            for out, (ty, tq) in ((ttm_now, period), (ttm_ago, (y - 1, q))):
                out[code] = ttm_from_ytd((table((ty, tq)).get(code) or {}).get("revenue"),
                                         (table((ty - 1, 4)).get(code) or {}).get("revenue"),
                                         (table((ty - 1, tq)).get(code) or {}).get("revenue"), tq)
        else:
            missing.append(code)
        stocks[code] = {"name": c["name"], "market": c["market"], "pe": last.get("per") or None,
                        "eps": round(m["eps"], 2) if m["eps"] is not None else None,
                        "gross_margin": round(m["gross_margin"], 4) if m["gross_margin"] is not None else None, "period": f"{period[0]}Q{period[1]}" if period else None,
                        "fcf_period": fcf_label if fcf is not None else None,
                        **{k: (round(v) if k == "fcf" else round(v, 4)) if v is not None else None for k, v in im.items()},
                        "groups": stock_groups(code, rows), "covered": code in population}
        stocks[code].update(own_figures(population.get(code), stocks[code]["period"]))
        values[code] = (last.get("close") or 0) * shares.get(code, 0)
    groups = [{"key": official_key(k), "name": v, "kind": "official"} for k, v in names.items()]
    groups += [{"key": t["key"], "name": t["name"], "note": t.get("note"), "kind": "ai"} for t in themes]
    groups += [{"key": TRANSFORM_KEY, "name": "傳產轉型 AI", "kind": "tag"}, {"key": KY_KEY, "name": "KY 股", "kind": "tag"}]
    tiles = group_tiles(groups, rows, stocks)
    for t in tiles:
        t["members"] = sorted((r["code"] for r in rows if r["group"] == t["key"]), key=lambda c: -values.get(c, 0))
        rev = group_revenue(t["members"], annual, ttm_now, ttm_ago, years)
        t["lifecycle"] = rev and {**rev, "stage": lifecycle_stage(rev, rules)}
    basis = {(r["code"], r["group"]): {k: r[k] for k in ("basis", "source") if k in r} for r in rows if "basis" in r}
    dates = [d[-1]["date"] for d in DAILY.values() if d]
    doc = {"as_of": max(dates) if dates else None, "groups": tiles, "stocks": stocks,
           "basis": [{"code": c, "group": g, **v} for (c, g), v in basis.items()]}
    (OUT_DIR / "groups.json").write_text(json.dumps(to_json(doc), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log.info("groups: %d companies in %d groups, %d without quarterly summary", len(stocks), len(tiles), len(missing))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    th, copy = load_config()
    client = FinMindClient(offline=True)
    DAILY.update(load_overlay())
    global DIRECTORS
    DIRECTORS = load_directors()
    OFFICIAL_CASH.update(load_official_cash())
    splits_all = client.splits(EVENTS_START)
    _, preview = load_ex_dividend_preview()
    DCA_DIR.mkdir(parents=True, exist_ok=True)
    KLINE_DIR.mkdir(parents=True, exist_ok=True)
    for code, name in BENCHMARKS.items():
        try:
            (DCA_DIR / f"{code}.json").write_text(json.dumps(build_benchmark(code, name, client, splits_all), ensure_ascii=False), encoding="utf-8")
        except FinMindError as exc:
            log.warning("benchmark %s not built: %s", code, exc)
    universe = [s for s in load_universe() if not args.codes or s["code"] in args.codes]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    docs, failed = {}, {}
    for stock in universe:
        try:
            docs[stock["code"]] = build_stock(stock, client, splits_all, preview, th, copy)
        except (FinMindError, ValueError, KeyError) as exc:
            reason = "資料尚未抓取（快取中沒有）" if isinstance(exc, FinMindError) else str(exc)
            failed[stock["code"]] = reason
            log.warning("%s %s: %s", stock["code"], stock["name"], reason)

    # peers need every stock: include documents written by earlier runs for codes not rebuilt now
    population = dict(docs)
    for s in load_universe():
        path = OUT_DIR / f"{s['code']}.json"
        if s["code"] not in population and path.exists():
            population[s["code"]] = json.loads(path.read_text(encoding="utf-8"))
    themes = yaml.safe_load((PIPELINE / "config" / "themes.yaml").read_text(encoding="utf-8"))["themes"]
    groups = peer_groups(themes)
    for g in groups.values():
        g.setdefault("members", next(t["members"] for t in themes if t["key"] == g["key"]))
    add_peer_comparison(docs.values(), peer_values(population.values(), groups), groups, copy)
    add_peer_tables(docs, population, groups)
    for doc in docs.values():
        g = groups.get(doc["code"])
        codes = set(g["codes"]) if g else None
        members = [d for d in population.values() if d.get("supported")
                   and (d["code"] in codes if codes else d["industry"] == doc["industry"])]
        doc["group_risk"] = group_risk(doc["code"], members)
        if doc["group_risk"]:
            doc["group_risk"]["name"] = g["name"] if g else doc["industry"]

    built, agg = [], []
    news = news_by_code()
    shares = shares_by_code(load_companies(), load_tpex_companies())
    for code, doc in docs.items():
        doc["news"] = news.get(code, [])
        (DCA_DIR / f"{code}.json").write_text(json.dumps(doc.pop("_dca"), ensure_ascii=False), encoding="utf-8")
        (KLINE_DIR / f"{code}.json").write_text(json.dumps(doc.pop("_kline"), separators=(",", ":")), encoding="utf-8")
        totals = doc.pop("_agg")
        # the market P/E is defined on the index constituents (docs/data-sources.md A.8); the other
        # covered stocks would change its meaning and its five-year position
        if doc["index"]:
            agg.append(totals)
        (OUT_DIR / f"{code}.json").write_text(json.dumps(to_json(doc), ensure_ascii=False), encoding="utf-8")
        v = doc["valuation"]
        built.append({
            "code": doc["code"], "name": doc["name"], "industry": doc["industry"], "index": doc["index"],
            "market": doc["market"], "supported": doc["supported"],
            "close": doc["latest_close"],
            "change_pct": doc["price"]["change_pct"] if "price" in doc else None,
            "market_value": round(doc["latest_close"] * shares[code]) if code in shares else None,
            "logo": doc.get("logo"),
            "abbr": doc.get("abbr"),
            "signals": signals(doc),
            "dividend_yield": v["dividend_yield"],
            "valuation": {"zone": v["zone"], "percentile": v["percentile"], "metric": v["metric"]} if v["available"] else None,
        })

    # keep stocks built in earlier runs when only some codes were rebuilt
    index_path = OUT_DIR / "index.json"
    if args.codes and index_path.exists():
        previous = {s["code"]: s for s in json.loads(index_path.read_text(encoding="utf-8"))["stocks"]}
        previous.update({s["code"]: s for s in built})
        built = sorted(previous.values(), key=lambda s: s["code"])
    index_path.write_text(json.dumps({"generated_at": date.today().isoformat(), "stocks": built}, ensure_ascii=False), encoding="utf-8")
    write_market(client, built, th, None if args.codes else agg, list(population.values()))
    write_groups(population)
    holdings = holdings_info(preview)
    (OUT_DIR / "home_holdings.json").write_text(json.dumps(holdings, ensure_ascii=False), encoding="utf-8")
    (OUT_DIR / "home_news.json").write_text(json.dumps(home_news(), ensure_ascii=False), encoding="utf-8")
    write_etfs(client, splits_all, preview, th, copy, failed)
    write_brief(holdings, th, copy)

    write_status()

    ui = {k: copy[k] for k in ("dimensions", "disclaimer", "sources", "unsupported", "ui", "guide")}
    ui["about"] = about_copy(th, copy)
    (OUT_DIR / "copy.json").write_text(json.dumps(ui, ensure_ascii=False), encoding="utf-8")

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps({"built": len(built), "failed": failed}, ensure_ascii=False, indent=1), encoding="utf-8")
    log.info("built %d stocks, failed %d", len(built), len(failed))


if __name__ == "__main__":
    main()
