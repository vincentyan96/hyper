"""GET with retries, shared by the exchange sources: the TWSE and TPEx servers drop connections and
answer 52x now and then, which ended five scheduled runs between 2026-12-18 and 12-26."""

from __future__ import annotations

import time
from typing import Any

import httpx

ATTEMPTS = 3
BACKOFF_S = 10


def get_json(client: httpx.Client, url: str, params: dict[str, str] | None = None, attempts: int = ATTEMPTS) -> Any:
    """The decoded JSON body; raises the last error (httpx.HTTPError or ValueError) after `attempts` tries."""
    for attempt in range(1, attempts + 1):
        try:
            resp = client.get(url, params=params)
            resp.raise_for_status()
            return resp.json()
        except (httpx.HTTPError, ValueError):
            if attempt == attempts:
                raise
            time.sleep(BACKOFF_S * attempt)
    raise AssertionError("unreachable")
