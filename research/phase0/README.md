# Phase 0 probes

Throwaway research scripts that call each data source once and save a small
sample under `samples/`. Findings are written up in `docs/data-sources.md`.
Not product code — do not import from `pipeline/` or `web/`.

## Setup

```sh
cd research/phase0
uv sync
```

## Run

Each probe is independent and spaces its requests 2–3 s apart.

```sh
uv run python probes/twse_openapi.py        # TWSE OpenAPI (daily data, latest financials)
uv run python probes/tpex_openapi.py        # TPEx OpenAPI
uv run python probes/twse_history.py        # TWSE website JSON (backfill, corporate actions, holidays)
uv run python probes/tpex_history.py        # TPEx website JSON
uv run python probes/mops_financials.py     # MOPS summary tables + per-company cash flow
uv run python probes/mops_revenue.py        # MOPS monthly revenue history (cp950 pages)
uv run python probes/mops_announcements.py  # MOPS real-time material announcements + detail
uv run python probes/etf_dividends.py       # ETF distribution completeness, TWSE vs FinMind
uv run python probes/finmind.py             # FinMind fallback (set FINMIND_TOKEN to use a token)

# XBRL bulk zip (~110 MB per quarter, cached in cache/ which is git-ignored)
uv run python probes/mops_xbrl.py download 2025Q2
uv run python probes/mops_xbrl.py extract 2025Q2 2330 1101 6488
```

## Pending

- Announcement latency must be measured on a trading day: run
  `mops_announcements.py` every 3 minutes and compare `fetched_at` with the
  announced time.
