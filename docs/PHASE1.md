## MCP recent receipt limit (2026-11-09)

The fixed executor and capability response use one per-project limit of 1,000 recent receipts. The console displays the limit from its backend. The full suite passed 1,418 tests, including admission at 999 receipts, refusal at 1,000 and verified readback after archiving 900. The local status command reports NetScale at 100 of 1,000. The operator approved the Web and Tunnel restart. The previous console closed its listener and diagnostic session and its Tunnel exited, but the old Node process hung during libuv exit. Its identity and shutdown were verified before retiring it. New Web PID 68320 reports the 1,000 limit for all ten registered projects. NetScale shows 100 recent, 800 archived and 900 available. After the operator entered the Runtime Key privately and started the channel, Tunnel PID 68739 reached ready. A live MCP capabilities call reported hotLimit=1000, archiveLookupVersion=1 and retainsOperationClaims=true.

## MCP history runtime acceptance (2026-11-02)

New Web and archive-aware MCP are running after explicit operator restart/key entry. The first real local-console archive preserved all500 Alice receipts/reports while moving400 to archive and freeing400 hot slots. Actual cloud result/log readback matched before/after; no task was re-executed. Phase-1 and business/game scopes remain unchanged. See MCP_EXECUTION_HISTORY_20261102.md for complete evidence and legacy Worker test-timing limitations.

## Separate MCP execution history archive (2026-11-02)

Operator-approved local maintenance addresses the proven500-receipt admission limit. See MCP_EXECUTION_HISTORY_20261102.md. Initial full1367 run and archive-focused28 pass; subsequent legacy Worker timing variance/reconciliation is recorded in the linked document. Actual read-only UI preview passed. The operator deferred runtime upgrade. Original Phase-1 audit boundaries and business/game authority remain unchanged.

## Resource-aware MCP rollout (2026-10-31)

See [resource optimization](MCP_RESOURCE_OPTIMIZATION_20261031.md). Fixed exact-commit dirty-tree sync and detached native jobs passed1350 regressions; local SDK status passed with no model/desktop. All existing tool grants and Ollama configuration are unchanged. Live0.10.0 health and actual cloud actions/capabilities/status are now verified with no loaded model; operator-relayed final calling-Chat schema/read-only acceptance also passed. No more service restart or real business replay is required. Phase-1 audit restrictions remain unchanged.

## Latest MCP fetch continuation (2026-10-31)

See [fetch checkpoint](MCP_REPOSITORY_FETCH_CHECKPOINT_20261030.md). MCP0.9.1 fixed refs-only fetch passed1338 regressions and is verified in live same-child health. Operator restart was already complete; continuation did not restart services. Actual actions advertises fetch and workflow read-only calls passed after one Chrome Refresh. The operator relayed final caller-schema/read-only acceptance; no further browser verification is needed. Temporary automation was deleted; normal supported execution/verification goes to ChatGPT Chat. No business fetch/build or unknown operation was replayed. Phase-1 audit boundaries are unchanged.

# Phase 1 — Local read-only browser audits

## Separate operator-approved project console update

Read PROJECT_AGENT_ACCESS_AND_UI_20261030.md for full project-tool opt-in, actual
NetScale MCP permission readback, project-specific Web views and removal of two
obsolete test Agents. Full1327 tests pass; actual Chrome UI was exercised. This
changes the separately invoked MCP workflow, not Phase-1 read-only audit behavior.

## Current separate MCP rollout acceptance (2026-10-30)

Live0.6.0, refreshed fifteen tools and registered dynamic routing. Real ChatGPT web
ordinary conversation onboarded an unregistered owned repository, provisioned its
isolated native Agent, fast-forwarded the exact commit, executed two tracked steps
and read matching JSON/ZIP reports with cached:true. Local independent evidence
agrees. Full1299 tests pass. See GENERIC_WORKSPACE_ACCEPTANCE_20261030.md and the
current QUICKSTART. Workflow durable handoff revision16 saved; human acceptance
pending. Older source-only/pending-rollout notes below are historical.

## Dynamic generic workspace source (2026-10-30)

0.5.0 removes the startup project snapshot/enum in registered mode, adds global
workspace discovery/connect, isolated deny-all native Agent provisioning and
persistent at-most-once onboarding receipts. Same-connection third-project routing
and all 1291 Node tests pass. Read GENERIC_WORKSPACE_ACCESS_20261030.md for cause,
scope and pending actual rollout/web acceptance. No production example project runs.

## Generic MCP integration candidate (2026-10-30)

0.4.0 source integrates generic repository tasks, data-driven independent project
bindings and grants, private declared text/JSON/ZIP-member artifacts, and ordinary
conversation tool instructions. Two real temporary Git checkouts passed the same
MCP-admission/runner/update/report/cache path. Missing declared artifacts cannot
be successful from exit code alone. Existing foreground runtime remains 0.3.1;
source/fixture validation is separate from pending cloud metadata/web acceptance.
Read the latest section of `CONVERSATIONAL_LOCAL_EXECUTION_20261030.md`.

## Generic conversational execution checkpoint (2026-10-30)

The operator clarified that AWS/Alice are examples, not requests for additional
project-specific bridge code. Read `CONVERSATIONAL_LOCAL_EXECUTION_20261030.md`.
A project-independent, pinned Git task-definition/script kernel and five tests
are now implemented; full Node regression passed 1270/1270. This is an offline
source checkpoint, not deployment: online MCP remains 0.3.1, with its existing
registered actions only. Data-driven workspace grants, generic MCP dispatch and
bounded declared-artifact reading remain in progress. No AWS project registration,
remote diagnostic, live job replay, Tunnel restart or plugin Refresh occurred.

## Separate current executor acceptance (2026-10-29)

The current ChatGPT-led Ops workflow is separate from this historical Phase-1
audit. New passive capability inventory and explicit terminal fixture acceptance
are documented in `WORKFLOW_EXECUTOR_CAPABILITIES_20261029.md`. The actual Mac
terminal file write and independent readback passed without model inference,
browser actions or chat sends. This does not validate a ChatGPT transport roundtrip
or background message delivery, change Phase-1 behavior, or deploy/restart the
private Worker runtime. Full regression evidence is recorded in the main task
ledger for this additive change.

## Product scope (2026-10-23)

**Implemented in repository:** explicit watchlist, exact tab matching, sequential OpenClaw snapshot collection, local Ollama analysis, SHA-256 change detection, redacted private Markdown report, correlated JSONL diagnostic events, opt-in watch loop, unit/integration test fixtures. One browser profile per site.

**Not proven on user's Mac:** OpenClaw CLI installation, Gateway lifecycle, Chrome compatibility, Ollama availability at 11435, actual model correctness/latency, authenticated site navigation. Record real output before claiming acceptance.

**Deferred:** ChatDock integration, browser click/fill/action tests, full screenshot/vision audits, automatic navigation/following links, autonomous OpenClaw tool-using agent, Git/project mutation, Mac/Mint shell operations, cloud LLM, concurrent live multi-profile load, notifications and unattended schedules.

## Why stage 1 uses OpenClaw CLI + Ollama directly

We use OpenClaw as the browser transport, but invoke only `browser tabs` and `browser snapshot` in the runtime. Ollama `/api/chat` is called directly on loopback. We intentionally do **not** call `openclaw agent` yet: unrestricted tool-calling by a local model would mix untrusted webpage text with a potentially powerful executor. This is a safer stepping stone toward later agent orchestration.

## Existing environment discovery

Before any install advice, run `node src/environment.mjs scan` and see [Environment Registry](ENVIRONMENT_REGISTRY.md). `scripts/preflight.sh` saves a private snapshot to LunaDrive before checking live services. A missing PATH command is not proof of missing installation. User machine results remain unverified until the Mac runs the scan.

## Bootstrap on Mac

1. Ensure `/Volumes/LunaDrive` mounted and writable. `bash scripts/dev-env.sh check` fails closed if absent or inherited cache paths mention old `/Volumes/MacDev`.
2. The repository's own read-only Node scripts work with Node 20+ and **do not pin a runtime in package.json**. OpenClaw itself has a separate, stricter runtime policy (currently Node 24.22.1+ on 24, or 26.12.1+ on 26). Inspect any existing OpenClaw-managed or version-manager runtime first; do not automatically reinstall Node solely because `cd` activated fnm.
3. Install and onboard OpenClaw **manually** using official instructions at https://docs.openclaw.ai/install and https://docs.openclaw.ai/gateway ; do not use a second Chrome Bridge concurrently with ChatDock.
4. Use an isolated OpenClaw browser profile. For private sites, sign in manually in that profile; do not share credentials, import your normal Chrome cookies, or expose a remote Gateway just to pass phase 1.
5. Existing Ollama is expected at `http://127.0.0.1:11435` (not `/v1`). Use `curl -fsS http://127.0.0.1:11435/api/tags` to verify your installed model id. Default `gpt-oss:20b`; override with `IOANT_OLLAMA_MODEL` if needed. No model download is automated.
6. Start OpenClaw Gateway, then run `openclaw browser --browser-profile openclaw start` and `openclaw browser --browser-profile openclaw open https://example.com` manually. Check `openclaw browser --browser-profile openclaw --json tabs`.
7. Run `bash scripts/dev-env.sh exec node --test` and `bash scripts/preflight.sh`. Run `bash scripts/dev-env.sh exec node src/audit.mjs --once --id example`. Review the local Markdown report path from console.

## Command reference

```bash
# Mac, repo root; tests:
bash scripts/dev-env.sh exec node --test
# Available targets:
bash scripts/dev-env.sh exec node src/audit.mjs --list
# Run a single safe pass:
bash scripts/dev-env.sh exec node src/audit.mjs --once --id example
# Force another report if page is unchanged:
bash scripts/dev-env.sh exec node src/audit.mjs --once --id example --force
# Observe changes only while foreground process runs:
bash scripts/dev-env.sh exec node src/audit.mjs --watch --id example --interval 300
```

Edit `config/sites.json` to explicitly authorize further sites; these edits must be reviewed by the operator. URL rules reject plain HTTP unless loopback, fragments, query strings and embedded credentials. Keep local/private URLs out of commits: make a local config copy `config/sites.local.json` and use `--config config/sites.local.json` (ignored by Git). Only already-open exact URL matches are snapshotted. Reopen a redirected page under an explicitly approved canonical URL after review.

## Acceptance checklist

| Check | Evidence required |
| --- | --- |
| Node unit and mocked end-to-end tests | `node --test` all pass |
| OpenClaw Gateway and browser readiness | `openclaw gateway status`, `browser tabs`, `browser snapshot` |
| Ollama local inference | tags returns selected model, one `/api/chat` turn works |
| Capture exact authorized tab | one `example.com` snapshot, no missing/extra tab |
| Report provenance | Markdown SHA/time/run ID plus JSONL correlation |
| Repeat unchanged audit | prints UNCHANGED, no extra inference |
| Security | malicious webpage text never executed; model cannot access shell/browser tools |
| Real-world UI quality | manually compare report against screenshot; phase 1 is not a click-based acceptance test |

## Failure interpretation

- `No matching open tab`: use the exact URL and profile; no automatic navigation.
- `tabs was not JSON`: validate OpenClaw CLI version; do not silently parse ambiguous text.
- Ollama connection failed: inspect local `11435` service; nothing is automatically restarted.
- Invalid model response: record failure, do not fabricate a success report.
- Unknown login/redirect: inspect manually, re-authorize exact final URL.
- LunaDrive missing: reattach and verify APFS mount; no internal disk fallback.

## Known gaps

1. Model cannot see visual layout from accessibility snapshots; screenshots/vision deferred.
2. Read-only snapshots do not prove click paths, authentication or business correctness.
3. Current redaction is best-effort; do not audit pages with secrets/medical/banking content in phase 1.
4. Report/event retention and one-watcher lock are not yet implemented; manually manage only generated outputs after review.
5. No automatic site update notifications while detached, no persistent service or cron setup.
6. A unit/integration mocked test is not proof of live OpenClaw compatibility; real Mac check still required.

Sources: https://docs.openclaw.ai/cli/browser , https://docs.openclaw.ai/providers/ollama/configuration .

## Node runtime separation (2026-10-23)

The initial repository mistakenly placed OpenClaw's latest runtime floor in the **project's** `package.json` `engines.node`. This triggered `fnm --resolve-engines` automatic install prompts even when Node 24.21.0 was already available and sufficient for the stage-1 inventory/audit scripts. The project-wide engine constraint was removed; scripts/preflight.sh now checks the actual stage-1 minimum (Node 20+) and merely warns when the *current shell* Node may not satisfy OpenClaw's separate runtime requirement. OpenClaw compatibility must be verified using the runtime its own launcher actually selects. No installation, `fnm` global-default change, or other project runtime change is authorized by this fix.

## Single-command operator path

When `main` is synchronized, the preferred phase-1 acceptance command is:

```bash
bash scripts/bootstrap-phase1.sh
```

This installs the official **isolated** CLI only when missing and never installs a persistent Gateway service. It checks already installed Ollama models, uses a transient token-authenticated local Gateway only if another healthy Gateway is not found, and shuts down only its own process. Review `README.md` for a one-copy command including Git fast-forward pull. A nonzero result means the live browser acceptance is incomplete; inspect the bounded error and private Gateway log path.

## Real Mac acceptance observation (2026-10-23)

- Successfully installed isolated Node **24.22.1** and **OpenClaw 2026.10.6** (installer output).
- Bootstrap tests ran: **16 pass, 1 fail**, at `test/bootstrap-contract.test.mjs`; static regex matched documentation string `fnm installation` as if it were an `fnm install` command. The assertion was narrowed and regression test added.
- Bootstrap halted before checking Ollama, starting Gateway/browser, or generating a report.
- Next run: `git pull --ff-only origin main`, then `bash scripts/bootstrap-phase1.sh`. It should discover existing private CLI and skip reinstall. Record actual output; no live browser success claimed yet.

## First real browser/AI smoke run — PASS (operator log, 2026-10-23)

The corrected one-command Mac bootstrap succeeded. It opened `https://example.com/` under the OpenClaw browser profile, ran the `example` audit with local Ollama, printed a private Markdown report in the LunaDrive audits directory, and executed temporary Gateway shutdown. Bootstrap also reported passing project tests.

This is **a verified operational smoke run from user-provided terminal output**, not certification of report accuracy or full UX security. The report body is not available here and has not been evaluated. The earlier 16/17 test error in this document refers to a **historical failed attempt** and was corrected before this success.

Remaining optional sign-off:
- Inspect report contents against actual page evidence.
- Re-run an unchanged-page audit and verify SHA-based skip.
- Verify deliberate failure cases on the Mac without exposing sensitive pages.
- Test opt-in foreground watch start/stop if continuous observation will be used.

No Stage-2 browser click/fill/action, model tool execution, unattended agent, ChatDock connection or remote shell access is enabled by this result.

## Evidence-linked audit v2 (committed, Mac rollout pending)

Following the first live report, its assertions could not be reconciled against quoted source lines. Evidence protocol v2 introduces deterministic `L0001`-style IDs for **redacted, bounded** accessibility-snapshot lines. Ollama observations must specify `claim` and `evidence_line_ids`; a pure local validator resolves exact IDs to source excerpts and moves missing/invalid citations into an explicit unverified section. Model-provided quote text is ignored. The report includes counts, the evidence protocol, truncation status and model-assessment disclaimer.

Validation design: the model never executes page content; citations do not certify claim-to-evidence entailment, visual appearance, link functionality, page semantics or accessibility standards. The source remains best-effort redacted; never scan secret-bearing pages in Phase 1. The full raw browser snapshot is not written to disk, only brief redacted excerpts of lines the model cites in the final report.

The persisted state now includes `evidenceSchemaVersion: 2`. The first audit after this update creates a fresh evidence report even when its bounded snapshot SHA matches a v1 report. Later unchanged captures return `UNCHANGED` before Ollama inference. `--force` deliberately requests a new report.

`scripts/bootstrap-phase1.sh` now:
1. Reuses a unique existing `https://example.com/` browser tab, or opens the page if none is present; fails visibly on duplicates.
2. Runs the real audit once (new report or unchanged skip), immediately runs it again and **requires `UNCHANGED example`**; this checks the unchanged-page path on the user's Mac without persistent monitoring.
3. Stops only the Gateway it started.

**Status:** code and mocked tests prepared; user has not yet run v2 on Mac. Successful v1 smoke proof remains valid, but v2 evidence quality and Mac dedup still need evidence.

## Report location acceptance — Mac Desktop (2026-10-24)

Human-facing Markdown reports: `~/Desktop/Ioant-AI-Agent-Reports/<site-id>/<timestamp>.md`. Private audit state, SHA hashes and diagnostics still live under the LunaDrive `audits/<site-id>` directories. New reports are written straight to Desktop; existing Markdown reports can be copied there without overwriting or deleting their LunaDrive originals via `bash scripts/dev-env.sh exec node scripts/export-reports.mjs`.

The unchanged-snapshot skip requires the referenced previous report to exist at its Desktop destination. If the report is absent, it is regenerated instead of silently skipping. Unit and mocked end-to-end tests cover the new behavior.

**Mac acceptance:** verify the file appears on the Desktop, old reports copied safely, new owner-only permissions and repeat unchanged behavior. This is not yet verified on the user's Mac. Desktop/iCloud sync may transmit private report excerpts depending on Mac settings; use only approved non-sensitive pages.

## Desktop permission regression: corrected test, Mac rerun pending

Actual Mac test result: `28/29` pass, with a test-fixture-only failure on supposedly public directory permission. The developer wrapper enforces `umask 077`, so requesting `0o755` during `mkdir` was insufficient to produce a world-readable directory. The safety checker correctly accepted the actual private `0o700` directory.

The test now first creates the fixture, explicitly `chmod(0o755)`, checks mode bits, verifies the safe rejection, then resets permissions to `0o700` and verifies success. This behavior was reproduced under `umask 077` using a local Node 22 test snippet; **full Mac tests have not yet been rerun**.

To finish rollout, fast-forward `main`, run all tests, export older `.md` files to `~/Desktop/Ioant-AI-Agent-Reports`, and open that folder. The export is intentionally after tests in a `&&` chain. It preserves original LunaDrive reports and never overwrites Desktop reports.


## Report severity calibration and evidence-based review (2026-10-24)

Real-file acceptance evidence: pre-evidence and evidence-v2 Markdown reports for the same browser snapshot hash produced `info` versus `warning` severity. The second report's accessibility concerns described missing *test evidence*, not observed broken functionality; that distinction needs to be visible.

The analysis policy now treats model `severity` as an unverified opinion. Model output may include `issues: [{claim, severity, evidence_line_ids}]`. Exact numbered-line IDs are resolved from the redacted snapshot and invalid references are kept as uncited proposals. Only cited issue candidates affect **Review priority** (info/warning/critical), and every such candidate remains `manual verification required`. A valid citation does not confirm the interpretation. Lack of heading/contrast/keyboard/screenreader evidence is an uncertainty and should not elevate priority.

The state file keeps `evidenceSchemaVersion: 2` and now also `analysisPolicyVersion: 2`. This avoids silently skipping the first new-policy report based on unchanged SHA. Thereafter, repeated unchanged captures skip inference.

This change neither adds browser actions nor introduces visual/interaction accessibility testing. Real Mac rollout/test output and confirmation of the report's judgment remain pending.


## Phase-1 report semantic consistency patch (policy v3, 2026-10-24)

New evidence: the third on-Mac Markdown report, timestamp 2026-10-23T16:35:00Z, has the same snapshot SHA as prior reports and correctly returns `info` review priority. Nonetheless, the model cited `L0002-L0005` (separate language paragraphs) while saying *a paragraph with multilingual content*, and its unchecked remediation said *Add a clear heading* despite explicit uncertainty about whether any heading exists.

The deterministic guard now checks this specific, generalizable *structural* contradiction (singular multilingual-paragraph claim vs two or more distinct cited paragraph nodes); it sends the claim to the insufficient-evidence section. It deliberately does **not** claim to verify all semantics or accessibility. Other observations still need human review.

The report renderer now withholds raw proposed webpage edits when there are no cited issue candidates, and substitutes an explicit `verify uncertainties first; no changes established` notice. When there are cited issue candidates, model recommendations are labelled unverified and must be manually confirmed before any change.

The state now distinguishes `analysisPolicyVersion: 3` so the first run after this policy update generates a new report even if the underlying snapshot hash has not changed. Existing Desktop output and strict OpenClaw `tabs`/`snapshot` restrictions remain intact. Five additional pure-function checks passed; full macOS tests and real runtime confirmation remain outstanding.


## Policy-v3 test-suite correction

Operator Mac output after latest update: **38 total / 37 pass / 1 fail**. The sole failure was an obsolete report-heading assertion in `test/evidence.test.mjs`; this test expected `Model claims without valid line citations` after the report had deliberately renamed its section to `Model claims with insufficient evidence (unverified)`. The same test output demonstrated correct source-linked claims and the three invalid/uncited observations. Changed the assertion only; production code and semantic guard are unchanged.

A targeted code-path reproduction passed. Full-suite pass, dedup proof (`UNCHANGED example`), and new v3 Desktop report still require Mac execution. Use the standard one-command bootstrap after fast-forwarding `main`.


## Fourth report: complete evidence references for enumerated paragraph languages (2026-10-24)

Fourth real local report shows the intended `info` triage, separate multilingual paragraphs, and conditional-only manual checks. Its same SHA-256 confirms no detected change in bounded page text since earlier reports. However one observation explicitly lists six languages while the report quotes source lines only for English, Arabic, Chinese, and French (four citations).

Root cause: static per-observation citation truncation to four in `parseAnalysis` and `attachEvidence`, plus an equivalent model system-prompt limit. In `analysisPolicyVersion: 4`, all three limits become eight. A structural evidence-count rule prevents a claim listing several separately presented paragraph languages from appearing fully cited if the number of distinct paragraph source lines is lower than the number of languages named. A full six-line citation passes; a four-line citation for six claimed paragraph languages is explicitly moved to unsupported evidence.

This is a limited structural consistency rule; it does not independently recognize each language and does not validate translation fidelity, visual appearance, keyboard navigation or accessibility. Old reports are preserved on the Mac Desktop. The first v4 run creates a new report even when the SHA is unchanged, then another identical run should return `UNCHANGED`.

**Mac acceptance pending:** run project Node tests and the one-command bootstrap if another live sample is desired; record actual test output and the second `UNCHANGED` log. No reinstallation or other-device operations required.


## Fifth report evidence/content sign-off — sample site (2026-10-24)

The fifth actual local report `2026-10-23T17-07-25-282Z-3b628081.md` demonstrates the revised model's six separate language paragraph descriptions with six separate citation excerpts (`L0002-L0007`) plus IANA link label and target citations (`L0008-L0009`). The report's two risk fields are both `info`, with no unsupported claims and no unsolicited page-modification instructions. The browser snapshot hash is identical to the four prior sampled reports.

**Accepted from operator evidence:** report content shape and evidence alignment on the simple `example.com` case. **Not yet accepted:** independently confirmed full test count, unchanged-page second pass, more complex multi-page audits, visual accessibility and functional interaction. Stage 1 remains read-only, with Desktop Markdown output and LunaDrive-only diagnostic state.

No code change is necessary for this simple example based on the fifth report; prioritize real-site evaluation after the remaining runtime checks.


## Separate Stage-2 17880 disposable BDS startup integration (2026-10-24)

This is **not Phase-1 browser auditing**. The separately invoked Stage-2 watcher gained the explicit `--enable-alice-lab-startup-probe` gate and `alice-lab-startup-probe` structured action to reuse AliceAI's existing one-shot *17880 disposable experimental BDS* startup-and-stop script, after fixed clean-main Git/ff-only pull/sync and isolated readiness checks. The launcher never automatically changes Chrome permissions or BDS port 17879. Before any local workflow step, a private durable one-shot claim is recorded so crashes, duplicate task IDs and unclear feedback cannot reattempt the lab start. Only bounded validated schemaVersion-1 lab reports can be returned, and success requires positive lab BDS exit and resolved module imports; an unverified shutdown requires manual investigation. No sudo password handling, process killing or automatic resets were introduced. New mock guard/report and static opt-in regression tests were added. This change has not been validated on real Mac+Mint and does not upgrade the acceptance status of Phase 1 or AliceAI in-game behavior. See `docs/CHATGPT_LOOP.md`.

## AliceAI multi-Worker Project registration pilot (2026-10-27, source only)

An independently supplied AliceAI ChatGPT Project/Chat URL has been added to `config/chat-projects.json` with the existing `alice-ai` Agent identity. See `docs/ALICE_MULTIWORKER_HANDOFF_PILOT_20261027.md`. This source-only registry change does not start a second Worker, operate the browser, change host privileges or imply actual cross-chat handoff; Mac regression and Chrome exact-tab verification remain pending.


## Independent local chat Agent (2026-10-29)

After the requested Git checkpoint was pushed and verified, a separate local-chat Agent (本地聊天) was configured using installed Ollama GPT-OSS 20B, default low thinking, separate private workspace/sessions and denied action tools. A narrow correction to the existing GPT-OSS reasoning capability metadata enabled explicit high-effort requests. Existing project Agent entries and running services were preserved. Actual Gateway multi-turn context and arithmetic checks passed, including an explicit high-effort request. Full regression: 1215/1215 passed. See docs/LOCAL_CHAT_AGENT_PLAN_20261029.md for measurements, cold-loading limits and commands. Operator UI acceptance and the original ChatGPT web computer-tool metadata refresh remain pending.


## Local chat Qwen supplement (2026-10-29)

The operator requested a Qwen supplement. The installed qwen3.8:27b-mlx alias passed the same bounded local API greeting and work-rate probes, with generation around 7.4–7.8 tokens/s and correct 10.5-day answer. It was added as an explicit session-selectable alternative for local-chat, preserving GPT-OSS as default, all existing Agent entries and denied action tools. Native config dry-run, private backup, exact disk comparison and four live config layers passed. Full regression: 1216/1216. Details and Gateway acceptance limitations are in docs/LOCAL_CHAT_AGENT_PLAN_20261029.md.


## Shared direct MCP and project chat continuity (2026-10-29)

Explicit --shared-projects mode adds seven-tool routing and immutable revisioned handoffs while retaining fixed-mode compatibility. Workflow and Alice local MCP status passed independently. An actual workflow handoff saved through MCP was resumed by a new client/process with current operation receipts; Alice stayed empty. Native plugin-page setup steps use fixed, authorized OpenClaw actions without local-model planning, screenshots, browser Relay/CDP or chat sends. Full suite passed 1233/1233 at test-concurrency=4; a default-concurrency legacy Worker wait-window failure was preserved, its isolated rerun passed, and no assertions/timeouts/Worker logic were changed. Final targeted follow-up passed. Shared Tunnel deployment, actual fixed native UI steps, and ChatGPT web acceptance remain pending. See docs/CHATGPT_PROJECT_CONTINUITY_20261029.md.


## Shared MCP live metadata rollout (2026-10-29)

Foreground tunnel restarted by user with private Runtime Key entry; actual shared-project child and successful cloud polls verified. Native OpenClaw Chrome setup completed Plugins → OpenClaw Mac → Manage → Refresh tools once; cloud initialize/discover/tools-list responses were 200. No permission/auth/version changes or chat sends. Shared local project-key cursor task and cached receipt passed, with independent history confirming only get_cursor_position. Full suite 1241/1241. Actual Alice new-Chat projects/status/resume and web computer-task acceptance remain pending user results. See docs/CHATGPT_PROJECT_CONTINUITY_20261029.md.


## Shared MCP actual ChatGPT web acceptance (2026-10-29)

Alice new-Chat projects/status/resume returned the correct independent Agent and handoff revision 1, matched by three successful cloud calls. Workflow web status/task/result then completed web_cursor_accept_20261029_a7c4d9e2 and returned cached:true, computerToolSucceeded:true, workerUsed:false. Cloud calls increased from 3 to 6, all 200. Independent exact-session history contained one get_cursor_position and its native coordinates matched the user report. No action was repeated for audit. The direct routing/chat-continuity/native-read/cache phase is ready for user acceptance. Arbitrary app/file effects and Alice computer permissions are not implied; Alice remains a no-tools advisor. Full regression at that phase was 1241/1241.

## Alice computer rollout preparation and 10% usage checkpoint (2026-10-29)

Prepared fixed Alice-only config/role migration and three policy tests. Native CLI
dry-run on the actual Mac returned validated, configurationWritten:false and
roleWritten:false. Full regression passed 1244/1244 at concurrency 4. No Alice
permissions, running services, Tunnel metadata or existing Workers were changed.
The five-hour usage window reached 10% remaining; source/docs are being committed
and pushed with remote-SHA verification. Concrete scope, commands and remaining
approval/live acceptance are in docs/ALICE_COMPUTER_AGENT_ROLLOUT_20261029.md.

## Alice computer rollout applied and locally accepted (2026-10-29)

User explicitly approved “启用 Alice 电脑工具”. Fixed helper returned applied with
private backup, exact whole-config disk comparison and live Gateway policy checks;
otherAgentsChanged:false, shellEnabled:false, explicitServiceRestart:false.
Alice shared-MCP readiness passed. Operation
shared_cursor_33ef7232-7c1b-449c-8a13-60de34210ee5 passed locally and same-ID
receipt returned cached:true. Independent exact-session history contained one
computer/get_cursor_position and no other tool calls. No task replay, screenshots,
window enumeration, movement, clicks, input or message sends. Existing Tunnel and
Workers were unchanged. Latest source regression remains 1244/1244; no executable
source changes after that run. Alice web-originated computer tasks and arbitrary
application/file effects remain separate acceptance; see rollout document.

## Operator project usage and Alice web acceptance handoff (2026-10-29)

After usage reset, read-only shared Alice readiness and handoff revision 2 passed;
only the original completed Alice cursor receipt exists. Tunnel HTTP readiness
and recent successful cloud polling were observed without restarting it or
retrieving its key. Added docs/CHATGPT_OPENCLAW_QUICKSTART.md with project Chat
instructions, daily task/handoff procedure and a receipt-first one-shot Alice web
cursor acceptance prompt. Corrected stale current-state descriptions in README,
continuity and canonical handoff. No executable/config/role/Worker changes or
desktop tasks in this step. Documentation links, bounded IDs and whitespace
checked; prior unchanged-source regression remains 1244/1244, not rerun for docs.
Genuine Alice web computer invocation remains pending user Chat; this Codex
session has no OpenClaw Mac connector. Do not equate local status or generic
cloud call counters with acceptance of that specific web task.

## Actual Alice web native cursor acceptance (2026-10-29)

User returned actual Alice web status/resume revision 2/result not_found/task/
same-ID cached result for web_alice_cursor_20261029_262d997ddf7c. Local durable
receipt independently confirmed returned, correct alice-ai project/Agent,
computerToolSucceeded:true, workerUsed:false and cached:true on readback. Exact
session history contained one computer/get_cursor_position and native x=1295,
y=684 matched the web report. Cloud tools/call increased 11→16, all HTTP 200.
Audit read only existing receipt/history/metrics; no task or desktop operation
was repeated. Private proof is verification/alice-web-cursor-history.json in the
LunaDrive project cache, not Git. Both projects now have actual web native-read/
cache evidence. Arbitrary application effects and project-development acceptance
remain separate; no human completion event inferred from a pasted model report.
Documentation-only update; executable source regression remains 1244/1244.

## Registered asynchronous project execution (2026-10-30, source validated)

User requested pinned Git update, registered local scripts/tests and usable
receipts through MCP. Added fixed Alice main/clean-origin/ff-only action, targeted
and full Mac Python test evidence, durable asynchronous claims/project lease,
bounded streaming redacted logs and paginated report tool. No raw shell/path/argv
input, model inference, Agent permission changes or legacy Worker integration.
Shared catalog is eleven tools; fixed mode stays four. Optional handoff
execution_ids persist same-project job references separately from computer IDs.
Full source suite 1259/1259 passed; shell syntax/whitespace and actual local
config dry-run passed. Actual Alice job and web metadata rollout remain pending
at this source checkpoint. See docs/PROJECT_EXECUTION_MCP_20261030.md.

First actual local execution stopped before checkout/tests with cached blocked
receipt alice_regression_20261030_f25770f70548, candidate_tree_too_large.
Read-only evidence established 38634-byte NUL tree metadata falsely inherited
text-line truncation despite no streaming callback. Fixed that boundary; added a
real NUL-metadata subprocess regression. Full suite now 1260/1260. No tree guard
was weakened, no old ID replayed, no Alice source change occurred in that attempt.

## Actual pinned Alice update/regression/report MCP loop (2026-10-30)

Fixed local enrollment applied without Agent/config/service permission changes.
After the metadata fix, a new intentional operation
alice_regression_20261030_7281ce874993 completed via local MCP. Repository main
fast-forwarded d075c2f → e12038b23dd20a956bff8c0748576dc98fcc3fde, targeted
v2 Python 7/7 and full Mac Python 225 tests (3 skipped) exited 0. Independent
Git read confirmed main, exact HEAD and clean tree. New MCP process retrieved
cached:true. Report was read entirely through MCP pagination: 12 pages,
46264 bytes, SHA256 matched the receipt, both suite summaries present. No model,
old browser Worker, Mint SSH/Node24, deployment or gameplay operation. Source
regression 1260/1260. Old blocked ID preserved. Foreground/cloud eleven-tool
rollout awaits user restart/private key entry, then metadata Refresh; not yet
claimed as actual web execution acceptance. Current Alice revision 4 development
handoff must be preserved, not replaced by connection-only summary.

## Eleven-tool foreground and cloud metadata rollout (2026-10-30)

User restarted the original foreground client and privately entered Runtime Key,
then confirmed Refresh tools. New client PID 39855 / source MCP child 39876 were
observed with shared two-project flags; loopback port changed to 59383, recent
cloud polling and readiness passed. Cloud MCP observation reported
ioant-openclaw-direct version 0.3.0, and initialize/discover/tools-list returned
200. No chat-originated tools/call yet at rollout observation. Native setup
inspection could not identify a unique registered plugin window, performed no
input/clicks and closed only its own execution; user performed Refresh instead.
Alice revision 4 development facts were preserved in revision 5, with actual Mac
results and separate execution_ids now safe after source reload. New-tool web
queries remain pending user report; do not replay the completed Git/test job.

## Web report empty-object diagnosis (2026-10-30)

User returned actual web resume revision 6, enabled action and passed/cached:true
receipt, including correct commit and test counts. Two report offset=0 reads
returned {}. New cloud tools/call count is 5, all 200. Read-only stdio and an
isolated official tunnel-client Go dev proxy returned full 4000-character report
pages with original SHA; no file corruption or local-forwarding failure reproduced.
No production logic changes or task replay. Requested one web tail read offset
46200 (64 characters) to distinguish size from output-format handling. Explicit
report output schema/structuredContent is absent but not yet proven causal.
See docs/PROJECT_REPORT_EMPTY_RESPONSE_20261030.md; raw proof stays private.

User tail probe offset 46200 (64 characters) also returned {}. Added report-only
explicit outputSchema and matching structuredContent/JSON text, renamed business
body content to logText and exposed page/total character counts. Server version
0.3.1. Five contract tests include real MCP SDK validation and rejection of empty
structured output; full suite 1265/1265 passed. Official local Go dev proxy raw
HTTP retained matching structured/text channels at 4000 and 64 characters with
the unchanged original report SHA. No job/log mutation or execution replay.
Live foreground remains 0.3.0 until the prepared fix is loaded and metadata
refreshed; actual web correction remains pending. Closed-source internal parsing
cause is bounded, not claimed as directly observed.

## Actual web report correction verified (2026-10-30)

User restarted/refreshed and returned actual report pages at offset 46200/0:
state=report, nonempty logText, pageCharacters=64/4000, totalCharacters=46264.
Independent read of original file confirmed exact prefix and 64-character tail,
unchanged complete SHA and original passed job. Cloud MCP discovery explicitly
reports server 0.3.1; the new instance has four tools/call all 200, not all
individually attributed to the user's two displayed report calls. Behavior
correction is confirmed by actual page contents and metadata. No job reexecution,
model call, Git update, test run or report/receipt mutation occurred. Full source
regression remains 1265/1265; only docs/ledger updated after the source fix.
Technical acceptance is ready; human task completion remains explicit. Do not
repeat restart/Refresh/cursor probes/completed Git or Python work.

## 2026-11-01 — Execution playbook clarification

Added docs/MCP_EXECUTION_PLAYBOOK.md and linked it from AI/ChatGPT entry points.
It specifies deterministic Git/build/test routing, verified tool paths and cwd,
tracked task/artifact requirements, optional isolation and reconciliation before
new work after an uncertain Agent timeout. Read-only MCP calls observed enabled
repository tasks, a cached native timeout with exec/write evidence and a generic
Git inspection failure; no business task was submitted. Those failures remain
unresolved. Documentation does not change tool schemas or runtime behavior.

## 2026-11-01 — Current checkout policy and deterministic execution

See docs/MCP_CURRENT_WORKSPACE_20261101.md. Operator requires the existing directory
and checkout state by default, with no implicit branch/HEAD attachment or isolation.
Source candidate0.11.0 adds current-mode tasks, detached-aware read-only inspection
and branch-preserving sync. Runtime/validation evidence is recorded in that document.
Old uncertain operations and business repositories are not replayed or repaired.

## 2026-11-06 — Console queue and resource visibility

See [execution queue delivery](CONSOLE_EXECUTION_QUEUE_20261106.md). Four task tabs,
read-only native slot/lease evidence, per-project fixed executor scope and honest
resource/unknown consumption reporting are implemented. Full1391 Node tests pass;
actual Chinese/English read-only browser preview verified queue/history behavior.
Production Web reload subsequently completed after explicit operator approval;
Runtime Key was entered privately, and actual MCP capabilities plus ready health
and production SSE/tabs passed. Existing business tasks were not unlocked/replayed.
The separate retained Alice native owner remains visible and unresolved.

## 2026-11-06 — Compact UI and reviewed stale computer lane recovery

Task queue is default; overview is transport-only, with explanations behind ?.
Full1395 tests at concurrency4 passed. Exact native timeout plus exited local
runner evidence allowed reviewed compare-and-release of the single old Alice
inference lane, preserving receipts/claims/effects. Actual MCP reports idle0/0;
production UI confirms empty queue. No business operation was repeated. See
[queue/recovery acceptance](CONSOLE_EXECUTION_QUEUE_20261106.md).

## 2026-11-06 — Model-free authorized remote branch deletion

repository_delete_branch directly uses fixed Git commands and an exact remote
ref lease, then verifies absence while preserving the local checkout. Full1400
tests pass, including a real bare Git remote and same-ID no-repeat. Source187335e
is pushed; existing memory-key Tunnel reload completed without restarting Web.
Actual workflow/WinCat actions advertise it enabled. Caller catalog Refresh is
still required because this Chat's cached schema lacks the action/branch field.
No WinCat branches were deleted. See
[deletion deployment record](DELETE_BRANCH_CHECKPOINT_20261106.md).


## Local Qwen3-VL MCP computer model (2026-11-21)

The operator requested the SoWhat MCP Agent migration after controlled local visual tests. The bridge now supports an explicitly configured local Qwen3-VL Instruct model alongside legacy Gemma, with exact invocation and terminal receipt checks. The 1,423-test regression passed. Native package and live rollout evidence are tracked in [MCP_QWEN_VL_20261121.md](MCP_QWEN_VL_20261121.md); source or readiness alone does not prove desktop effects. Existing unrelated local edits and all other Agent permissions are preserved.

## 2026-11-29: orphan running fixed-runner recovery

See [reviewed recovery and live verification](ORPHAN_RUNNER_RECOVERY_20261129.md).
The explicit Clip operation's original receipt/log are preserved, its exact
lease is reviewed/released, and actual MCP inspect confirms idle/clean/same HEAD.
Running runner exit is now surfaced as review-required; command group identity
is persisted on spawn. No task replay or Clip code/data changes.49 focused checks
passed; full1437/1438 with an independently reproduced unchanged Stage2 feedback
fixture failure. Working-tree infrastructure source is loaded, not Git-delivered.

## 2026-11-29: native desktop task companion

See [native companion guide](../desktop/task-monitor/README.md). Installed own
`~/Applications/OpenClaw Tasks.app`; no replacement of official OpenClaw.app and
no login service or MCP/Tunnel/Gateway restart. Current lease-only status reads
exclude historical running receipts. Verified live Clip task, step count, elapsed,
last activity and Stop button with native UI; final idle/MCP-connected state seen.
Interruptions/stale status and long/quiet/deadline warnings reveal the nonactivating
panel. Confirmed scoped stop uses verified process identities, audited TERM/KILL,
immutable before-copies and existing reviewed lock release. No production task
was cancelled in development.59 focused checks and11 stop/monitor checks passed;
full1448/1449 retains the known unchanged Stage2 feedback fixture failure.
Built/installed from existing dirty checkout; no Git commit/push claimed.

## 2026-11-29: Git delivery requested

The operator explicitly requested committing and pushing all code/documentation.
Pending model policy/lane audit, local chat integrations, recovery/status, native
companion and scoped stop source/tests/docs/task history are included in this
delivery. Earlier working-tree-only statements above describe their original
runtime validation checkpoints. Private execution receipts, logs, credentials,
compiled app bundles and local verification reports remain outside Git. Existing
full1448/1449 (known unchanged Stage2 feedback failure),59 focused and11 stop/monitor
checks are retained as evidence; this publication does not restart any service or
repeat business tasks. The delivered revision is available from main Git history.

## 2026-11-30: three admitted fixed tasks and Agent CLI-timeout settlement

User selected1 running+2 FIFO waiters per project in the existing checkout.
See [queue and timeout contract](PROJECT_TASK_QUEUE_20261130.md). Existing active
leases count toward capacity; waiting workers never replay claimed work. Waiting
expires after1h without source execution; pinned commits/scripts are rechecked.
Native Agent admission remains separately4 global/1 running. CLI null-exit
timeouts now receive bounded exact native settlement checks and the UI preserves
the recorded cause. Original Clip popup language probe was reviewed/killed/idle,
its lane released with receipt preserved and no replay; actual MCP result confirms
inferenceLaneHeld=false.74 focused and26 supplemental checks passed; low-concurrency
full suite1463/1465, with unchanged Stage2 feedback recovery/e2e failures retained.
Native client compiled. Deployment/catalog evidence is retained in private local
reports; Git includes source/tests/docs/task events only. No Gateway/Ollama restart.

## 2026-12-01: uncertain project binding recovery

See [workspace connection recovery](WORKSPACE_CONNECT_RECOVERY_20261201.md).
Reviewed local recovery adopts only an existing independently configured Agent,
preserves the original receipt/config backup, adds the missing project grant and
releases its exact registration lock. Same-ID MCP reads expose a verified recovery
overlay; uncertain actions are never replayed. Native configuration phase journals
and bounded command/readback budgets improve subsequent diagnosis. Media-engine's
original binding was recovered and actual MCP inspection confirms clean/idle.
Scope is MCP only; no media runtime/plugin/Clip implementation is included.

## 2026-12-01: floating monitor Ollama status

The installed native task panel now displays configured-engine availability,
loaded model names and aggregate model-resident GiB using the existing read-only
Ollama ps probe. Unknown/expired data never appears as a confirmed zero. Loaded
models are not labelled as active inference.41 focused tests and native compilation
passed; the installed window was observed showing ready/no model,0.0GiB and MCP
connected. See the native monitor README for exact scope and polling behavior.

Validation for this delivery:41/41 focused checks passed and the native app built
and ran. Full suite at concurrency2:1475/1479 passed. Four failures were in
unchanged Stage2 feedback recovery, initialization, loop e2e and Guard mock-browser
flows. Serial isolated rerun of those files:14/15 passed; only the previously known
`chatgpt-loop-e2e` execution-count assertion remains failing. This is not a claim
that the full suite passed. No Stage2 source/tests were modified for this delivery.

## 2026-12-05: reviewed task recovery from MCP and the native panel

See [task recovery UI and schema compatibility](REPOSITORY_TASK_RECOVERY_UI_20261205.md).
Exact Apple-signed cwd-only DTServiceHub classification avoids false process
blockers after all runner/command groups ended; no helper is killed. The native
panel adds a confirmed, receipt-bound Check and release action for eligible fixed
scripts. Generic MCP inspection binds an effects-unverified/no-replay contract in
its short-lived digest so old clients can resolve without an unavailable boolean
field. Explicit false, old unacknowledged digests, altered reviews, changed source,
active processes and expiry remain blocked. Actual cloud MCP recovered Clip's
20261204 private export lease with preserved receipt/logs and final idle/clean
inspection. No Clip code, archives or signing assets were changed.

Delivery validation:60 focused and26 supplementary checks passed (overlapping
sets). Full1500 at concurrency2:1497 passed,3 unchanged Stage2 feedback/initialization/
loop-e2e tests failed. Native app compiled/installed; connected UI and recovery
button preview verified. Actual old-schema MCP inspect/resolve returned resolved
and final Clip inspection idle; original receipt/log hashes remained intact.
