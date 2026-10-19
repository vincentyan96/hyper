# Scheduling (macOS launchd)

| Job | When | Command |
|---|---|---|
| `com.hyper.update.daily` | Mon–Fri 18:30 | `update.sh` |
| `com.hyper.update.weekly` | Sat 09:00 | `update.sh --weekly` |

If the Mac is asleep at the scheduled time, launchd runs the job once when it wakes.
Logs: `logs/update-YYYY-MM-DD.log`.

Install / reload:

```sh
cp scheduling/com.hyper.update.*.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.daily.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.hyper.update.weekly.plist
```

Run now: `launchctl kickstart gui/$(id -u)/com.hyper.update.daily`

Remove:

```sh
launchctl bootout gui/$(id -u)/com.hyper.update.daily
launchctl bootout gui/$(id -u)/com.hyper.update.weekly
rm ~/Library/LaunchAgents/com.hyper.update.*.plist
```
