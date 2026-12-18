# Team organization and delivery roadmap

Development order: (1) project types, roles, capabilities and skills; (2) employee communication; (3) core autonomous development and execution.

## Organization
Existing projects default to development. Custom project types and project-scoped roles are persisted. Lead remains the unique internal coordinator role. Project type changes require an empty project through the service. Role profiles use revision checks. Requested capabilities are descriptive, not grants.

## Authorization and skills
Effective capabilities are the intersection of role requests and trusted project, task and session grants. The development tool router requires a capability policy in the development runtime; production must explicitly wire it and verify authorization at execution time, including queued work. Skills are immutable by project/id/version, separately approved, digest checked and bounded. The service loads approved role skills and passes organization metadata to its context adapter. The canonical adapter includes approved skill content in the dispatch context; deployment must configure it explicitly. Console supports skill registration and explicit approval.

## Acceptance gates
- Real transport principal and grant resolver, mandatory capability enforcement, revocation tests.
- Canonical context adapter configured and actual delivery verified.
- Logical non-Git execution environment is integrated with dispatch and settlement. Non-development dispatch requires explicit supportsLogicalEnvironment configuration. No filesystem or shell grants are implied.
- Console skill management is implemented; browser verification remains pending.
- Full regression and local integration verification before moving to communication.

## Communication and execution
Communication must use stable member identities, project-scoped directory, responsibility routing, durable inbox/replies, acknowledgments, escalation and supported provider delivery. Do not assume unattended ChatGPT delivery is available. Core execution retains Git isolation, deterministic shell and QA, durable receipts, review and settlement. No main merge or deployment is implied by feature branch commits.

## Verified regression baseline
CI run 50206229490 (131), commit 4ec0ca87daf3ec39c3f356b2e81eb4d65685c843, passed. The logical service test uses real SQLite and service orchestration with simulated provider delivery and acceptance. It verifies custom roles, approved skill content, dispatch, settlement and zero Git calls. This is not live ChatGPT delivery or production authorization acceptance.

## Operator authorization and session binding
The Console now exposes project/task/session capability grant inventories and revision-guarded edits. Empty grants revoke the corresponding scope. Session subjects use stable member ID plus generation; replacement generations do not inherit grants. The service exposes authorizeCapability for development runtime composition. The Console also submits verified session binding requests for idle/unbound members, never working members. A trusted verifyBinding adapter remains mandatory; entering a session identifier does not prove provider authorization. Live MCP wiring, browser interaction and in-flight execution revocation remain acceptance gates.

## Matrix organization and employee communication
The Product Owner approved concurrent development of organization and communication. Reporting relationships use stable member IDs, multiple superiors/subordinates, typed scope and priority, and cycle rejection. Reporting edges do not grant execution permissions. Durable employee mailboxes support typed messages, replies, idempotent request keys, recipient-only acknowledgments and basic rate limiting. Next gates: trusted sender derivation, authorized relationship administration, WhoAmI/directory integration, asynchronous wake/resume and escalation, Console management, and real provider acceptance. Storage primitives alone do not establish live employee communication.

## V1 scope decision (2026-12-18)
Product Owner approved a single Mac, one authorized ChatGPT account, Instant employees, local Git development, matrix organization, asynchronous communication, exclusive response scheduling and Console management. Multi-machine, multi-account, other model providers and reasoning selection are deferred. Preserve provider-neutral interfaces but prioritize integration and real isolated acceptance. MCP does not itself wake ChatGPT; unattended dispatch requires a supported, verified provider adapter. Manual dispatch remains explicit when unavailable.

### V1 communication integration
The team service opens a shared durable employee response lane and mailbox wait store. Supported response verification adapters enable task protection and message delivery. The runtime schedules mailbox messages before new tasks, reconciles stored replies before timeout, and excludes employees with current-generation pending waits from new task assignment. Authenticated employee tools expose message_wait and my_waits. Reply resolution is not proof of provider response completion. Existing task continuation, timeout escalation, fair pagination, real provider adapter and Console controls remain acceptance gaps.

### V1 staffing provisioning
Authenticated leads may request additional non-lead employees. Operator approval reserves capacity. Runtime provisions approved slots using deterministic employee IDs, creates project reporting relationships, and records assigned slots. Manual creation respects reserved capacity. New employees remain unbound until verified Chat session enrollment; no automatic Chat creation is claimed. Multi-process capacity serialization and real provider onboarding remain acceptance gates.

### V1 onboarding
Missing standard development role profiles are initialized without grants or overwriting custom profiles. Dedicated authenticated MCP tool openclaw_team_onboarding returns verified employee identity, role profile, approved skills, effective permissions, current task, reporting relationships, optional trusted project brief, operating rules and a bounded context digest. This is a pull-based onboarding package, not proof of automatic Chat enrollment or onboarding acknowledgment.

### Dedicated employee MCP startup
Use integrations/chatgpt-openclaw/employee-server.mjs with a single registered project route and OPENCLAW_EMPLOYEE_ADAPTER_MODULE pointing to a trusted absolute local adapter module exporting createEmployeeTools({binding}). Employee-only mode excludes all legacy project, computer and global tools, including direct calls by name. The adapter must authenticate the actual employee session and connect to authoritative team state. This entrypoint does not establish ChatGPT connectivity or authorize unattended dispatch by itself.

### V1 provider acceptance contract
Enable policy.requireV1Readiness and policy.requireOnboarding for real autonomous operation. Provider capabilities must explicitly authorize supported unattended dispatch; resolveSessionEvidence must independently prove project/member/session/generation and dedicated scope. Message recipient evidence must include the exact current sessionKey. Never substitute a registered URL or echoed request fields for proof. Verify receipt and response completion separately; uncertainty retains the response lane. Rebinding is blocked while a response lane is active. Configuration readiness is not live acceptance. First validate a four-member isolated project with real authorized sessions, no production deployment.
