#!/usr/bin/env bash
# Refresh data, rebuild the site and deploy it to Vercel.
#
#   ./update.sh            daily: market-wide close, TAIEX, ex-dividend preview (~1 min + build)
#   ./update.sh --poll     after-close poll: same as daily, but only Mon-Fri 14:00-18:15 and only
#                          when the OpenAPI has a complete new trading day (else exits quietly)
#   ./update.sh --news     every day 07:30 incl. weekends: announcements + AI summaries, and the previous
#                          trading day's TWSE data if it was published overnight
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

if [ "${1:-}" = "--poll" ]; then
  # launchd fires every 15 min; stay silent outside the after-close window
  NOW="$(date +%H%M)"
  [ "$(date +%u)" -le 5 ] && [ "$NOW" -ge 1400 ] && [ "$NOW" -le 1815 ] || exit 0
fi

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

# hard time limit per step: a download that hangs (e.g. the Mac slept mid-request) must not
# block every later run. macOS has no `timeout`, so use perl's alarm. Usage: limit SECONDS cmd...
# The command runs in its own process group so that children (uv -> python) are stopped too.
limit() {
  local s=$1; shift
  perl -e 'setpgrp(0, 0); $SIG{ALRM} = sub { print STDERR "time limit reached: @ARGV\n"; kill "TERM", -$$; exit 124 };
           alarm shift; my $rc = system @ARGV; exit($rc == -1 ? 127 : $rc >> 8)' "$s" "$@"
}

cd "$ROOT/pipeline"
if [ "${1:-}" = "--weekly" ]; then
  JOBS="prices,valuation,dividends,reductions"
  case "$(date +%m)" in
    03|04|05|08|09|11|12) JOBS="$JOBS,income,balance,cash_flow" ;;  # financial report filing months
  esac
  echo "weekly FinMind refresh: $JOBS"
  uv run python fetch.py --refresh --only "$JOBS"
fi
if [ "${1:-}" = "--news" ]; then
  limit 1200 uv run python news.py
  # the TWSE OpenAPI often publishes the previous trading day only overnight: pick it up before the open
  status=0
  limit 1200 uv run python daily.py --if-new || status=$?
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || exit "$status"
elif [ "${1:-}" = "--poll" ]; then
  status=0
  limit 1200 uv run python daily.py --if-new || status=$?
  [ "$status" -eq 3 ] && exit 0   # nothing new yet
  [ "$status" -eq 0 ] || exit "$status"
else
  limit 1200 uv run python daily.py
fi
# announcements: the poll and the daily run pick up anything new and summarize it (no-op without changes)
[ "${1:-}" = "--news" ] || limit 1200 uv run python news.py || echo "news step failed; building with the saved announcements"
limit 1800 uv run python build.py

cd "$ROOT/web"
limit 1200 npm run build >/dev/null
cd "$ROOT"
limit 1200 ./deploy.sh
echo "=== $(date '+%F %T') done ==="
