# Recover an uncertain MCP project binding

A `native_config_outcome_unknown` result does not establish that Agent creation
failed. Never create another Agent or repeat the operation under a different ID.
The native config may already contain the exact independent identity while the
project grant is unpublished. The global registration lock remains intentionally
held until reviewed recovery. Existing project tasks are unaffected.

## Local reviewed recovery

Run from this infrastructure checkout using the configured Node environment:

```sh
bash scripts/dev-env.sh exec node scripts/reconcile-workspace-connect.mjs inspect REPOSITORY_ID OPERATION_ID
bash scripts/dev-env.sh exec node scripts/reconcile-workspace-connect.mjs resolve REPOSITORY_ID OPERATION_ID REVIEW_DIGEST
```

Inspection requires the original finished inconclusive receipt, matching repository
digest, exact registration-lock owner, approved workspace discovery, exact expected
Agent and private role file. A unique private native-config backup created during
the original operation must prove that the only disk change was adding this Agent
(allowing the CLI version stamp). Gateway readback must verify the same Agent.
Recovery does not call config.patch, create a workspace, run inference, install
plugins, invoke project scripts or modify the target repository.

The review expires after ten minutes. Resolve rechecks receipt/config/grants/lock
and live evidence, writes a private prepared audit and original grant backup,
atomically publishes only the target grant, records resolution and releases only
the original operation's lock. Receipt bytes and native backup remain unchanged.
Repeated resolve can finish a pending lock release; it never removes another
operation's lock. Conflicting or unavailable evidence retains the lock for review.
A crash before publication requires a new inspect; no original action is replayed.

Private audit path:
`~/Library/Application Support/ioant-openclaw-ops/workspace-connect-recovery/`.
The same-ID MCP connection query overlays a verified resolved audit on the original
receipt and returns `connected`, `recovered=true`, `originalState=inconclusive`.
A running Tunnel must load the new source for that overlay. Dynamic project grants
are already discoverable without a restart. Never rewrite the original result as
if its uncertain configuration call had succeeded.

## Subsequent provisioning

Native configuration commands now have a bounded 120-second budget and Gateway
readback a 60-second budget, replacing the uniform 20 seconds. A timeout still
means unknown and never permits a retry. Separate private phase journals distinguish
workspace creation, config write, disk readback and live readback. These journals
contain phase/timestamp metadata only; no configuration contents or secrets.

## Actual media-engine recovery

On 2026-12-01 (Asia/Shanghai), operation `media_engine_connect_20261201`, repository
ID `5c733d70298185003e8859be`, was recovered by adopting the already configured
Agent `repo-ioant-media-engine-5c733d7029`. The unique original backup was created
at 2026-11-30T17:41:23.204Z, within the original operation. Disk comparison and
Gateway readback passed. The original receipt SHA-256 remains
`7662a1a9f02a0e031a0dcfac05b61b6de9928d1f19fde1ec2029a75c19323564`.
Only its missing repository grant was added and its registration lock released.
Actual MCP `project_inspect` returned the original main commit `448b7e45`, clean
checkout and `currentExecution.state=idle`. Clip/ADS configuration entries were
unchanged. Media-engine runtime installation, plugin management and Clip product
interfaces are outside this MCP-only change.

Real same-ID MCP query subsequently returned `connected`, `recovered=true`,
`originalState=inconclusive`, `cached=true`, with no inference or repeated creation.
A subsequent MCP inspection again reported idle and clean (by then the separately
maintained product main had advanced to `422616df`). No Tunnel/Gateway/Ollama
restart was needed for this verification.
