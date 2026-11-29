# Orphan running repository-task recovery

A detached fixed runner can exit before final receipt persistence. The retained
claim must not be replayed, but a historical `running` receipt must no longer be
reported as a healthy occupied runner indefinitely. The original process exit
cause is not established by this recovery.

The local and generic MCP repository-task recovery engine now accepts an orphan
`running` current-workspace script step as well as the existing inconclusive
script timeout. It still excludes lifecycle approvals, Alice restarts, Git
mutations, changed HEAD/branch/pinned scripts, active runners and non-quiescent
process evidence. No age-based unlock, retry, cleanup, or success inference.

Inspection independently checks runner PID, runner process group, direct children,
recorded command process groups, same-user checkout cwd processes and conservative
compiler/build processes (including Swift/Xcode). Old receipts with missing
command group IDs are explicitly marked legacy; independent script/effect review
remains mandatory. cwd exceptions retain their stricter recorded-group rules.
The review digest also binds the original log hash/size. Resolve repeats the
checks, preserves the receipt/log/claim, writes a separate private audit before
releasing only the matching lease, and records effectsVerified=false and
taskRepeated=false. Repeated resolution cannot unlock a newer operation.

Read-only MCP inspect/actions/result detect an absent running runner as
`currentExecution.state=review_required`, reason `project_runner_exited`, and
point to recovery rather than endless polling. Detection does not mutate the
original receipt or automatically release uncertain work. Fixed command spawn
now queues persistence of the detached process group before output callbacks and
command completion, so a later runner interruption retains command identity.
Failed persistence stops that command and reports uncertain output; no success.

## Verified recovery

For `repo-ioant-note-598dcd5edf` / `clip_region_validate_20261129`, runner16273,
its group and direct children were absent; no scoped cwd or compiler/build process
remained. The pinned task calls local validation/build helpers. The4335-byte log
ends after WebKit fixture checks and contains earlier Swift compiler errors;
there is no final task outcome. Output directory was empty. No original test,
build, application launch, business sync or task replay was performed.

At2026-11-29 09:52:31 Asia/Shanghai the reviewed recovery released only that
operation's lease. Original receipt SHA256:
`a1300967091fbe65d0ec66b1de5e3f3564c05585c58897376e65b6243f6c0b22`.
Original log SHA256:
`e5f024890f65b4c6dfd1d15dccb5b725d23aae70a3fa0501dff9305c9b38dfda`.
Both were checked unchanged after recovery. Live MCP project_inspect returned
idle, worktreeClean=true, HEAD18ec53dc17484ab11c80f4158d95184e866a3eb6.
The old receipt remains running for evidence; reconciliation=resolved and the
current lease status are authoritative for occupancy, not that historical field.

Only the managed Tunnel was reloaded using the Console's in-memory key; new
Tunnel27787 / MCP27790 independently showed the new review-required detection
before release and live idle after release. Console/Gateway/Ollama and Clip
applications/data were not restarted or edited by this repair. Source is loaded
from the existing dirty infrastructure checkout, not a new Git commit. Existing
overlapping uncommitted infrastructure work remains intact.

49 focused checks passed (48 recovery/runner checks plus1 live command receipt
integration). Full suite1437/1438 passed. The sole failing unchanged
chatgpt-loop-e2e test also failed alone: it expects a browser feedback receipt
within its window. Stage2 does not import the modified execution modules. No
unrelated Stage2 change or claim that the entire suite passed.

## Operator verification and future maintenance (Mac, bash)

Already executed on this Mac; no further restart or operator command is required.
For read-only verification of this resolved operation:

```bash
cd /Users/ted/Documents/workspace/ioant-AI-Agent-Local-MacOS
bash scripts/dev-env.sh exec node scripts/reconcile-repository-task.mjs \
  inspect repo-ioant-note-598dcd5edf clip_region_validate_20261129
```

It returns the cached resolved audit; it does not execute the task. Prefer the
connected MCP project_inspect with the explicit project key for live occupancy.
For another explicitly authorized orphan, use the same reviewed inspect/resolve
procedure in REPOSITORY_TASK_TIMEOUT_RECOVERY_20261106.md and a new fresh digest;
never reuse this operation ID to rerun work or remove a lock manually.
