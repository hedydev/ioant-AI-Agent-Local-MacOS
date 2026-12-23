# BR-06 — Global secretary queue (candidate)

This slice adds a private, durable SQLite queue, not a new Chat session or a replacement for existing OpenClaw MCP execution. It is disabled unless the Black Relay service explicitly enables a project. The ordinary communication path is unchanged; employee requests are proposals scoped to the authenticated current generation, current task/Lead project, and owner approval. A request alone supplies no execution authority. Fixed tasks such as Git inspection, provider health and receipt lookup continue to use deterministic MCP routes rather than local-model inference.

- Owner submit/list/status/review/accept use the existing authenticated project operator. Review binds the request digest and revision; neither the owner HTTP endpoint nor employee tools can claim or report jobs.
- A private local worker grant (0700 directory, 0600 grant and database) scopes the `dot-wow` worker to explicitly enabled projects. The worker supports only list/status/claim/report. Claims are durable and atomic; uncertain work is not automatically replayed. Worker reports do not imply independent acceptance; acceptance requires a real evidence verifier.
- No background model, desktop command, trade, external communication, hidden browser API, arbitrary tool execution or native auto-dispatch is introduced by this slice. The production opt-in and worker polling mechanism must remain subject to the user's actual permissions.
- The synthetic acceptance fixture is deliberately disposable, read-only with respect to production and tests a real separate worker process and independent verifier. Prepare with `node scripts/team-secretary-acceptance-fixture.mjs prepare <new-private-fixture-directory>`; return the recorded evidence digest and decision through the worker, then invoke `verify <fixture-directory> <request-id>`. The verifier compares the actual fixture bytes and exact decision, accepts and revokes the fixture grant. No actual restart is performed.

## Acceptance status (2026-12-23)

- Targeted queue, ingress, existing operator/communication tests: 11/11 passed.
- Initial full Node run: 2069 pass, 2 skip, 11 dependency/environment failures (10 browser fixtures missing Playwright; 1 local screenshot bridge path not configured). Re-running those with explicit installed dependencies and isolated headless Chrome. A baseline comparison is required for any remaining failures.
- Scheduled real Dot wake test is prepared, independent receipt pending. No rollout, no production enablement, no claim of full BR-06 completion. Owner-facing global inbox and production evidence-verification mode still require implementation/acceptance.
