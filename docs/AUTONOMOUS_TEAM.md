# Autonomous AI development team — release requirement

Approved 2026-12-18. The current AI team upgrade must include sustained task orchestration from OpenClaw Console, not merely manual MCP calls.

## User experience

The product owner submits a goal, reviews progress and results, and responds to necessary decisions. Routine work must not require typing “continue” in individual chats. A technical lead decomposes goals into dependency-aware tasks, reviews changes and coordinates integration. Reusable developers claim tasks dynamically, use isolated worktrees, test and hand off results, then become available for the next task.

## Architecture

- Team Manager: stable member identity, session binding and replacement.
- Scheduler: dependency-aware dispatch, leases, one active assignment per member, bounded concurrency and retry budgets.
- Event Bus: durable task events, idempotent consumption, restart recovery.
- Chat Bridge: provider-neutral dispatch and result receipt; explicit capability discovery, authorization, delivery acknowledgement and uncertain-outcome handling.
- Context Manager: pinned source revision, project standards, task acceptance criteria and handoffs.
- Worktree Manager: isolated task branches, overlap coordination and reviewed integration.
- Shell Engine: deterministic authorized execution, independent of inference.
- Review Manager: test evidence, review and merge gates.
- Console: goals, tasks, member status, logs, pause/resume, approvals and completion summary.

## Provider constraints

Do not assume ordinary ChatGPT web sessions support unattended invocation. Validate a supported communication mechanism and its usage rules before enabling a provider. Never bypass usage limits, access controls or human verification. API and local-model adapters may support unattended work when authorized. A provider that cannot be awakened reliably must be represented as manual or unavailable, not autonomous.

## Execution contract

Dispatch structured tasks, not repeated generic continuation messages. Advance only on verified events. Stop on uncertain delivery or execution, exhausted retry budgets, missing authorization, user decisions or provider limits. Persist state before dispatch; reconcile after restart without blindly replaying side effects. Respect project boundaries and existing release approvals.

## Member health, escalation and replacement

Approved requirement: Console and the authorized project lead must see member health and be able to replace a stalled or exhausted Chat without losing its task.

- Track dispatch acknowledgement, last observed response/progress, last successful contact, provider-reported limits, active task, lease and session generation. Distinguish idle, working, slow, unresponsive, context exhausted, usage limited, disconnected, unknown and replacement pending. Do not infer a specific limit from silence alone.
- Configurable warning and escalation thresholds per provider/task. Slow responses do not prove failure. Notify Console and the project lead through durable events, with deduplication and acknowledgement.
- Freeze new dispatch on an unhealthy session. Preserve worktree, pinned commit, uncommitted changes, receipts, test evidence and last verified progress. Reconcile outstanding commands and uncertain side effects before transferring write ownership.
- Prepare a structured handoff containing task requirements, current state, relevant paths, branch/worktree, verified changes, tests, blockers and next action. Never include credentials.
- Rebind the stable member identity to an authorized new Chat/session, rotate its session generation and task credentials, reject stale writes from the previous session, and resume only after the replacement acknowledges the handoff. Do not blindly repeat unfinished commands.
- The project lead may request replacement; Console supports operator approval where needed. Automatic replacement is allowed only for supported providers and pre-authorized policies, never to circumvent provider usage limits or access controls. If no eligible provider/session is available, retain the task and notify the owner.
- Acceptance: simulate silence, explicit provider limit, late old-session response and replacement; verify alerts, preserved work, stale-session rejection, safe ownership transfer and continued task progress. Distinguish provider-reported status from inferred timeout.

## Release acceptance

Demonstrate a goal decomposed into dependent tasks; at least two reusable members working concurrently in separate worktrees; automatic assignment of a subsequent task without a manual continuation message; test and review gates; pause/resume; an approval request; provider-unavailable handling; restart reconciliation; and a Console completion report. Use disposable fixtures first, then an explicitly authorized real project. Report which provider was actually verified. Do not claim autonomous ChatGPT web operation until demonstrated through a supported mechanism.

## Status

Design approved, implementation pending. Existing team and shell primitives are foundations, not proof of autonomous orchestration. Runtime shell enforcement, durable queue integration and provider communication remain open dependencies.

## Managed Chat titles

Required Console and Chat Bridge feature: generate titles as projectName.role.mm/dd.sequence, for example AI-OpenClaw.lead.12/18.001 or BlockUWorld.dev.12/18.001. Use the full configured project name preserving case, separately from internal alias and provider project name. There is no universal oc prefix. Use lowercase role labels, configured project timezone, and a project-wide monotonically increasing sequence padded to at least three digits, never reset or reused. Store full creation timestamp and session generation separately. Task reassignment does not rename a session. Replacement allocates a new sequence. Store desired title separately from observed provider title and immutable provider session ID. Allow operator override. Rename only through supported authorized provider capabilities; otherwise provide manual rename instructions. Never assume provider success without confirmation. Acceptance: create, reuse, replace, manual fallback, title collision and provider failure tests; Console displays desired and observed title status.


## Verified regression baseline (2026-12-18)

Commit `2b86ab542b9c699e7fdd6bff2d8881c1a8d85927`, GitHub Actions run `50190120544`: 33 tests passed, zero failed or skipped, Node.js 24 on Ubuntu. This verifies the selected team and shell regression suite, not production readiness. Real macOS enforcement, authenticated provider dispatch, durable lease reconciliation, integrated service and Console acceptance remain release gates. No main merge or deployment is implied.

## Alpha Console shell and Dashboard · 2026-12-18

Starting from ce5b881, restored the missing project picker, navigation and page title required at startup. Only the active panel is shown. The responsive shell includes theme selection and a mobile drawer. Dashboard uses the authorized project snapshot, including projects without teams. It refreshes every 15 seconds while visible and idle. Project cards open the existing project summary. Attention links open the relevant project panel.

Three targeted tests passed across team-dashboard, team-alpha-dashboard and team-console-http. Headless Chrome loaded /autonomous on port 18522 with 19 project cards, 15 navigation entries and one visible section. No page errors were observed at startup. The snapshot contained zero employees, so live staffing and task scenarios remain unverified.

Desktop and mobile visual and interaction acceptance are pending user review. Continue with project management after sign-off. Other panels retain existing capabilities or placeholders. Live ChatGPT execution and automatic employee communication remain pending.


## Instant-first employee policy and Provider v1.1 checkpoint

Employees receive the shared versioned development policy through authenticated onboarding. Routine work uses Instant, bounded incremental changes, tests, CI and documented handoffs. Higher reasoning modes require explicit Product Owner approval. A policy is not proof of provider enforcement.

ChatDock discovery uses scoped SessionProfile IDs, exact project and conversation membership, bounded pagination and verified completion evidence. Provider picker selection is distinct from actual model metadata. Unknown activity is not idle. Persisted membership observations are historical evidence only; enrollment readiness currently requires observations no older than five minutes and independent authenticated MCP transport verification.

The Alpha Console remains paused and cannot activate employee bindings. The next acceptance milestone is one real Leader and one Developer, with independently verified identities, onboarding acknowledgements, authorized task dispatch, code changes, test evidence and response reconciliation. Do not enable unattended delivery before the supported provider and transport are live-accepted. No automatic resend after ambiguous submission.

The Console reuses employee details, project knowledge and AI Providers views for enrollment blockers, policy and capability status. Visual acceptance remains separate from automated regression tests.

## Shared Instant knowledge onboarding (2026-12-19)

Development policy revision 2 embeds the core Instant developer rules and a pinned Hero Skills reference (`hedydev/hero-skills`, `c60077e8c8f3f502a23ddc35eb8b3c6ba3d64ea1`, `ai-models/INSTANT_DEVELOPMENT.md`). Authenticated onboarding already includes this policy in its digest. Existing revision-1 acknowledgements are stale under the existing receipt gate; employees must obtain and acknowledge current onboarding. A reference is not evidence of reading the full guide. No new network fetch, permission grant or provider enforcement is implied. Source and regression assertions committed; Mac tests and live employee acceptance pending. Keep dispatch paused until provider acceptance.

### Employee initial message builder

`console/team-initial-message.mjs` builds a deterministic bounded employee introduction with identity, current policy rules and pinned knowledge link. It is a pure helper, not yet wired to provider creation. Authenticated onboarding remains mandatory; initial message grants no authority. Regression tests added in `test/team-initial-message.test.mjs`; native execution pending. ChatDock protocol documentation on `dev/session-manager-provider` confirms create/send routes but does not specify the full request body and durable idempotency contract; verify server implementation before wiring mutations. No provider calls or dispatch performed.

### Creation evidence checkpoint

ChatDock `dev/session-manager-provider` source `session-manager/src/api.mjs` exposes POST conversations with accountId query and projectId/text/requestId/attachments body. The inspected source does not expose model/title inputs or advertise persistent request IDs and reconciliation in its capabilities. Do not enable mutation against that contract. OpenClaw adds `inspectProviderCreation` to verify exact account/project/request and completed job evidence before exposing the conversation ID; project membership and authenticated employee binding remain separate gates. Regression assertions committed, execution pending. No live provider mutation.

### Durable employee chat creation journal

`console/team-creation-store.mjs` reserves one durable request per project/member/generation, pins account/project/payload digest, and blocks a new generation while an earlier request remains unresolved. SQLite transactions serialize state changes. Submitting/uncertain requests cannot transition back to submitting; reconcile by read-only provider evidence. Completed rows preserve job and conversation identity. The verified flag is a caller contract, not independent proof or authorization. The store is not yet wired to the provider or binding service. Restart and conflict regression tests added; local execution pending. No dispatch or live mutation enabled.

### Read-only creation recovery

`createTeamCreationRecovery` reconciles submitting, uncertain and acknowledged rows by the original account/request ID. It requires verified completion and independent project membership, rejects conflicting job identity and stale state, then records completion. It never submits or binds. Missing evidence leaves the row unchanged; completed rows require no provider call. Regression assertions added; local execution and runtime wiring pending.

### Creation-to-enrollment coordinator

`console/team-creation-enrollment.mjs` connects a completed creation journal row to the existing enrollment proposal service. It checks project authorization, unbound employee generation, and fresh provider membership before preparing the conversation URL. It does not bind the employee, grant credentials or activate dispatch. Existing independent transport verification and authenticated onboarding remain mandatory. Tests cover authorization, stale generation and missing membership; execution and runtime wiring pending.

### Team Service creation journal integration

The composition root now opens `chat-creations.sqlite` under the existing data root and closes it with the other stores. Authorized `listEmployeeChatCreations` and board snapshots expose pending request ID, member ID, generation, state and update time only. No provider payload, token or account metadata is returned. Service regression assertions cover project authorization and reopen persistence. HTTP/UI exposure, recovery and enrollment wiring, and native test execution remain pending. No automatic submission enabled.

### Recovery and enrollment service checkpoint (2026-12-19)

The Team Service and Alpha adapter now wire the existing read-only ChatDock client into creation recovery and enrollment. The existing authenticated POST /api/team/operator boundary exposes listEmployeeChatCreations, reconcileEmployeeChatCreation (requestId), and prepareCreatedEmployeeChat (requestId). Only the journal's original account/project/request can be reconciled; project policy and registered provider-project mapping are checked, including a policy recheck before recording verified completion. Board/list projections now include completed as well as pending records (excluding cancelled). No account, job, conversation or payload digest is exposed in this summary. Recovery preserves unknown results and never sends a create request or repeats a submission. Enrollment uses the verified Project URL /g/{projectId}/c/{conversationId}, checks fresh membership and eligible unbound generation, and returns an idempotent pending-verification registry proposal. It does not activate a binding, grant access or enable dispatch.

Executed focused regression in an isolated Linux workspace with Node v24.24.0, materializing the dependency closure from branch checkpoint f975222622e565f54b50c50378eacd0644380a06 then applying the committed changes through aab7a86833d7e20935cff554df6df7028cdd70d9: node --test test/team-{service,creation-enrollment,creation-recovery,creation-store,operator}.test.mjs — 8 passed, 0 failed. Tests exercise real SQLite persistence, real registry URL validation, repeat proposal, revoked project authorization during a provider read, wrong project mapping, operator input validation and no employee binding. Provider replies are fixtures, not live acceptance. No native Mac runtime restart, full repository regression or live ChatDock create was performed. Next: employee card UI, inspect current ChatDock main provider contract, implement explicit durable submission and run one live acceptance only with applicable authorization. Alpha dispatch remains paused.

CI acceptance: [AI team regression run 50354635789](https://github.com/hedydev/ioant-AI-Agent-Local-MacOS/actions/runs/50354635789) checked exact source 0fbfca8fd9939f84b4acf004a91c109744e161ef on Node v24.24.0. Syntax and isolated runtime preflight passed; node --test test/team*.test.mjs test/shell*.test.mjs reported 147 passed, 0 failed. This supersedes earlier pending regression notes for the covered modules; liveProviderVerified=false remains explicit.

ChatDock **main** contract readback (not the historical dev/session-manager-provider): session-manager/src/api.mjs blob d54c968a472ef9a4a9b175fcf52c912f65db9e43 declares protocol 13 / Provider 1.1. POST /v1/provider/conversations?accountId=SessionProfileId accepts projectId, text, requestId, attachments (use empty array), modelMode:'instant', optional modelFamily:'gpt-6.2-sol', returns HTTP 202 {job}. GET /v1/provider/jobs?accountId=...&requestId=... resolves a persisted job, 404 does not authorize repeat submission. PATCH /v1/provider/conversations/{conversationId}?accountId=... accepts projectId,title and returns verified title observation. Rename checks current title and project, guards idle state and returns verified:true only on observed title; unconfirmed rename must be read back before retry. The write manager fingerprints creation parameters and uses per-profile active-job protection. It exposes completion evidence and model picker metadata separately. The subsequent explicit submission coordinator must reserve before sending, select Instant, ensure model picker verification, handle ambiguous results without resend, and treat rename/identity verification and authenticated employee transport as separate gates. Main source availability is not proof of the deployed provider or authorized live mutation. No Chat was created in this checkpoint.

### Incremental Instant policy revision 3 (2026-12-19)

Employee policy now pins Hero Skills commit `481d2160c7c9e45b1b9fc8232bcf0a467c82b684` and explicitly requires actual authorized implementation on continuation, repeated decomposition when needed, isolated modules before activation, and distinct evidence states. Initial messages inherit the policy automatically. Existing onboarding must be checked against the current policy digest before dispatch. Source commit `f280f19`, test assertions `9e1968f`; tests not yet executed in this session. No local checkout changes, deployment or provider mutations. Next slice: explicit durable submission coordinator with injected provider writer, authorization checks and ambiguous-result recovery tests. Keep dispatch paused.
