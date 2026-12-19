# AI Team behavior log

A behavior row has project scope, trusted actor, operation, timestamp,
source, outcome, and an optional target. Typed details are attached only
where they aid verification: tool name, duration, local exit code, or
directory result count. This is an activity view, not a transcript or
a replacement for the execution receipt.

| Behavior | Operation and result | Details allowed |
| --- | --- | --- |
| Leader / staffing | Request, proposal, clarification, staffing review, approval or report actually recorded | Request reference; not the content |
| Onboarding | Read, start, confirmation, rebind or reconciliation | Employee reference and whether ready or pending; no token or packet |
| Team lookup | Read identity, directory or reports-to relationship | Actor and result count when available; no roster dump |
| Communication | Submit, enqueue, receive, reply or acknowledge | Actor/recipient and verified stage; no chat text |
| Tools | MCP call and separately observed local execution result | Source, tool name, elapsed time, exit code only for local execution |

A successful MCP submit only means accepted, not that a shell job ran.
Local execution is recorded where the runner returns and can distinguish
successful exit, failure, and unknown process termination. Unknown or
mismatched Provider responses cannot create a verified reply event.
No free-form tool arguments, command text, tool output, Chat content,
identity secrets or credentials are stored. Uninstrumented tools and older
activity are not inferred or backfilled; the log is not a forensic audit
guarantee if storage fails. Operators with project authorization may browse
their project only. The lobby shows at most five recent rows.

Feature ownership: SQLite schema/filter validation in
`team-behavior-log.mjs`, mapping from native actions in
`team-behavior-instrumentation.mjs`, rendering/filter controls in
`web/team-behavior-ui.js` and its own stylesheet. Existing service and UI
entry points only connect them. The employee onboarding packet links to
the same pinned Hero modular engineering rule applied to these changes.
