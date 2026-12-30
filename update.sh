#!/usr/bin/env bash
# Refresh data, rebuild the site and deploy it to Vercel.
#
#   ./update.sh            daily: market-wide close, TAIEX, ex-dividend preview (~1 min + build)
#   ./update.sh --poll     after-close poll: same as daily, but only Mon-Fri 14:00-18:15 and only
#                          when both markets' closes are out (exchange websites around 14:30-15:00,
#                          else the OpenAPI a day later; otherwise exits quietly)
#   ./update.sh --news     every day 07:30 incl. weekends: announcements + AI summaries, and the previous
#                          trading day's TWSE data if it was published overnight; Tue-Fri also the
#                          per-stock institutional and margin data (chips.py, ~1 hour without a token)
#   ./update.sh --evening  Mon-Fri 17:00 and 21:30: institutional totals and per-stock rows (from the
#                          exchange websites, around 15:00-16:30), futures, and margin (around 21:00);
#                          also the day's P/E, P/B and yield tables once they are out
#   ./update.sh --weekly-fetch  only the FinMind refresh of --weekly (GitHub Actions runs the rest separately)
#   ./update.sh --weekly   also re-fetch FinMind prices, valuation, dividends and capital
#                          reductions for every stock; in reporting months also statements; and
#                          Friday's per-stock institutional and margin data
#
# Run by launchd (see scheduling/). Logs go to logs/update-YYYY-MM-DD.log; every run also appends
# one line to logs/runs.jsonl (task, start, end, ok, exit code, failed step), and the last result
# per task is kept in pipeline/.cache/run_status.json for the site's status file.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"

# all schedule checks below are in Taiwan time (GitHub runners use UTC)
export TZ=Asia/Taipei
# launchd starts with a minimal PATH
if [ "$(uname)" = Darwin ]; then
  export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
fi
set -a; [ -f .env ] && . ./.env; set +a

# a run that failed (asleep, offline, deploy error) leaves a marker here; the poll retries it
PENDING="$ROOT/logs/pending"
if [ "${1:-}" = "--poll" ]; then
  # launchd fires every 15 min. Act after the close (Mon-Fri from 14:00), overnight until 09:00
  # (Tue-Sat, for a day the Mac slept through), or any time a failed run left a marker.
  NOW="$(date +%H%M)"; DOW="$(date +%u)"
  if ! { [ "$DOW" -le 5 ] && [ "$NOW" -ge 1400 ]; } &&
     ! { [ "$DOW" -ge 2 ] && [ "$DOW" -le 6 ] && [ "$NOW" -lt 900 ]; } &&
     [ -z "$(ls -A "$PENDING" 2>/dev/null)" ]; then
    exit 0
  fi
fi

mkdir -p logs
LOG="logs/update-$(date +%F).log"
if [ -n "${CI:-}" ]; then
  # GitHub Actions: keep the output in the run log as well
  exec > >(tee -a "$LOG") 2>&1
else
  exec >>"$LOG" 2>&1
fi
echo "=== $(date '+%F %T') start ${1:-daily} ==="

# one run at a time (a weekly refresh can take hours)
LOCK="$ROOT/logs/update.lock"
# the poll skips when another run holds the lock; the scheduled runs (17:00 institutional,
# 18:30, 21:30) wait up to 20 minutes for it instead, so a poll that is still deploying
# does not make them miss the day
WAIT=0
case "${1:-}" in --poll|--news|--weekly|--weekly-fetch) ;; *) WAIT=1200 ;; esac
until mkdir "$LOCK" 2>/dev/null; do
  # a run killed while the Mac slept leaves the lock behind: drop it when its owner is gone
  OWNER="$(cat "$LOCK/pid" 2>/dev/null || true)"
  if [ -n "$OWNER" ] && ! kill -0 "$OWNER" 2>/dev/null; then
    echo "removing stale lock of pid $OWNER"; rm -rf "$LOCK"; continue
  fi
  if [ "$WAIT" -le 0 ]; then
    echo "another update is running; skipping"
    exit 0
  fi
  sleep 30; WAIT=$((WAIT - 30))
done
echo $$ >"$LOCK/pid"
TASK="${1:-daily}"; TASK="${TASK#--}"
START="$(date '+%FT%T')"
STEP="start"
mkdir -p "$PENDING"
record() {
  local rc=$1
  # remember what to retry: data that was fetched but never went live, or evening flows
  if [ "$rc" = 0 ]; then
    case "$TASK" in weekly|news|evening|daily|poll) rm -f "$PENDING/deploy" ;; esac
    [ "$TASK" = evening ] && rm -f "$PENDING/flows"
  elif [ "$rc" != 3 ]; then
    case "$STEP" in "build data"|"build site"|deploy) touch "$PENDING/deploy" ;; esac
    [ "$TASK" = evening ] && case "$STEP" in network|fetch) touch "$PENDING/flows" ;; esac
  fi
  rm -rf "$LOCK" 2>/dev/null || true
  python3 - "$ROOT" "$TASK" "$START" "$(date '+%FT%T')" "$rc" "$STEP" <<'PY'
import json, sys
from pathlib import Path
root, task, start, end, rc, step = sys.argv[1:]
rec = {"task": task, "start": start, "end": end, "ok": rc in ("0", "3"), "exit": int(rc), "step": step}
if rc == "3":
    rec["note"] = "nothing new"
with open(Path(root, "logs", "runs.jsonl"), "a", encoding="utf-8") as f:
    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
path = Path(root, "pipeline", ".cache", "run_status.json")
status = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
last = status.setdefault(task, {})
last["last_run"] = rec
if rec["ok"]:
    last["last_success"] = end
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(status, ensure_ascii=False, indent=1), encoding="utf-8")
PY
  echo "=== $(date '+%F %T') ${TASK}: $([ "$rc" = 0 ] || [ "$rc" = 3 ] && echo ok || echo "FAILED at $STEP (exit $rc)") ==="
}
trap 'record $?' EXIT

# hard time limit per step: a download that hangs (e.g. the Mac slept mid-request) must not
# block every later run. macOS has no `timeout`, so use perl's alarm. Usage: limit SECONDS cmd...
# The command runs in its own process group so that children (uv -> python) are stopped too.
limit() {
  local s=$1; shift
  perl -e 'setpgrp(0, 0); $SIG{ALRM} = sub { print STDERR "time limit reached: @ARGV\n"; kill "TERM", -$$; exit 124 };
           alarm shift; my $rc = system @ARGV; exit($rc == -1 ? 127 : $rc >> 8)' "$s" "$@"
}

# keep the Mac from idle-sleeping while this run is going (it can still sleep on battery with the
# lid closed, which is why failed runs leave a marker for the poll)
command -v caffeinate >/dev/null && { caffeinate -i -s -w $$ & }

# no network (e.g. a dark wake while the lid is closed): stop right away instead of retrying for
# hours with the lock held; the poll picks the work up once the Mac is online again
STEP="network"
online() { curl -s -o /dev/null -m 15 https://www.twse.com.tw/ || curl -s -o /dev/null -m 15 https://api.vercel.com/; }
if ! online; then
  sleep 60
  online || { echo "offline; will retry on the next poll"; exit 4; }
fi

cd "$ROOT/pipeline"
if [ "${1:-}" = "--weekly" ] || [ "${1:-}" = "--weekly-fetch" ]; then
  JOBS="prices,valuation,dividends,reductions"
  case "$(date +%m)" in
    03|04|05|08|09|11|12) JOBS="$JOBS,income,balance,cash_flow" ;;  # financial report filing months
  esac
  # on GitHub the refresh runs as its own job before this one (a job may last at most 6 hours)
  if [ -z "${SKIP_WEEKLY_FETCH:-}" ]; then
    echo "weekly FinMind refresh: $JOBS"
    uv run python fetch.py --refresh --only "$JOBS"
  fi
  # GitHub Actions: the refresh alone, the rest of the weekly run follows as the next job
  [ "${1:-}" = "--weekly-fetch" ] && exit 0
  # --holders: foreign and director holdings for 籌碼分布; 3 requests a stock at 300 an hour without
  # a FinMind token is about 1.5 hours
  limit 9000 uv run python chips.py --holders || echo "chips step failed; keeping the saved data"
fi
STEP="fetch"
if [ "${1:-}" = "--news" ]; then
  limit 1200 uv run python news.py
  # Saturday's copy comes with the weekly run, which starts at 09:00 and must not find this run's lock
  # Only before noon: it takes about an hour, and a run that starts late (GitHub delays, a manual run)
  # would hold back the after-close update; the next morning's run refetches the last 7 days anyway.
  if [ "$(date +%H)" -lt 12 ]; then
    case "$(date +%u)" in 2|3|4|5) limit 5400 uv run python chips.py || echo "chips step failed; keeping the saved data" ;; esac
  else
    echo "past noon: per-stock chips left to the next morning run"
  fi
  # MOPS income summaries for the industry groups: only the quarter still being filed (~4 min a market)
  limit 3600 uv run python -m sources.mops_summary || echo "MOPS summary step failed; keeping the saved quarters"
  # second chance for the flows if the evening run missed them
  limit 1200 uv run python daily.py --flows || echo "flows step failed; keeping the cached copy"
  # the TWSE OpenAPI often publishes the previous trading day only overnight: pick it up before the open
  status=0
  limit 1200 uv run python daily.py --if-new || status=$?
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || exit "$status"
elif [ "${1:-}" = "--evening" ]; then
  limit 1200 uv run python daily.py --flows
  # the P/E, P/B and yield tables come out hours after the closes (after 18:05 on 2026-12-29)
  status=0
  limit 1200 uv run python daily.py --if-new || status=$?
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || echo "quotes step failed; keeping the saved day"
elif [ "${1:-}" = "--poll" ]; then
  status=0
  if [ "$(date +%u)" -le 5 ] && [ "$(date +%H%M)" -ge 1400 ] || [ "$(date +%H%M)" -lt 900 ]; then
    limit 1200 uv run python daily.py --if-new || status=$?
  else
    status=3
  fi
  # a download that broke off is tried again by the next poll 15 minutes later; the day's last
  # poll reports it (and update.yml checks at the end of the day that every table is on the site)
  if [ "$status" -ne 0 ] && [ "$status" -ne 3 ] && [ "$(date +%H%M)" -ge 1400 ] && [ "$(date +%H%M)" -lt 1815 ]; then
    echo "quotes step failed (exit $status); the next poll tries again"; status=3
  fi
  [ "$status" -eq 0 ] || [ "$status" -eq 3 ] || exit "$status"
  # catch up an evening run that failed (institutional, futures, margin)
  if [ -e "$PENDING/flows" ]; then
    echo "retrying the evening flows"
    limit 1200 uv run python daily.py --flows
    rm -f "$PENDING/flows"; status=0
  fi
  # rebuild and deploy when a previous run fetched data but failed before going live
  [ -e "$PENDING/deploy" ] && { echo "retrying the failed deploy"; status=0; }
  [ "$status" -eq 3 ] && exit 3   # nothing new yet (recorded as ok)
else
  limit 1200 uv run python daily.py
fi
# announcements: the poll and the daily run pick up anything new and summarize it (no-op without changes)
case "${1:-}" in --news|--evening) ;; *) limit 1200 uv run python news.py || echo "news step failed; building with the saved announcements" ;; esac
STEP="build data"
limit 1800 uv run python build.py
STEP="build site"

cd "$ROOT/web"
limit 1200 npm run build >/dev/null
cd "$ROOT"
STEP="deploy"
limit 1200 ./deploy.sh
