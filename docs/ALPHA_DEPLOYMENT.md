# Alpha local deployment

Development branch: feature/ai-team-workflow. Do not merge main or modify the original OpenClaw checkout.

Observed Mac layout (2026-12-18):
- ~/Documents/workspace/openclaw-team-alpha/repo: independent checkout
- ~/Documents/workspace/openclaw-team-alpha/projects.json: project catalog
- ~/Documents/workspace/openclaw-team-alpha/team-data: existing persistent data
- ~/Documents/workspace/openclaw-team-alpha/team-workspaces: employee workspaces
- LaunchAgent: com.ioant.openclaw.team-console
- URL: http://127.0.0.1:18522/autonomous

From the independent checkout, run:
```bash
bash scripts/alpha-update.sh
# or start/restart without updating:
bash scripts/alpha-start.sh
# stop:
bash scripts/alpha-stop.sh
```

The existing LaunchAgent plist in ~/Library/LaunchAgents is the configuration source. Preserve its environment, adapter and data paths. The actual local adapter path has not yet been verified; do not invent or overwrite it. The start script refuses missing adapter, wrong checkout or wrong port. The generic installer is not an Alpha configuration generator. The catalog-only mode is read-only and returns team_service_not_connected for team operations.

If startup fails, inspect launchctl print gui/$(id -u)/com.ioant.openclaw.team-console and the configured stderr/stdout logs. Do not launch a second foreground server while the managed service is active.

HTTP readiness is not team readiness. After startup verify project workbench and talent catalog load without team_service_not_connected, and verify the existing data remains visible. Keep automatic employee dispatch paused pending provider acceptance. Scripts do not enable dispatch, reset data, change Git remotes or alter other services.

Local execution and API acceptance remain pending until tested on the Mac.
