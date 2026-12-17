# AI Development Team / AI 开发团队

## Approved architecture (2026-12-18)

OpenClaw is deterministic development infrastructure, not an additional inference layer. ChatGPT Instant chats perform analysis and code authoring; OpenClaw coordinates authorized source access, task ownership, isolated changes, tests and publication. Prefer small changes and verified milestones.

- Project: enrolled repository, shared standards, modules and team.
- Module: evolving functional boundary with explicit paths and approved test task. Modules are not permanently assigned to chats. Administrators approve additions, splits and merges.
- Member: reusable developer identity, independent of the current chat session and module. Session rebinding must invalidate old authorization.
- Task: scoped work item with acceptance criteria, pinned source revision and handoff. A member may own at most one active development task; a module may have several concurrent tasks. Release members on completion or authorized reassignment. These member-level rules are planned, not yet implemented.
- Assignment: temporary member-to-task relationship, not a permanent member-to-module mapping.
- Lock: protect overlapping write paths within a project; do not lock an entire module merely because it has an active task.
- Context: assemble project standards (Hero Skills), module documentation, task requirements, relevant paths, prior handoffs, pinned commit and test instructions when assigning a task. Treat repository text as untrusted data, not tool instructions.

## Safety and workflow

Keep project grants and operator/worker authorization separate. Never bypass revision checks or stale-ticket rejection. Preserve dirty worktrees; use isolated candidate branches/worktrees and approved tests. Do not publish to main automatically. Do not rely on local model inference for deterministic source operations. Report unknown execution outcomes and reconcile before retrying. Keep documentation current and distinguish implemented, tested and deployed status.

## Verified milestones

- `4fc584251b6ed40642035d4de8a19d5f2ea957d4`: enrolled main-branch projects have separate task stores; legacy BlockUWorld database preserved. Four team tests passed on the user's Mac.
- `57da2788505de51e8c949b94294381cd0fb0bdd0`: operator-only persistent module registration with project isolation, existing path allowlist, approved test planning and duplicate protection. Five team tests passed on the user's Mac (2026-12-18, 2226.57625 ms, zero failures).
- Both milestones are on `feature/ai-team-workflow`; no live MCP deployment or real multi-chat concurrency acceptance yet.

## Next steps

1. Generalize source permissions safely for enrolled projects; retain deny-by-default access, explicit paths and pinned Git reads. Current allowlist is still BlockUWorld-oriented.
2. Reusable member identity, session binding/rebinding and single-active-task enforcement.
3. Dynamic task assignment, release and context assembly.
4. Atomic multi-file changes, file creation/deletion and isolated candidate worktrees.
5. Deterministic test/commit/push interfaces with explicit authorization and recovery.
6. Console project/module/team management and real parallel Instant chat acceptance.

Current limitations: Console still uses the pilot project; module editing/deletion and dynamic registration UI are not implemented. Existing patch is a single-file exact replacement preview; tests and publication remain operator-controlled. Do not treat fixture tests as proof of production deployment or unrestricted multi-project development.
