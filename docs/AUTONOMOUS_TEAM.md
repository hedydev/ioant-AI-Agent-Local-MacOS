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

## Release acceptance

Demonstrate a goal decomposed into dependent tasks; at least two reusable members working concurrently in separate worktrees; automatic assignment of a subsequent task without a manual continuation message; test and review gates; pause/resume; an approval request; provider-unavailable handling; restart reconciliation; and a Console completion report. Use disposable fixtures first, then an explicitly authorized real project. Report which provider was actually verified. Do not claim autonomous ChatGPT web operation until demonstrated through a supported mechanism.

## Status

Design approved, implementation pending. Existing team and shell primitives are foundations, not proof of autonomous orchestration. Runtime shell enforcement, durable queue integration and provider communication remain open dependencies.
