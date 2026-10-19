"""Common share count from the exchanges' listed company tables. Pure functions.

Common shares = paid-in capital / NT$ par value - preferred shares. Returns None when
the par value is not in NT$ (depositary receipts) or the company has no par value,
because the share count cannot be derived from paid-in capital then.
"""

from __future__ import annotations

import re
from typing import Any

_NTD_PAR = re.compile(r"新台幣\s*([\d.]+)\s*元")

# (code, par value, paid-in capital, preferred shares) field names per table
TWSE_FIELDS = ("公司代號", "普通股每股面額", "實收資本額", "特別股")  # t187ap03_L
TPEX_FIELDS = ("SecuritiesCompanyCode", "ParValueOfCommonStock", "Paidin.Capital.NTDollars", "PreferredStock.shares")  # mopsfin_t187ap03_O


def _num(value: Any) -> float | None:
    s = str(value or "").replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return None


def common_shares(company: dict[str, Any], fields: tuple[str, str, str, str] = TWSE_FIELDS) -> float | None:
    _, par_key, capital_key, preferred_key = fields
    m = _NTD_PAR.search(company.get(par_key, ""))
    capital = _num(company.get(capital_key))
    if not m or not capital:
        return None
    par = float(m.group(1))
    if par <= 0:
        return None
    shares = capital / par - (_num(company.get(preferred_key)) or 0.0)
    return shares if shares > 0 else None


def shares_by_code(twse: list[dict[str, Any]], tpex: list[dict[str, Any]]) -> dict[str, float]:
    """{code: common shares} from both tables; companies whose shares cannot be derived are left out."""
    out: dict[str, float] = {}
    for rows, fields in ((twse, TWSE_FIELDS), (tpex, TPEX_FIELDS)):
        for c in rows:
            shares = common_shares(c, fields)
            if shares is not None:
                out[str(c.get(fields[0], "")).strip()] = shares
    return out
