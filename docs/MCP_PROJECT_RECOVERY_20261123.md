# Repeated project busy: model-free reviewed recovery

The operator requested recovery and a durable fix after SoWhat revision 35.
Original `sowhat_r46_fixed_source_w6p9t2m4_01` at `8daecfe` timed out at 650s
inside the R42 unbundled signing test, reached through R46/R43. The current
source accesses device Keychain; no later regression/build success is implied.
Runner 7654 and command group 7682 ended. Five idb_companion processes predated
the task and were independently reviewed; none was terminated. Existing local
review/resolve released only that lease with effectsVerified=false. Receipt SHA
`855c057c02feeee76e37032ba4805a20cf1734fccb900c447347a17a74e2e5c7`
and original inconclusive/doNotRepeat outcome are preserved.

An independent blocked model lane belonged to NetScale operation
`netscale_reverse_loss_diagnosis_20261122_02`. Its runner had exited and exact
Gateway session reported killed, hasActiveRun=false, activeRunIds=[]. Existing
reviewed lane maintenance released only its reservation. Receipt SHA
`9c52e5bd3317b9050e0918c74afd959a747afa083b97c2b72fa361dbc6d5d750`
is preserved; no NetScale action was rerun or effect marked successful.

## Corrected behavior

- `project_inspect` and `project_actions` expose currentExecution: idle,
  occupied, review_required or unverified. A terminal retained lease is not
  called active computation. The exact blocking operation and last-step timeout
  evidence are visible without any model or new execution lease.
- Busy responses and reads of historical busy receipts include currentExecution.
  A historical rejection stays cached/blocked, while current idle is explicit.
- `project_reconcile` now routes normal repository-task script timeouts to the
  established recovery engine. Alice restart retains its separate lifecycle
  checks; Git is excluded. This supersedes the earlier local-only recovery
  entrypoint limitation, under the operator's explicit recovery-fix request.
- Generic inspect validates pinned manifest/scripts, unchanged HEAD/branch and
  process evidence. A short-lived digest grants no retry or success. A resolve
  additionally requires acknowledge_effects_unverified=true after independent
  log/script/child/remote-effect review. Source/evidence/receipt are rechecked,
  then a separate audit precedes exact compare-and-release. No TTL unlock.
- reviewed_cwd_pids is optional and bounded. Every listed identity must have
  started before the original task, belong to the same independently reviewed
  process across probes, and not belong to the original command group. Active,
  new or changed processes still block. Blocked inspection returns process
  metadata without argv, environment or message contents.
- Computer result reads verify an existing lane-release audit against the exact
  original receipt hash. They expose laneReconciliation and
  receiptInferenceLaneHeld=true while presenting inferenceLaneHeld=false for
  that verified release. Invalid audit evidence never hides the original hold.
  Result/effect state remains inconclusive; no original receipt is rewritten.

## Client use

1. Read project_inspect.currentExecution before new work.
2. If occupied, poll its operation ID; do not submit another task.
3. If review_required, read original result/log and inspect via project_reconcile.
4. Independently review scope/effects and pre-existing process identities.
5. Resolve with fresh digest and explicit acknowledgment, then read back audit.
6. Only afterward submit separately authorized new work at its exact source SHA.

Example resolve fields: mode, operation_id, review_digest,
acknowledge_effects_unverified=true; optional reviewed_cwd_pids must match the
review. Do not manufacture those fields when a Chat's cached schema lacks them:
refresh the OpenClaw plugin tools first. Existing read calls and normal project
execution retain their input schemas. inspect using existing fields works.

## Validation / rollout

Tests cover generic versus Alice routing, missing acknowledgment, active or
changed evidence, unchanged receipts, concurrent successor lease preservation,
current versus historical busy, malformed leases, and hash-verified native-lane
audit display. Full regression and loaded runtime acceptance are recorded in the
operator report. Existing unrelated working-tree edits are preserved; source
validation is for this local tree, not a clean published commit.

Only the console-managed Tunnel is reloaded using its retained memory key;
no credential is read/exported. Gateway, Ollama, browser and business processes
are left running. Actual MCP inspect reports SoWhat idle, actions advertises
generic recovery, and generic reconcile inspect reads the preserved R46 audit.
The current Chat's tool metadata initially retains the old Alice-only description
and lacks new acknowledgment/PID fields, so refreshed caller metadata remains
required for new generic resolve calls. Historical operation IDs are not replayed.

SoWhat business HEAD is not changed by this repair. R48/R49 regression, Apple
builds and three-simulator ciphertext acceptance remain with the SoWhat owner.

Evidence: `/Users/ted/Documents/ChatGPT/AI-OpenClaw工作流/reports/mcp-project-recovery-2026-11-23/verification.json`.
