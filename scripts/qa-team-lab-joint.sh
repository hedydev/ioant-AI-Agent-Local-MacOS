#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; new DatabaseSync(":memory:").close();' >/dev/null
printf '%s\n' 'Offline Lab: real runtime, SQLite, and isolated Git; fixture Provider, no account or browser.'
node --test test/ai-team-lab-joint.test.mjs
