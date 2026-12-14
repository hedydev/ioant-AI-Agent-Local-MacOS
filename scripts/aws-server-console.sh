#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
case "${1:-run}" in
 run) exec "$HOME/.openclaw/tools/node/bin/node" "$root/scripts/aws-server-console.mjs";;
 install)
 /usr/bin/python3 - "$root" <<'PY'
import os,plistlib,subprocess,sys
from pathlib import Path
repo=Path(sys.argv[1]);home=Path.home();label='com.ioant.openclaw.aws-inventory'
p=home/'Library/LaunchAgents'/f'{label}.plist';logs=home/'Library/Logs/OpenClaw/aws-inventory'
logs.mkdir(parents=True,exist_ok=True,mode=0o700)
if p.exists():
 print('Existing module registration retained; use launchctl kickstart for a source update.')
else:
 p.parent.mkdir(parents=True,exist_ok=True)
 d={'Label':label,'ProgramArguments':[str(home/'.openclaw/tools/node/bin/node'),str(repo/'scripts/aws-server-console.mjs')],'WorkingDirectory':str(repo),'RunAtLoad':True,'KeepAlive':True,'ThrottleInterval':30,'StandardOutPath':str(logs/'stdout.log'),'StandardErrorPath':str(logs/'stderr.log')}
 p.write_bytes(plistlib.dumps(d));p.chmod(0o600)
 subprocess.run(['launchctl','bootstrap','gui/'+str(os.getuid()),str(p)],check=True)
PY
 ;;
 *) echo 'usage: aws-server-console.sh run|install' >&2; exit 64;;
esac
