# Recover an interrupted fixed-script task without replay

## User entry point

In the installed **OpenClaw Tasks** desktop floating window, an eligible
“需要检查” fixed-script card now has **检查并释放占用…**. Click it to collect
fresh source/receipt/process evidence. If the check succeeds, confirm
**释放执行占用**. The helper rechecks the same evidence and releases only that
operation's matching lease. A changed/expired review or remaining work blocks
release. The first confirmation option keeps the reservation.

This action does not terminate processes, restart a project, rerun tests, erase
simulators, delete archives or signing assets, or turn an unknown result into
success. Original receipts/logs remain byte-for-byte intact with a separate
reconciliation audit. Released inconclusive jobs display “已恢复 · 结果未确认”
briefly, with no Stop/Recover action; their full history remains in the console.
Git operations, Alice lifecycle actions and native Agent lane reservations do
not use this generic fixed-script button.

## Automatic classification, explicit release

A genuine detached `DTServiceHub` can retain a repository cwd after Xcode exits.
Its presence alone used to block review indefinitely. The process probe now
recognizes only the exact Xcode helper after all of the following checks:

- The original runner, its process group/children and every recorded command
  group are absent, with positive group-exit evidence in the receipt.
- The helper has the exact installed Xcode executable path, parent PID1, an
  independent process group, current-user identity and no child processes.
- macOS codesign verifies identifier `com.apple.DTServiceHub` with an Apple trust
  anchor; the canonical executable hash is recorded.
- Its only repository reference is cwd, with no repository file descriptors.
  PID, start time, parent/group and executable identity stay unchanged across
  the check. Missing/truncated/ambiguous evidence remains a blocker.

The service is neither killed nor restarted. Other cwd processes and compiler
processes retain the existing fail-closed rules. Unknown effects are still
reviewed explicitly by Codex or the local user; there is no blind background
lock deletion or task retry.

## MCP schema compatibility

Some connected clients still expose the earlier Alice-only `project_reconcile`
parameter schema, which has `mode`, `operation_id`, `project_key`, `review_digest`
but no `acknowledge_effects_unverified`. Generic recovery had required the extra
boolean, so such clients could inspect successfully but resolve always returned
`invalid_task_recovery_input`.

The loaded MCP process must include this change; on-disk source alone is not
rollout evidence. If actual inspection lacks the contract field below, reload
only the MCP Tunnel through its existing console (keep the console/key alive),
then inspect again. No Xcode cleanup or original task replay is needed.

Generic MCP inspection now emits `resolveAcknowledgment=effects_unverified_no_replay`
and includes that contract inside the private review digest. It explicitly tells
the caller that resolving with this fresh digest acknowledges unknown effects and
authorizes only matching-lease release. Old-schema callers can resolve using their
existing fields. New clients may still provide the explicit true flag. False is
rejected. Old digests without the contract cannot implicitly gain acknowledgment;
repeat inspect, never replay the original task. The local maintenance CLI retains
its explicit acknowledgment flag. Alice/Git-specific recovery is unchanged.

Review content is rehashed before resolve. Receipt/source/process/log binding,
one-minute expiry, fresh checks immediately before release, compare-and-release
and private audit preservation remain mandatory. Resolved audits record whether
acknowledgment came from an explicit flag or the reviewed digest contract.

## Actual recoveries

- 2026-12-02: `clip_storekit_compatible_sim_verify_20261202` was reconciled after
  verification of inherited-cwd-only DTServiceHub PID70089. Only its lease was
  released; its original test result stayed inconclusive. Original receipt SHA256
  `590965db0c0b06c3acf3a84321db5d5fb2dc4aebf0a324f5da69503303c81c87`,
  log SHA256 `56f4c4bf948bc3ea96cde40ace362ddbac72acebb15e09967c7ed63aeacc99da`.
- 2026-12-05 (Asia/Shanghai): actual MCP inspect/resolve using only old-schema
  fields recovered `clip_private_macos_candidate_isolated_20261204`.
  It returned `resolved`, `lockReleased=true`, `effectsVerified=false`,
  `taskRepeated=false`, `acknowledgment=reviewed_digest_contract`.
  Subsequent actual MCP project_inspect returned idle/0 admitted and a clean Clip
  checkout at `79b76177a907aae9ee7da20aa71d76bcb6e57ab7`. No build cleanup, export,
  upload, certificate/profile change or task replay was performed.
  Original receipt SHA256
  `62b7995b0de870d2c82e7ad2a0ba01d97ce0fe97202fa68f236017a1beded67d`,
  log SHA256 `8036a15cdc6244fb844a2408f477c1d965cb48a072259331166f47bf397aed8d`.

Private audits live in the affected project's execution store under
`task-reconciliation/`; credentials, raw receipts/logs and local archives stay out
of Git.

## Delivery validation

60 focused tests and26 supplementary monitor/recovery tests passed (overlapping
sets), including legacy-schema digest-only resolution, explicit-false refusal,
old-digest refusal, review-content tampering, expiry, changed evidence, signed
service classification and no Stop/Recover on released cards. The native app
compiled/installed; actual connected window and a labeled recovery-button preview
were inspected. The live native helper reads the resolved audit without replay.
Full suite at concurrency2:1497/1500 passed. Three failures were in unchanged
Stage2 feedback recovery, initialization DOM receipt and loop e2e tests. Their
failure evidence is retained; this is not a claim of a fully passing suite. No
Stage2 source or tests were modified for this delivery.
