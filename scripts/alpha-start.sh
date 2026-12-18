#!/bin/bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
label=com.ioant.openclaw.team-console
plist="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"
python3 - "$plist" "$root" <<'PY'
import pathlib, plistlib, sys
p, root = map(pathlib.Path, sys.argv[1:])
with p.open("rb") as f:
    c = plistlib.load(f)
e = c.get("EnvironmentVariables", {})
assert pathlib.Path(c["WorkingDirectory"]).resolve() == root.resolve(), "wrong deployment directory"
a = c["ProgramArguments"]
assert len(a) >= 2 and pathlib.Path(a[1]).resolve() == root / "scripts/team-console.mjs", "wrong entrypoint"
assert pathlib.Path(a[0]).is_file(), "missing Node"
assert e.get("OPENCLAW_TEAM_CONSOLE_PORT") == "18522", "wrong Alpha port"
adapter = pathlib.Path(e.get("OPENCLAW_TEAM_ADAPTER_MODULE", ""))
assert adapter.is_absolute() and adapter.is_file(), "missing Alpha adapter; restore original configuration"
PY
if ! launchctl print "$domain/$label" >/dev/null 2>&1; then
  launchctl bootstrap "$domain" "$plist"
fi
launchctl kickstart -k "$domain/$label"
for ((i=0;i<30;i++)); do
  if curl -fsS --max-time 2 http://127.0.0.1:18522/autonomous >/dev/null; then
    echo "Alpha HTTP ready; team API acceptance still required"
    git -C "$root" log -1 --oneline
    exit 0
  fi
  sleep 1
done
echo "Alpha HTTP startup failed; inspect LaunchAgent logs" >&2
exit 1
