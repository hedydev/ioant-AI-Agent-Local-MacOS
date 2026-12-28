# Ordinary Chrome formal owner-to-Lead proposal

A dedicated optional transport connects the formal product requirement (already registered by the owner) to an existing created ordinary Chrome Lead. This is a text-only alternative to legacy Plan Review Provider transport, not task execution, approval, tool grant, or new browser account access.

- Default disabled. The exact managed project must be explicitly configured in `OPENCLAW_TEAM_ORDINARY_OWNER_PROPOSAL_PROJECTS`, already have a linked ordinary creation scope, and have the existing owner work-chat scope. Unknown projects are denied; no automatic fallback to unrelated CDP, profile, or project.
- Same current project, member, generation, session, creation reservation, account, provider project and selected node are required. The same durable instruction-lane ID is the submission request ID. The pre-existing ordinary route supplies its immutable lease, account preparation/proof and payload fingerprint. The proposal operation reserves one instruction lane only. An unrelated active/uncertain lane is shown as blocked, and no duplicate send is attempted.
- Only a complete, native Instant, verified model/submission/completion and two distinct native user/reply-turn IDs are accepted. Observed UI replies and historical model-unverified replies cannot become proposals. The existing exact JSON correlation parser persists `proposed` or `clarification_requested` only; no task plan, approval, automatic execution or permission is granted.
- Only the explicit owner operation can send/reconcile/answer. Existing native plan draft/finalization routes are unchanged. The Alpha adapter remains paused and workspace/runner grants are not enabled by this feature.

Verification: 11 targeted tests passed (including five new tests); complete team suite 642 passed, one skipped (643 total), no failures. Candidate only; no live project configuration or execution state modified. Current CV formal request stays submitted until its actual Lead can safely respond.

The Tasks → Requirements and Plans cards now expose the same permitted send/reconcile action as Leader chat, with a single shared action guard and an explicit blocked notice. The existing approval entry remains separate; no approval button is implied by registration. Isolated real Chrome desktop (1200px) and mobile (390px) acceptance exercised blocked/no send, explicit send of the exact request revision, matching operation-ID reconciliation, and visibility of the resulting proposal. No task release or start occurred.

## Separate ordinary planning review opt-in

The optional `OPENCLAW_TEAM_ORDINARY_PLAN_REVIEW_PROJECTS` is a subset of the proposal opt-in and must pass the same existing managed owner-chat authorization. It enables only reviewed-plan textual exchanges: Leader draft/revision, assigned member invitation, and exact digest-bound Lead finalization. Proposal and plan-review lane families are separated, and attempts to send via an unrelated ordinary-chat lane are denied. All use the same actual native verified receipt rules. Team roster excludes members with unrelated unresolved response lanes, and plan review still requires existing approval, authorized owner initiation, exact plan version, assigned employees' feedback, and current digest. The regular Alpha scheduler remains paused; the finalization itself creates neither task nor execution workspace.

Verification: 39 focused tests passed; full team suite 643 passed / one skipped (644 total); an additional real TeamService integration fixture created and onboarded three simulated ordinary-Profile members, denied both unconfigured routes, then exercised proposal → explicit owner approval → draft → assigned feedback → exact finalization. The unrelated in-flight employee was excluded; four scoped text exchanges occurred, no legacy provider calls, tasks or dispatches. This is a simulated isolated integration, not approval or execution of any CV work. Configuration stays disabled in the formal environment.

## Explicit retry after proven pre-submit failure
A native ordinary Provider result such as PRE_SUBMIT_PERMIT_EXPIRED can
positively establish not_submitted. Reconciliation verifies the exact
request scope, native receipt negative submission, no user/reply turn, no
completion, and durable provider lease/fingerprint through existing route
inspection; then the original distinct instruction lane is retired as
not_submitted. A separate explicit BR owner click can issue a new,
correlated operation for the same demand revision, at most three attempts.
No resend of an uncertain or already-submitted message, no automatic
retry, no change to demand body/revision, execution grant, or task release.

## Markdown-first human and machine-readable replies (BR-27)
The first line is a strict correlated BR-PROPOSAL operation ID and result
kind, then a blank line and native Markdown. ChatGPT renders the body as
Markdown rather than an escaped JSON string. Legacy exact JSON remains
readable, with the raw payload retained for audit. Parsing is display and
correlation only, and never upgrades a receipt or grants task approval.
Keep proposal messages concise (target <=1800 Chinese characters), with
long project documents in versioned docs and authorized Drive transport
only when needed. Drive is never the separate canonical document source.
