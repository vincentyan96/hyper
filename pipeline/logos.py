"""Download each universe company's website icon or header logo.

Usage (from pipeline/): uv run python logos.py [--refresh] [codes...]
Output: web/public/logos/{code}.png or .svg (build.py records which one in index.json).
Logos rarely change, so this is run by hand; existing files are kept unless --refresh.
Companies without a usable icon keep the generated badge (web/components/StockLogo.tsx).
"""

from __future__ import annotations

import argparse
import logging
import time
from pathlib import Path

import httpx
import yaml

from fetch import load_universe
from sources.logos import HEADERS, OUT_DIR, fetch_logo
from sources.twse_market import load_companies, load_tpex_companies

log = logging.getLogger("logos")
CONFIG = Path(__file__).resolve().parent / "config" / "logos.yaml"
# different hosts each time; still pause between companies
PAUSE_S = 1.0


def websites() -> dict[str, str]:
    out = {r["公司代號"]: r.get("網址", "") for r in load_companies()}
    out.update({r["SecuritiesCompanyCode"]: r.get("WebAddress", "") for r in load_tpex_companies()})
    return out


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    parser.add_argument("codes", nargs="*")
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    sites = websites()
    cfg = yaml.safe_load(CONFIG.read_text(encoding="utf-8")) or {}
    exclude = {str(c) for c in cfg.get("exclude", {})}
    manual = {str(c) for c in cfg.get("manual", [])}
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    missing = []
    with httpx.Client(headers=HEADERS, timeout=15, follow_redirects=True, verify=False) as client:
        for s in load_universe():
            code = s["code"]
            if args.codes and code not in args.codes:
                continue
            old = [p for p in (OUT_DIR / f"{code}.png", OUT_DIR / f"{code}.svg") if p.exists()]
            if code in exclude:
                for p in old:
                    p.unlink()
                continue
            if old and (code in manual or not args.refresh):
                continue
            got = fetch_logo(client, sites.get(code, ""))
            if got:
                for p in old:
                    p.unlink()
                (OUT_DIR / f"{code}.{got[0]}").write_bytes(got[1])
                log.info("%s %s: saved %s", code, s["name"], got[0])
            else:
                missing.append(f"{code} {s['name']} ({sites.get(code) or 'no website'})")
            time.sleep(PAUSE_S)
    log.info("no usable icon: %d %s", len(missing), missing)


if __name__ == "__main__":
    main()
