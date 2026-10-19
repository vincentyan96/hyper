# Scheduling (macOS launchd)

| Job | When | Command |
|---|---|---|
| `com.hyper.update.news` | every day 08:30 | `update.sh --news` |
| `com.hyper.update.poll` | every 15 min, acts Mon–Fri 14:00–18:15 | `update.sh --poll` |
| `com.hyper.update.daily` | Mon–Fri 18:30 | `update.sh` |
| `com.hyper.update.weekly` | Sat 09:00 | `update.sh --weekly` |

The poll deploys as soon as the TWSE/TPEx OpenAPI has all four tables (quotes and valuation,
both markets) on a new trading day, then stays quiet until the next day. The 18:30 job runs
regardless as a fallback and refreshes TAIEX from FinMind, which can lag the OpenAPI.

The news job runs on weekends too: the exchanges' announcement feeds only hold the latest
day, so a missed day is lost. The poll and the daily job also pick up new announcements.

If the Mac is asleep at the scheduled time, launchd runs the job once when it wakes.
Logs: `logs/update-YYYY-MM-DD.log`.

Install / reload:

```sh
cp scheduling/com.hyper.update.*.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.news.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.poll.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.daily.plist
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
