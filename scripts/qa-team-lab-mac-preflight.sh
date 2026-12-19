#!/bin/bash
set -euo pipefail
umask 077
case "${1:---local}" in --local|--open-isolated|--prepare-local|--initialize-existing|--reconcile-onboarding|--recover-lead-onboarding|--clear-verified-lead-draft|--inspect-lead-job-tab|--clear-verified-lead-job-draft|--submit-clean-lead-onboarding|--benchmark-enrollment-reads|--initialize-lab-developers|--snake-plan-meeting|--snake-dev-reviews|--result|--self-test) ;; *) echo 'Usage: bash ai-team-lab-mac-preflight.sh [--local|--open-isolated|--prepare-local|--initialize-existing|--reconcile-onboarding|--recover-lead-onboarding|--clear-verified-lead-draft|--inspect-lead-job-tab|--clear-verified-lead-job-draft|--submit-clean-lead-onboarding|--benchmark-enrollment-reads|--initialize-lab-developers|--snake-plan-meeting|--snake-dev-reviews|--result|--self-test]' >&2; exit 2;; esac
[[ "$#" -le 1 ]] || exit 2
mode="${1:---local}"
node_bin="$HOME/.openclaw/tools/node/bin/node"
if ! test -x "$node_bin" || ! "$node_bin" -e 'require("node:sqlite")' >/dev/null 2>&1; then node_bin="$(command -v node || true)"; fi
test -n "$node_bin" && "$node_bin" -e 'require("node:sqlite")' >/dev/null 2>&1 || { echo 'STOP: Node with node:sqlite is required.' >&2; exit 1; }
code="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
launch=''
if [[ "$mode" == --open-isolated || "$mode" == --prepare-local || "$mode" == --initialize-existing || "$mode" == --reconcile-onboarding || "$mode" == --recover-lead-onboarding || "$mode" == --clear-verified-lead-draft || "$mode" == --inspect-lead-job-tab || "$mode" == --clear-verified-lead-job-draft || "$mode" == --submit-clean-lead-onboarding || "$mode" == --benchmark-enrollment-reads || "$mode" == --initialize-lab-developers || "$mode" == --snake-plan-meeting || "$mode" == --snake-dev-reviews ]]; then
 if lsof -nP -tiTCP:38479 -sTCP:LISTEN >/dev/null 2>&1; then
  echo 'STOP: QA port 38479 is already in use. This script will not attach to or stop that process.' >&2; exit 1
 fi
 tmp="$(mktemp -d "${TMPDIR:-/tmp}/ai-team-lab-readonly.XXXXXX")"
 trap 'rm -rf -- "$tmp"' EXIT
 pin=e1ac9f75436dd1a196e17bf28c884361f717c9aa
 if [[ "$mode" == --recover-lead-onboarding || "$mode" == --clear-verified-lead-draft || "$mode" == --inspect-lead-job-tab || "$mode" == --clear-verified-lead-job-draft || "$mode" == --submit-clean-lead-onboarding ]]; then
  pin=9263f85cbd19dafbade7dd8ef1f5a11c96149bd8
 fi
 if [[ "$mode" == --inspect-lead-job-tab || "$mode" == --clear-verified-lead-job-draft || "$mode" == --submit-clean-lead-onboarding ]]; then pin=d91ec2c0f1bf6ea76ac91d16f76e267d3edbe3fa; fi
 if [[ "$mode" == --clear-verified-lead-job-draft || "$mode" == --submit-clean-lead-onboarding ]]; then pin=776d4dacc0810571b8be456515d6a7ce8d0d9159; fi
 if [[ "$mode" == --benchmark-enrollment-reads || "$mode" == --initialize-lab-developers ]]; then pin=776d4dacc0810571b8be456515d6a7ce8d0d9159; fi
 checkout=''
 for candidate in "$HOME/Documents/workspace/ioant-chatdock-qa-provider" "${TMPDIR:-/tmp}/chatdock-diag.w63f06ES/repo" "$HOME/Documents/workspace/ioant-chatdock"; do
  test -d "$candidate" || continue
  case "$(git -C "$candidate" remote get-url origin 2>/dev/null || true)" in
   https://github.com/hedydev/ioant-chatdock|https://github.com/hedydev/ioant-chatdock.git|git@github.com:hedydev/ioant-chatdock.git) ;;
   *) continue;;
  esac
  if git -C "$candidate" cat-file -e "$pin^{commit}" 2>/dev/null && test -d "$candidate/node_modules/ws"; then checkout="$candidate"; break; fi
 done
 test -n "$checkout" || { echo 'STOP: tested local ChatDock checkout and dependencies not found. Nothing was downloaded or started.' >&2; exit 1; }
 mkdir "$tmp/repo"
 git -C "$checkout" archive "$pin" | tar -xf - -C "$tmp/repo"
 cmp -s "$checkout/package-lock.json" "$tmp/repo/package-lock.json" ||
  { echo 'STOP: local ChatDock dependencies do not match the tested pin.' >&2; exit 1; }
 ln -s "$(cd "$checkout/node_modules" && pwd -P)" "$tmp/repo/node_modules"
 launch="$tmp/repo/session-manager/src/server.mjs"
fi
"$node_bin" "$code/scripts/ai-team-lab-mac-preflight-entry.mjs" "$mode" "$launch"
