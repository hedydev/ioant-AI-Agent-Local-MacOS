#!/usr/bin/env bash
# Build/install/run only our own native metadata companion. No login autostart.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
source scripts/dev-env.sh
mode="${1:-run}"
case "$mode" in build|install|run) ;; *) echo 'usage: task-monitor.sh build|install|run' >&2; exit 64;; esac
cache="$PROJECT_DEV_CACHE/desktop-task-monitor"
app="$cache/OpenClaw Tasks.app"
node="$HOME/.openclaw/tools/node/bin/node"
[[ -x "$node" ]] || { echo 'Existing OpenClaw Node runtime unavailable' >&2; exit 1; }
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$cache/ModuleCache"
export CLANG_MODULE_CACHE_PATH="$cache/ModuleCache"
export SWIFT_MODULECACHE_PATH="$cache/ModuleCache"
xcrun swiftc -swift-version 5 -parse-as-library -O -module-cache-path "$cache/ModuleCache" \
  -framework AppKit -framework SwiftUI desktop/task-monitor/Sources/*.swift \
  -o "$app/Contents/MacOS/OpenClawTasks"
/usr/bin/python3 - "$app" "$root" "$node" <<'PY'
import plistlib,sys
from pathlib import Path
app,repo,node=sys.argv[1:]
p={'CFBundleExecutable':'OpenClawTasks','CFBundleIdentifier':'com.ioant.openclaw.task-monitor','CFBundleName':'OpenClaw Tasks','CFBundleDisplayName':'OpenClaw Tasks','CFBundleVersion':'1','CFBundleShortVersionString':'0.1.0','CFBundlePackageType':'APPL','LSMinimumSystemVersion':'14.0','LSUIElement':True,'NSHighResolutionCapable':True,'OpenClawRepositoryPath':repo,'OpenClawNodePath':node}
with (Path(app)/'Contents/Info.plist').open('wb') as f:plistlib.dump(p,f)
PY
/usr/bin/codesign --force --sign - "$app" 2>/dev/null
if [[ "$mode" == build ]]; then printf '%s\n' "$app"; exit 0; fi
installed="$HOME/Applications/OpenClaw Tasks.app"
mkdir -p "$HOME/Applications"
if [[ -e "$installed" ]]; then
  identifier=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$installed/Contents/Info.plist")
  [[ "$identifier" == com.ioant.openclaw.task-monitor ]] || { echo 'Existing destination is not this companion' >&2; exit 1; }
fi
if [[ "$mode" == run ]]; then
  # Replace only this companion; existing MCP/project tasks stay running.
  /usr/bin/python3 - "$installed/Contents/MacOS/OpenClawTasks" <<'PY'
import os,signal,subprocess,sys,time
expected=sys.argv[1]
for line in subprocess.check_output(['/bin/ps','-axo','pid=,comm='],text=True).splitlines():
    fields=line.strip().split(None,1)
    if len(fields)!=2 or fields[1]!=expected:continue
    pid=int(fields[0])
    current=subprocess.run(['/bin/ps','-p',str(pid),'-o','comm='],capture_output=True,text=True).stdout.strip()
    if current!=expected:raise SystemExit('Companion identity changed; update stopped')
    os.kill(pid,signal.SIGTERM)
    for _ in range(30):
        try:os.kill(pid,0)
        except ProcessLookupError:break
        time.sleep(0.1)
    else:raise SystemExit('Existing companion has not stopped; no forced replacement')
PY
fi
/usr/bin/ditto "$app" "$installed"
printf '%s\n' "$installed"
if [[ "$mode" == run ]]; then /usr/bin/open "$installed"; fi
