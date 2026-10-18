"""Probe FinMind (https://finmindtrade.com/) as a fallback source.

Runs anonymously unless FINMIND_TOKEN is set. Checks the datasets that cover
gaps in the official sources (cash flow, splits, dividends).
"""

import os
import time

from _common import get, save_json

BASE = "https://api.finmindtrade.com/api/v4/data"
PAUSE_S = 2.0

DATASETS = [
    ("TaiwanStockCashFlowsStatement", "2330", "2024-01-01"),
    ("TaiwanStockFinancialStatements", "2330", "2025-01-01"),
    ("TaiwanStockDividend", "0050", "2021-01-01"),
    ("TaiwanStockSplitPrice", "0050", "2021-01-01"),
    ("TaiwanStockCapitalReductionReferencePrice", "2505", "2020-01-01"),
    ("TaiwanStockPrice", "0050", "2025-06-01"),
]


def main() -> None:
    token = os.environ.get("FINMIND_TOKEN")
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    print("  token:", "yes" if token else "anonymous")
    for dataset, data_id, start in DATASETS:
        resp = get(BASE, params={"dataset": dataset, "data_id": data_id, "start_date": start}, headers=headers)
        body = resp.json()
        rows = body.get("data", [])
        print(f"  {dataset}: status={body.get('status')} msg={body.get('msg')!r} rows={len(rows)}")
        if rows:
            print("    first:", rows[0])
        save_json(f"finmind/{dataset}_{data_id}", {"status": body.get("status"), "msg": body.get("msg"), "data": rows[:10], "total_rows": len(rows)})
        time.sleep(PAUSE_S)


if __name__ == "__main__":
    main()
