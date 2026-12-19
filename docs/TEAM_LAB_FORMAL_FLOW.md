# AI-Team-Lab formal product flow

The official UI has no synthetic-task button. The Lab intake launcher uses the
actual project data directory and allows only local product request submission
plus authorized reads. Fixture receipts and mailboxes are not product tasks or
the project mailbox; they are not overlaid on the formal board.

1. The Product Owner enters a requirement in the Leader office. A submitted row
   is persisted, not proof of ChatDock delivery.
2. The authenticated Leader proposes a task DAG using the native Lead tool.
   The owner approves the persisted plan. Only then does the existing activation
   path create task rows. If activation needs reconciliation, do not approve again.
3. Developers agree on interfaces and file ownership through project-scoped
   employee communication. The project lobby reads the real employee mailbox;
   private product discussions stay in the Leader office. Missing transport
   must be shown as disconnected, not inferred from empty UI or fixture rows.
4. Independent QA verifies the merge artifact; operations can publish only to
   the approved preview target after QA. A repository, two developer assignments,
   separately bound QA and operations employees, verified transport, and preview
   destination are required for the proposed Snake project.

## ChatDock page lifecycle (design, not activated)

The current provider releases a verified terminal job tab and retains a tab
for uncertain submissions. Workflow-scoped reuse needs a separate idle-tab
lease from the active job/stream lease; simply keeping terminal tabs would
consume the current 1/2-tab limit and block the next task. A trusted Leader may
signal retain/release only for an employee binding in the same project and
generation. ChatDock still owns the decision: before reuse or release, verify
managed target, current scope, provider terminal evidence, no new queued job,
no active stream, and no unresolved submission. Never close a user-owned tab.
Use bounded idle retention and evict only an eligible owned target when at
capacity. Measure navigation avoided and end-to-end latency against baseline
before changing the default. Test late follow-up, worker replacement, restart,
uncertain send, and independent tabs before rollout.
