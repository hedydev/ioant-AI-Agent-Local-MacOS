# Execution archival and project handoff limits — 2026-12-06

AI-Agent: ChatGPT  
AI-Session: 150cc43a

## Two independent capacities

The console's 1,000 limit counts hot repository execution receipts. Archiving
settled receipts releases these slots while retaining IDs, results and reports;
the lifetime task count is not capped at 1,000. This change does not change that
capacity, the newest-100 archive retention policy, or task concurrency.

The durable project handoff journal had a different, hardcoded 100-revision cap:
`expected_revision` accepted only 0–99 and resume accepted only 0–100. Clip's
latest handoff is revision 100, so the next save was impossible. The journal now
supports 1,000 immutable revisions: expected revision 0–999 creates revisions
1–1000; resume accepts minimum revision 0–1000. Schema, input validation, file
count and record validation share one constant. Numeric filename ordering and
canonical filename verification correctly read `handoff-1000.json` after
`handoff-999.json`. Existing three-digit records are preserved without migration.
Resume/save results advertise `revisionLimit` and `remainingRevisions`.

## Why Clip could not archive

Read-only MCP inspection found the current execution idle, and the two latest
private signing jobs were both passed. But the original preserved receipt for
`clip_region_validate_20261129` still says running. Local capacity showed 895 hot
receipts, 891 settled, one unfinished, three inconclusive, no active lease and
archive-aware readers ready. The old archive guard incorrectly treated this
historical receipt as a reason to block archiving unrelated completed tasks.

Archiving still atomically acquires the existing project execution lease; a real
active lease blocks it. Only passed/failed/blocked receipts are eligible. Unlocked
accepted/running/inconclusive records remain byte-for-byte unchanged and no longer
block settled records. Queue workers cannot acquire the lease until maintenance
finishes. No task is replayed, no execution lock is forcibly removed, no old
receipt is rewritten as successful, and no signing assets or Clip files change.
The capacity label now says “未结束回执” rather than suggesting every historical
running receipt represents a live process. This does not erase its original state.

## Validation and rollout

Focused tests exercise the full 1–1000 journal, revision 100 continuation,
four-digit readback, bounds, concurrent-writer rejection, and retained originals
during archive. Existing tests continue to cover active lease rejection, archive
hashes/readback/idempotency and same-ID replay protection.

Deployment must load new MCP readers before claiming the new handoff limit is
live; an old client catalog may separately need Refresh tools. The running console
backend also needs the new archival guard loaded. A Web daemon restart discards
its in-memory Runtime Key and stops its managed Tunnel. Never extract the key
from process memory, environments, logs or storage. The maintained local
`scripts/project-history.mjs archive <registered-project-key>` loads the new
archive implementation directly and enforces reader/lease/hash protections.

Actual archive counts, hash verification and runtime acceptance are recorded below
after execution. Source presence alone is not deployment evidence.

## Actual Clip archive acceptance

The maintained local command archived 791 settled receipts, retaining the newest
100. Hot receipts fell from 895 to 104 (100 settled, one unfinished, three
inconclusive); archived count is 791 and remaining hot slots are 896/1000.
Tracked receipt/report bytes remain 7,396,242. All 1,790 original receipt/report
file hashes match through hot/archive lookup after publication. Original output
directories and the revision-100 handoff were not changed. Actual MCP inspection
still reports idle, zero admitted jobs, clean Clip main at
`389b8c4870e5241220d103f23727eba6500df05c`.

The private before-hash manifest and after-verification result are under
`~/Library/Logs/OpenClaw/diagnostics/clip-archive-20261206-150cc43a/` (0700/0600).
They are not committed. The focused archive/handoff/router/HTTP/UI run passed
24/24; the final handoff-only run after adding capacity result fields passed 8/8.

## Runtime acceptance and remaining Web reload

Full regression at test concurrency 2 passed **1501/1501**, with no failures or
skips. Source and this rollout record are committed on the existing main branch.

Before the MCP reload, the actual scheduler had zero native reservations, no
active native run, no repository leases and zero admitted jobs. The existing
console's supported restart API reused its own in-memory Runtime Key without
exporting it; replacement Tunnel PID6291 started. Actual cloud MCP resume then
returned Clip revision 100, `revisionLimit=1000`, `remainingRevisions=900`, with
all three referenced task receipts passed. This proves the running MCP loaded the
new handoff code without overwriting Clip's handoff as a test.

The Web daemon (PID20057) remains running with its original in-memory backend;
its archive guard is not yet updated in memory. The successful actual archive
above used the supported fresh-process local maintenance command. Static assets
load from source on refresh, but this does not hot-reload backend modules. A Web
restart requires the operator to privately re-enter Runtime Key and start the
Tunnel again. The operator was asked whether they can do that now; until they
reply, keep Web/Tunnel connected. Do not claim the Web archive guard is deployed
or extract its key to automate this last step. Future archive requests through
the old Web backend can still be blocked by the preserved unfinished receipt.
