"""Holder distribution for the chips tab (籌碼分布): who holds the issued shares. Pure function.

Official holdings exist only for foreign investors (daily), directors and supervisors (monthly)
and margin / short balances (daily). Investment trusts and dealers publish no holdings, so they
are reported as net buying over the last days instead of a share of the pie. The categories can
overlap (a foreign company on the board counts in both), which the page states."""

from __future__ import annotations

from typing import Any

LOT = 1000


def _row_before(rows: list[dict], days: int) -> dict | None:
    """The row `days` trading days before the last one (or the earliest available)."""
    if len(rows) < 2:
        return None
    return rows[max(0, len(rows) - 1 - days)]


def holder_distribution(foreign_rows: list[dict], directors: tuple[str, dict[str, int]] | None,
                        directors_prev: tuple[str, dict[str, int]] | None, chips: dict[str, Any] | None,
                        code: str, change_days: int = 5) -> dict[str, Any] | None:
    """`foreign_rows`: FinMind TaiwanStockShareholding rows (sorted by date); `directors`: (month,
    {code: shares}) snapshots; `chips`: the stock's chip_summary (margin balances in lots, net
    buying in lots). Shares are converted to lots; ratios are of the issued shares."""
    rows = sorted((r for r in foreign_rows if r.get("NumberOfSharesIssued")), key=lambda r: r["date"])
    if not rows:
        return None
    last = rows[-1]
    issued = float(last["NumberOfSharesIssued"])
    issued_lots = issued / LOT
    before = _row_before(rows, change_days)
    slices: list[dict[str, Any]] = []

    foreign = float(last["ForeignInvestmentShares"])
    slices.append({
        "key": "foreign", "lots": foreign / LOT, "ratio": foreign / issued,
        "change_lots": (foreign - float(before["ForeignInvestmentShares"])) / LOT if before else None,
        "date": last["date"],
    })
    if directors and code in directors[1]:
        held = float(directors[1][code])
        prev = directors_prev[1].get(code) if directors_prev else None
        slices.append({
            "key": "directors", "lots": held / LOT, "ratio": held / issued,
            "change_lots": (held - prev) / LOT if prev is not None else None,
            "date": directors[0],
        })
    m = (chips or {}).get("margin")
    if m:
        for key, field, change in (("margin", "balance", "change"), ("short", "short", "short_change")):
            lots = float(m[field])
            slices.append({
                "key": key, "lots": lots, "ratio": lots / issued_lots,
                "change_lots": (m.get(change) or {}).get(str(change_days)),
                "date": (chips or {}).get("date"),
            })
    covered = sum(s["ratio"] for s in slices)
    net = (chips or {}).get("net") or {}
    return {
        "date": last["date"],
        "issued_lots": issued_lots,
        "change_days": change_days,
        "slices": slices,
        # the rest of the issued shares: other domestic holders (individuals, companies, funds)
        "other_ratio": max(0.0, 1 - covered),
        "flows": {k: (net.get(k) or {}).get(str(change_days)) for k in ("trust", "dealer")},
    }
