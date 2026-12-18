# Alpha local deployment

Development branch: feature/ai-team-workflow. Do not merge main or modify the original OpenClaw checkout.

Observed Mac layout (2026-12-18):
- ~/Documents/workspace/openclaw-team-alpha/repo: independent checkout
- ~/Documents/workspace/openclaw-team-alpha/projects.json: project catalog
- ~/Documents/workspace/openclaw-team-alpha/team-data: existing persistent data
- ~/Documents/workspace/openclaw-team-alpha/team-workspaces: employee workspaces
- LaunchAgent: com.ioant.openclaw.team-console
- URL: http://127.0.0.1:18522/autonomous

## Canonical foreground startup (source-confirmed; user reports successful operation)

```bash
cd "$HOME/Documents/workspace/openclaw-team-alpha/repo" || exit 1
ALPHA_ROOT="$HOME/Documents/workspace/openclaw-team-alpha"
OPENCLAW_TEAM_CONSOLE_PORT=18522 \
OPENCLAW_TEAM_ALPHA_ROOT="$ALPHA_ROOT" \
OPENCLAW_TEAM_PROJECT_CATALOG="$ALPHA_ROOT/projects.json" \
OPENCLAW_TEAM_ADAPTER_MODULE="$ALPHA_ROOT/repo/console/team-alpha-adapter.mjs" \
"$HOME/.openclaw/tools/node/bin/node" scripts/team-console.mjs
```

Expected startup: `AI Team Console: http://127.0.0.1:18522/autonomous | team service connected`. Keep the terminal open; Ctrl+C stops this foreground instance. Update with `git pull --ff-only origin feature/ai-team-workflow` after stopping it, then repeat the canonical startup. The adapter explicitly keeps execution paused and uses the existing team-data and team-workspaces directories. ChatDock token is optional for UI preview; do not invent credentials.

## Managed scripts (pending correction; do not run yet)

Once corrected, from the independent checkout, run:
```bash
bash scripts/alpha-update.sh
# or start/restart without updating:
bash scripts/alpha-start.sh
# stop:
bash scripts/alpha-stop.sh
```

The existing com.ioant.openclaw.team-console LaunchAgent belongs to the original checkout, not Alpha. Do not reuse or modify it. The current management scripts still target that old label and must not be used until corrected. The generic installer is not an Alpha configuration generator. The catalog-only mode is read-only and returns team_service_not_connected for team operations.

If startup fails, inspect launchctl print gui/$(id -u)/com.ioant.openclaw.team-console and the configured stderr/stdout logs. Do not launch a second foreground server while the managed service is active.

HTTP readiness is not team readiness. After startup verify project workbench and talent catalog load without team_service_not_connected, and verify the existing data remains visible. Keep automatic employee dispatch paused pending provider acceptance. Scripts do not enable dispatch, reset data, change Git remotes or alter other services.

User reports the foreground startup works. Independent API acceptance and dedicated Alpha LaunchAgent setup remain pending.
