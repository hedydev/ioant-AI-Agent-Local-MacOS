#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
label=com.ioant.openclaw.team-console
plist="$HOME/Library/LaunchAgents/$label.plist"
python3 - "$label" "$plist" <<'PY'
import sys,plistlib,pathlib
label,path=sys.argv[1:]
root=pathlib.Path.cwd()
home=pathlib.Path.home()
node=home/'.openclaw/tools/node/bin/node'
assert node.is_file()
logs=home/'Library/Logs/OpenClaw/team-console'
logs.mkdir(parents=True,exist_ok=True)
p=pathlib.Path(path)
if not p.exists():
 with p.open('xb') as f:
  plistlib.dump(dict(Label=label,ProgramArguments=[str(node),str(root/'scripts/team-console.mjs')],WorkingDirectory=str(root),RunAtLoad=True,KeepAlive=True,ThrottleInterval=20,StandardOutPath=str(logs/'out.log'),StandardErrorPath=str(logs/'err.log')),f)
 p.chmod(0o600)
PY
if ! launchctl print "gui/$(id -u)/$label" >/dev/null 2>&1; then
 launchctl bootstrap "gui/$(id -u)" "$plist"
fi
