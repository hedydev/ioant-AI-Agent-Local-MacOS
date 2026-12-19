# Team communication: scheduling and acceptance

## Invariants

- A and B can simultaneously put independent messages into C's project inbox.
  A retried request key is scoped to its sender. It must not produce another
  message or alias B's key.
- One active generation per employee. Tasks and inbox delivery share the
  employee's response lane (reserved, running, or awaiting reconciliation).
  Normally, eligible inbox messages are taken by creation time with a stable
  ID tie-breaker. A pending dependency wait is not a response-lane lease.
- A reply links to a specific message and checks both participants. A thread
  reply already recorded when a wait begins resolves that wait immediately.
  A late answer stays visible but cannot undo a timeout. A timely answer saved
  before the deadline wins even if the scheduler processes it later. An older
  employee generation's wait cannot occupy a replacement's dependency graph.
- Uncertain deliveries retain their lane across restart. Reconcile with the
  existing delivery evidence and do not submit again. On dependency timeout,
  escalate to a different eligible supervisor; if none is available, record
  the timeout without asking the original recipient again.

## Regression and rollout

Run the communication regression in Node.js 24:

```sh
node --test test/team-communication-routing.test.mjs test/team-message-waits.test.mjs test/team-message-delivery.test.mjs test/team-communication-tools.test.mjs test/team-wait-escalation.test.mjs
```

The routing test uses temporary SQLite databases and a controlled transport.
The Alpha adapter is deliberately paused; these tests do not establish live
employee-to-employee delivery. Before enabling it, use dedicated QA employees
and prove that A and B bind to distinct employee/conversation identities,
C receives each question once in a single Chat, replies are separately
correlated, and an interrupted operation can resume without a new send.
Do not enable global automatic delivery to run acceptance. Do not infer a
binding from a Chat title or substitute the actual model when it is unreported.

Message prioritization and notification coalescing are not part of this
change. Any future urgent-message lane should bound starvation and should not
interrupt a generation already in progress.

## Isolated ChatDock fan-in

The opt-in QA adapter pins exactly three employee generations to distinct
conversation IDs in one account/project. The ordinary Alpha client remains
read-only. Unknown or busy provider status leaves a message queued. Each
OpenClaw response lane is a stable ChatDock request ID; completion is read
back from the provider, never inferred from a POST acknowledgement. An
ambiguous submission is not sent again.

The isolated fan-in runner uses local fixture messages from A and B and sends
both through the real ChatDock provider to C in order. A and B must bind to
different QA conversations. The runner checks each real response marker and
routes the reply into the correct OpenClaw QA mailbox. This verifies the
transport and router, not the ability of A and B's models to invoke employee
tools by themselves. No Alpha dispatch switch is enabled.

## Model-originated QA intent (not native MCP)

A dedicated employee MCP connection remains a separate requirement. The shared
entrypoint supplies a project binding but not authenticated caller Chat IDs.
For the isolated pilot only, A/B instead choose among pre-approved harmless
questions via a structured reply. The runner pins the provider job, Chat,
project, account, nonce, creation time, and verified completion, and derives
the sender from this evidence. The only recipient is QA C. Freeform or
mis-scoped output is never treated as a tool call, and the provider request
identity is the mailbox deduplication key. This does not enable Alpha or grant
the models native tools.
