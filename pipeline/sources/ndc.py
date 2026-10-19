"""National Development Council business cycle indicators (景氣指標及燈號), monthly.

Government open data, dataset 6099 on data.gov.tw. The download link on the
dataset page points to a ZIP on ws.ndc.gov.tw that may change when the NDC
publishes a new month, so it is read from the dataset page on every fetch.
The NDC publishes around the 27th for the previous month.
"""

from __future__ import annotations

import csv
import html
import io
import json
import re
import zipfile
from pathlib import Path
from typing import Any

import httpx

DATASET_URL = "https://data.gov.tw/dataset/6099"
CSV_NAME = "景氣指標與燈號.csv"
CACHE = Path(__file__).resolve().parent.parent / ".cache" / "ndc" / "business_cycle.json"
_LINK = re.compile(r"https://ws\.ndc\.gov\.tw/Download\.ashx\?[^\"'<> ]+")


def _num(value: str) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def parse_csv(text: str) -> list[dict[str, Any]]:
    """Rows of 景氣指標與燈號.csv -> [{month, score, signal, leading, coincident, lagging}], oldest first.

    leading / coincident / lagging are the trend-removed indices (不含趨勢指數).
    Months before the signal series starts have score and signal None.
    """
    out = []
    for r in csv.DictReader(io.StringIO(text.lstrip("﻿"))):
        ym = r["Date"].strip()
        signal = r.get("景氣對策信號", "").strip()
        out.append({
            "month": f"{ym[:4]}-{ym[4:6]}",
            "score": _num(r.get("景氣對策信號綜合分數", "")),
            "signal": signal if signal and signal != "-" else None,
            "leading": _num(r.get("領先指標不含趨勢指數", "")),
            "coincident": _num(r.get("同時指標不含趨勢指數", "")),
            "lagging": _num(r.get("落後指標不含趨勢指數", "")),
        })
    return sorted(out, key=lambda r: r["month"])


def fetch_business_cycle(timeout_s: float = 60.0) -> int:
    """Download the dataset ZIP, parse it and cache it; returns the number of months."""
    with httpx.Client(timeout=timeout_s, headers={"User-Agent": "Mozilla/5.0"}, follow_redirects=True) as client:
        page = client.get(DATASET_URL)
        page.raise_for_status()
        links = _LINK.findall(page.text)
        if not links:
            raise RuntimeError("no NDC download link on the data.gov.tw dataset page")
        resp = client.get(html.unescape(links[0]))
        resp.raise_for_status()
    with zipfile.ZipFile(io.BytesIO(resp.content)) as z:
        rows = parse_csv(z.read(CSV_NAME).decode("utf-8-sig"))
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return len(rows)


def load_business_cycle() -> list[dict[str, Any]]:
    return json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else []
