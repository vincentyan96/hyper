"""Shared helpers for Phase 0 probe scripts.

Probes are throwaway research code: they fetch one endpoint, save a small
sample under ../samples/, and print a short field summary.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import httpx

SAMPLES_DIR = Path(__file__).resolve().parent.parent / "samples"
SAMPLE_ROWS = 5
HEADERS = {"User-Agent": "Mozilla/5.0 (phase0-probe; research)"}

_client = httpx.Client(headers=HEADERS, timeout=30.0, follow_redirects=True)


def get(url: str, **kwargs: Any) -> httpx.Response:
    """GET with timing printed, so latency / rate behaviour is visible."""
    t0 = time.perf_counter()
    resp = _client.get(url, **kwargs)
    ms = (time.perf_counter() - t0) * 1000
    print(f"GET {resp.url} -> {resp.status_code} ({len(resp.content):,} bytes, {ms:.0f} ms)")
    return resp


def post(url: str, **kwargs: Any) -> httpx.Response:
    t0 = time.perf_counter()
    resp = _client.post(url, **kwargs)
    ms = (time.perf_counter() - t0) * 1000
    print(f"POST {resp.url} -> {resp.status_code} ({len(resp.content):,} bytes, {ms:.0f} ms)")
    return resp


def save_json(name: str, data: Any, rows: int = SAMPLE_ROWS) -> None:
    """Save a truncated sample; lists are cut to `rows` items plus a count."""
    if isinstance(data, list):
        payload = {"total_rows": len(data), "sample": data[:rows]}
    else:
        payload = data
    path = SAMPLES_DIR / f"{name}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"  saved {path.relative_to(SAMPLES_DIR.parent)}")


def save_text(name: str, text: str, max_chars: int = 20_000) -> None:
    path = SAMPLES_DIR / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text[:max_chars], encoding="utf-8")
    print(f"  saved {path.relative_to(SAMPLES_DIR.parent)}")


def describe(rows: list[dict[str, Any]], label: str = "") -> None:
    """Print row count and the first row's keys/values."""
    print(f"  [{label}] rows={len(rows)}")
    if rows:
        for k, v in rows[0].items():
            print(f"    {k!r}: {v!r}")
