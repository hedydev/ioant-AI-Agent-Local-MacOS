# CEO Assistant workbench

The global CEO Assistant view now begins with a private numbered task ledger and retains the existing employee request inbox below it. The workbench is distinct from project execution tasks: editing it does not dispatch work, change permissions, send messages, or complete employee jobs.

- Single source of truth: `ceo-assistant-tasks.sqlite` in the configured BR data directory, owner console only. The task ID is immutable and unique. Status, priority, project, title, evidence, revision and actual update time are persisted. Every edit appends its previous/next evidence to the revision journal; stale revisions fail without overwriting. Old Markdown rows import once; their original status and full evidence are retained. Markdown exports are backups, not independently edited task sources.
- The activity strip reports explicit CLI activity observations only. It distinguishes recent reports of working, waiting, idle and paused; unobserved or stale activity is unknown. A task marked in progress does not imply a live agent. No background wake or employee write is triggered by this UI.
- The existing authenticated owner operator transport protects list, add, edit and history. Employee/MCP paths cannot use these actions. No arbitrary path, SQL, chat body, URL or command is accepted by the workbench. Text is rendered as text, not HTML.
- Desktop table and compact mobile rows use the global modal system. Search, status filter, priority sorting, last update, edit history and download are available.

## Local management and export
`node scripts/ceo-workbench-ledger.mjs list ABSOLUTE_DB` reads the private ledger. Use `update ABSOLUTE_DB '{"id":"...","expectedRevision":1,"patch":{"status":"进行中"}}'` for version-checked updates, `activity ABSOLUTE_DB '{"state":"working","taskId":"...","note":"..." }'` for actual task observations, and `export ABSOLUTE_DB` for Markdown snapshots. The one-time `import ABSOLUTE_DB ABSOLUTE_OLD_MD` refuses a nonempty ledger. Keep private user task data out of the software repository.

## Acceptance (isolated)
- Hero Skills local revision 23ed313 consulted: AGENTS, AI_START_HERE, Code Modularity, Git Delivery.
- 7 targeted tests passed (including owner authorization, revision conflicts, migration and existing Console HTTP/operator).
- Full Node24 pass: 2109 passed, 2 skipped, seven initial failures. Supplemental serial runs cleared all seven: three browser/fixture dependency/timeouts and four office/screenshot-related checks, including a static asset naming compatibility fix. Post-fix desktop 1240, phone 390 and 320px browser tests passed; existing secretary inbox and screenshot review passed.
- The owner's existing 29 rows were migrated in a separate local/private database; two new task rows added, total 31. Original task file preserved. No production state changed during these tests.
