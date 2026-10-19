#!/usr/bin/env bash
# Refresh data, rebuild the site and deploy it to Vercel.
#
#   ./update.sh            daily: market-wide close, TAIEX, ex-dividend preview (~1 min + build)
#   ./update.sh --weekly   also re-fetch FinMind prices, valuation, dividends and capital
#                          reductions for every stock; in reporting months also statements
#
# Run by launchd (see scheduling/). Logs go to logs/update-YYYY-MM-DD.log.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"

# launchd starts with a minimal PATH
export PATH="/Users/yanzhenglun/.pyenv/versions/3.14.4/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
set -a; [ -f .env ] && . ./.env; set +a

mkdir -p logs
LOG="logs/update-$(date +%F).log"
exec >>"$LOG" 2>&1
echo "=== $(date '+%F %T') start ${1:-daily} ==="

# one run at a time (a weekly refresh can take hours)
LOCK="$ROOT/logs/update.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "another update is running; skipping"
  exit 0
fi
trap 'rmdir "$LOCK"' EXIT

cd "$ROOT/pipeline"
if [ "${1:-}" = "--weekly" ]; then
  JOBS="prices,valuation,dividends,reductions"
  case "$(date +%m)" in
    03|04|05|08|09|11|12) JOBS="$JOBS,income,balance,cash_flow" ;;  # financial report filing months
  esac
  echo "weekly FinMind refresh: $JOBS"
  uv run python fetch.py --refresh --only "$JOBS"
fi
uv run python daily.py
uv run python build.py

cd "$ROOT/web"
npm run build >/dev/null
cd "$ROOT"
./deploy.sh
echo "=== $(date '+%F %T') done ==="
