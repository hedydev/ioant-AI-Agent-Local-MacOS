# Project Shell execution

## Approved policy

Project directories and explicitly approved additional directories are the default write scope. External reads require appropriate authorization; external creation, modification and deletion require operator approval. Project root deletion requires separate approval. Privileged execution is forbidden. Commands and scripts are otherwise unrestricted within the enforced scope.

## Runtime enforcement contract

The shell-policy module performs canonical working-directory preflight only. It is not a sandbox. The shell-execution adapter requires a trusted server-side enforcement provider and fails closed without one. Never supply an unrestricted zsh launcher as a production enforcement provider. The current branch has no verified production provider.

Before enabling MCP shell execution on macOS, verify the chosen OS enforcement mechanism with a disposable fixture and the actual service identity. A separate non-admin account alone does not enforce directory boundaries. Command string filtering alone cannot enforce this policy. Do not assume deprecated sandbox tooling is available or sufficient on the installed macOS version.

Acceptance must include ordinary project writes and deletion, external writes via shell and Node/Python, absolute and relative paths, symlink traversal, rename and hard-link escape attempts, project root deletion, subprocess inheritance, access to credentials, privilege escalation attempts, and cancellation of descendant processes. Use only disposable fixture files for destructive tests. Verify actual filesystem effects independently of command exit status. If any boundary cannot be enforced, leave the endpoint disabled and report the limitation.

Approvals must be operator-issued, project-bound, scoped to canonical paths and operations, and checked at execution time. Caller-provided paths are requests, not grants. Persistent grants and one-time approvals must be distinguishable.

## Current implementation

- Canonical cwd authorization and non-root identity preflight.
- Internal execution adapter reusing executionCommand, with timeout and redacted output.
- Independent in-memory queue with bounded concurrency and receipt capacity.
- AbortSignal propagation and cancellation state; uncertain process outcomes retain capacity.
- User reports all 14 team and shell tests passed on the target Mac for the requested e4debb25dfe3c338397f08630b3193d36feb82f5 checkout (2026-12-18). Raw test output was not supplied. Runtime enforcement remains unverified.
- No production shell endpoint, verified sandbox, durable job store, operator reconciliation or Console approval UI yet.

## Next work

Validate a real macOS enforcement provider before exposing arbitrary commands. Implement durable receipts, bounded retention, verified reconciliation and operator grants. Register MCP tools only after the execution boundary is verified. Keep the existing deployed service unchanged until acceptance.
