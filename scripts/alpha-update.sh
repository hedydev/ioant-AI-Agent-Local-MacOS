#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(git branch --show-current)" = feature/ai-team-workflow
test -z "$(git status --porcelain)" || { echo "Dirty checkout; refusing update" >&2; exit 1; }
git pull --ff-only origin feature/ai-team-workflow
exec bash scripts/alpha-start.sh
