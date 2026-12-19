# Employee lifecycle: role packet, approved hiring, and retirement

The role operating skill in Hero Skills is version-pinned in every
authenticated onboarding packet. The packet includes startup gates, expected
operations, required evidence, and role boundaries. These are instructions,
not grants. The policy revision is part of the acknowledgement receipt; old
receipts do not silently mark a new policy or generation as ready. The
existing onboarding policy gate still controls whether workers are
dispatchable. This does not prove that an unconnected employee received it.

`provisionApprovedStaffing` is a project-policy opt-in. An owner-approved
request can materialize only its reserved slots, with stable member IDs and
a reporting edge to a real Lead. Those employees begin unbound. An approved
owner request waits if no eligible Lead can be resolved. Retry the same
approved request after reconciliation; it does not provision other requests.

`retireMember` is separately policy-gated and authorized. Keep the audit row
and do not delete a conversation. A bound employee requires trusted old
access revocation evidence. Active, uncertain, unacknowledged or assigned work
blocks retirement. Once retired, the old binding generation fails and the
member no longer appears in the active roster or reporting graph; an
authorized replacement may occupy a freed role.

For a newly created or replacement employee, automatic session creation,
identity verification, receipt-based initialization and task dispatch
require an authorized provider connection. This change does not implement
that unattended transport, alter Lab running services, delete ChatGPT
conversations, hire employees on the user's Mac, or enable production.

## Authorized initialization worker

When policy explicitly enables `allowEmployeeInitialization` and still
requires onboarding, an authorized operator can initialize an employee
against an existing registered Chat. Binding requires registry verification,
a current independent session proof, the expected member generation and no
active response. An interrupted attempt may continue on the exact session
with the same intended generation; it cannot replace the session.

The adapter implements `employeeOnboardingTransport.send` and a separate
read-only `inspect`. Both are scoped to project, member, session, generation,
operation and packet digest. Only a verified completed acknowledgement for
that exact scope marks the existing onboarding receipt ready. A timed-out
send keeps its original execution lane. Reconcile the same operation without
sending again, and stop for a stale or changed packet. The instruction channel
does not grant permissions or create work.

This implementation is provider-neutral. Its acceptance fixtures verify the
native service and gate with a simulated authorized provider. No installed
production transport, automatic new Chat creation, rebinding of an existing
employee or Mac deployment is implied.

## New and replacement session entry points

`createEmployeeChat` is opt-in and requires an explicitly authorized
creator adapter, configured project/account mapping, and a currently
eligible employee (unbound or marked idle replacement). A durable request
is reserved before calling the creator. The POST response is not treated
as proof: read the same Provider request and verify completion and Project
membership. Repeated calls recover the same request, not a second Chat.

`advanceEmployeeChatEnrollment` continues an existing request. It confirms
creation, prepares registration with a fresh Project membership check,
and delegates to the independent session verifier and receipt-gated
initializer. It is safe to repeat after a confirmed stage. A pending or
uncertain creation returns its state without resending or binding.

`prepareEmployeeChatReplacement` requires an idle employee, no active task,
dispatch or response lane, versioned authorization and independently verified
revocation of the old access. It preserves the original conversation and
invalidates its generation. A new Chat records a distinct generation and
needs new onboarding before dispatch; the old acknowledgement is useless.

These entry points default to disabled. The included tests exercise a
simulated authorized connector. An installed, approved creator, session
verifier, and onboarding transport must be configured before Mac or
production end-to-end use. Do not infer provider support from these tests.

## Opt-in ChatDock Provider adapter

The Alpha adapter remains read-only for enrollment unless the operator
explicitly configures an authorized Provider deployment and sets
`OPENCLAW_ENABLE_EMPLOYEE_ENROLLMENT=1`. The project catalog's optional
`employeeEnrollment` entry has mode `authorized-provider-v1`, a pinned
`accountId` and a pinned `providerProjectId`. The internal mapping stored in
the project registry must agree. Keep the provider token server-side; no
remote URL is accepted. Merely adding a catalog entry does not turn it on.
This is permission to use the configured application interface, not a grant
to perform otherwise unauthorized webpage automation or share accounts.

The connector uses Provider jobs at the current API contract. Before it creates
or sends, it checks readiness and the authorized account/project scope.
Before initialization it independently verifies the registered Chat and
provider project membership; it sends the exact issued packet in Instant
mode. A Provider job is accepted only when the completed response belongs
to the expected account, project, conversation and request, and contains
the exact receipt marker for that onboarding digest. This marker records
receipt, not understanding, tool access or work completion. The inspection
endpoint never resubmits an operation.

Alpha automatic dispatch remains paused. Replacing a Chat still requires
a separate old-access revocation verifier, which this adapter does not supply.
Tests use a mocked authenticated HTTP provider. No real account, secret,
existing LaunchAgent, production process or Mac profile is modified here.
