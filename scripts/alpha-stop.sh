#!/bin/bash
set -euo pipefail
target="gui/$(id -u)/com.ioant.openclaw.team-console"
if launchctl print "$target" >/dev/null 2>&1; then
  launchctl bootout "$target"
fi
