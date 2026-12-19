#!/usr/bin/env python3
"""Build the single private transfer artifact; no network access."""
import base64
import gzip
import hashlib
import re
import io
from pathlib import Path
import sys
import tarfile
import textwrap

root = Path(__file__).resolve().parent.parent
files = (
    "scripts/qa-team-lab-mac-preflight.sh",
    "scripts/ai-team-lab-mac-preflight.mjs",
    "scripts/ai-team-lab-mac-preflight-entry.mjs",
    "console/team-chatdock-client.mjs",
    "console/team-chatdock-verification.mjs",
    "console/team-development-policy.mjs",
    "console/team-default-roles.mjs",
    "scripts/ai-team-lab-prepare-roles.mjs",
    "scripts/ai-team-lab-onboard-existing.mjs",
)
# Source-only transitive relative imports; never package state, SQL files, or credentials.
relative_import = re.compile(r"""\b(?:from\s*|import\s*(?:\(\s*)?)['"]([.]{1,2}/[^'"\r\n]+)['"]""")
selected = set()
pending = [root / item for item in files]
while pending:
    path = pending.pop().resolve()
    item = path.relative_to(root).as_posix()
    if item in selected:
        continue
    if path.suffix not in {".sh", ".mjs", ".js", ".cjs", ".json"} or not path.is_file():
        raise SystemExit("missing or non-source dependency: " + item)
    selected.add(item)
    if path.suffix in {".mjs", ".js", ".cjs"}:
        for target in relative_import.findall(path.read_text(encoding="utf-8")):
            pending.append(path.parent / target)
files = sorted(selected)
raw = io.BytesIO()
with tarfile.open(fileobj=raw, mode="w") as archive:
    for item in files:
        data = (root / item).read_bytes()
        info = tarfile.TarInfo("code/" + item)
        info.size = len(data)
        info.mode = 0o644
        archive.addfile(info, io.BytesIO(data))
bundle = gzip.compress(raw.getvalue(), mtime=0)
payload = "\n".join(textwrap.wrap(base64.b64encode(bundle).decode("ascii"), width=100))
digest = hashlib.sha256(bundle).hexdigest()
header = r'''#!/bin/bash
set -euo pipefail
umask 077
case "${1:---local}" in --local|--open-isolated|--prepare-local|--initialize-existing|--reconcile-onboarding|--recover-lead-onboarding|--clear-verified-lead-draft|--inspect-lead-job-tab|--clear-verified-lead-job-draft|--submit-clean-lead-onboarding|--benchmark-enrollment-reads|--initialize-lab-developers|--snake-plan-meeting|--snake-dev-reviews|--result|--self-test) ;; *) echo 'Usage: bash ai-team-lab-mac-preflight.sh [--local|--open-isolated|--prepare-local|--initialize-existing|--reconcile-onboarding|--recover-lead-onboarding|--clear-verified-lead-draft|--inspect-lead-job-tab|--clear-verified-lead-job-draft|--submit-clean-lead-onboarding|--benchmark-enrollment-reads|--initialize-lab-developers|--snake-plan-meeting|--snake-dev-reviews|--result|--self-test]' >&2; exit 2;; esac
[[ "$#" -le 1 ]] || exit 2
node_bin="$HOME/.openclaw/tools/node/bin/node"
if ! test -x "$node_bin" || ! "$node_bin" -e 'require("node:sqlite")' >/dev/null 2>&1; then node_bin="$(command -v node || true)"; fi
test -n "$node_bin" && "$node_bin" -e 'require("node:sqlite")' >/dev/null 2>&1 || { echo 'STOP: Node with node:sqlite is required.' >&2; exit 1; }
tmp="$(mktemp -d "${TMPDIR:-/tmp}/ai-team-lab-preflight-bundle.XXXXXX")"
trap 'rm -rf -- "$tmp"' EXIT
"$node_bin" -e 'const crypto=require("node:crypto");const fs=require("node:fs");const data=Buffer.from(fs.readFileSync(0,"utf8"),"base64");if(crypto.createHash("sha256").update(data).digest("hex")!==process.argv[1])process.exit(2);process.stdout.write(data);' DIGEST <<'AI_TEAM_PREFLIGHT_BUNDLE' | tar -xzf - -C "$tmp"
'''
footer = 'AI_TEAM_PREFLIGHT_BUNDLE\nbash "$tmp/code/scripts/qa-team-lab-mac-preflight.sh" "$@"\n'
if len(sys.argv) != 2:
    raise SystemExit("usage: build-ai-team-lab-mac-preflight.py OUTPUT.sh")
Path(sys.argv[1]).write_text(header.replace("DIGEST", digest) + payload + "\n" + footer, encoding="utf-8")
