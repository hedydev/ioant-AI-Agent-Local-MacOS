# Team organization and delivery roadmap

Development order: (1) project types, roles, capabilities and skills; (2) employee communication; (3) core autonomous development and execution.

## Organization
Existing projects default to development. Custom project types and project-scoped roles are persisted. Lead remains the unique internal coordinator role. Project type changes require an empty project through the service. Role profiles use revision checks. Requested capabilities are descriptive, not grants.

## Authorization and skills
Effective capabilities are the intersection of role requests and trusted project, task and session grants. The development tool router supports an optional capability policy; production must explicitly wire it and verify authorization at execution time, including queued work. Skills are immutable by project/id/version, separately approved, digest checked and bounded. The service loads approved role skills and passes organization metadata to its context adapter. The canonical adapter can include skill content in the dispatch context; deployment must configure it explicitly.

## Acceptance gates
- Real transport principal and grant resolver, mandatory capability enforcement, revocation tests.
- Canonical context adapter configured and actual delivery verified.
- Non-Git execution environment with separate authorization and settlement; non-development automatic dispatch remains paused until supported.
- Console skill management and browser verification.
- Full regression and local integration verification before moving to communication.

## Communication and execution
Communication must use stable member identities, project-scoped directory, responsibility routing, durable inbox/replies, acknowledgments, escalation and supported provider delivery. Do not assume unattended ChatGPT delivery is available. Core execution retains Git isolation, deterministic shell and QA, durable receipts, review and settlement. No main merge or deployment is implied by feature branch commits.
