# Scheduling (macOS launchd) — retired 2026-12-17

The updates now run on GitHub Actions (`.github/workflows/update.yml`, see docs/operations.md
section 4). The launchd jobs below are switched off: the plists were moved to
`~/Library/LaunchAgents/hyper-disabled/`. To bring them back, disable the GitHub workflow first
(two schedulers would overwrite each other's deploys), then follow "Install / reload" below.

| Job | When | Command |
|---|---|---|
| `com.hyper.update.news` | every day 07:30 | `update.sh --news` |
| `com.hyper.update.poll` | every 15 min, acts Mon–Fri from 14:00, Tue–Sat before 09:00, and any time a failed run left a marker | `update.sh --poll` |
| `com.hyper.update.daily` | Mon–Fri 18:30 | `update.sh` |
| `com.hyper.update.evening` | Mon–Fri 17:00, 21:30 | `update.sh --evening` (institutional totals and per-stock, futures; margin at 21:30) |
| `com.hyper.update.weekly` | Sat 09:00 | `update.sh --weekly` |

The poll deploys as soon as all four tables (quotes and valuation, both markets) are out for a
new trading day: from the TWSE/TPEx websites around 14:30 on the day itself, falling back to the
OpenAPI, which publishes a day only the next afternoon. Then it stays quiet until the next day.
The 18:30 job runs regardless as a fallback. Institutional data comes from the exchange websites
at 17:00 (FinMind has it only late in the evening); margin is published around 21:00.
Scheduled runs wait up to 20 minutes for a running poll instead of skipping.

Catch-up: every run first checks the network and stops at once when offline (a dark wake with
the lid closed has none). A run that fails leaves a marker in `logs/pending/` (`deploy`: data
fetched but not live; `flows`: the evening run missed), and the next poll the Mac is online for
retries it. A lock left by a run that was killed is removed when its pid is gone. Each run holds
`caffeinate -i -s` so the Mac does not idle-sleep halfway.

The jobs only run on time while the Mac is awake with a network: on battery with the lid closed
it sleeps and only dark-wakes for seconds, so updates wait until it is opened. Keep it on power
with the lid open (the display may sleep).

Keep the Mac awake on power so the jobs run on time (once, in Terminal):
`sudo pmset -c sleep 0` and `sudo pmset repeat wakeorpoweron MTWRF 14:25:00`.

The news job runs on weekends too: the exchanges' announcement feeds only hold the latest
day, so a missed day is lost. The poll and the daily job also pick up new announcements.

If the Mac is asleep at the scheduled time, launchd runs the job once when it wakes.
Logs: `logs/update-YYYY-MM-DD.log`. Every run appends its result to `logs/runs.jsonl`
(task, start, end, ok, exit code, the step that failed); the last result per task is in
`pipeline/.cache/run_status.json` and goes into `web/public/data/status.json`.

The site shows 「資料更新延遲」 when a source is older than expected for the current Taiwan
time (web/lib/status/delay.ts, using the TWSE holiday schedule): the close and institutional
totals after 20:00 on a trading day, margin after 09:00 the next day, news after 09:00.

Install / reload:

```sh
cp scheduling/com.hyper.update.*.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.news.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.poll.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.daily.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.evening.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.weekly.plist
```

Run now: `launchctl kickstart gui/$(id -u)/com.hyper.update.daily`

Remove:

```sh
launchctl bootout gui/$(id -u)/com.hyper.update.news
launchctl bootout gui/$(id -u)/com.hyper.update.poll
launchctl bootout gui/$(id -u)/com.hyper.update.daily
launchctl bootout gui/$(id -u)/com.hyper.update.weekly
rm ~/Library/LaunchAgents/com.hyper.update.*.plist
```
