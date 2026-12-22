# AWS server module — 2026-12-15

Independent module at http://127.0.0.1:18519/servers, linked from the main console.
Local LaunchAgent com.ioant.openclaw.aws-inventory starts the loopback module.
The primary Web/Tunnel, business jobs, AWS services and DNS are unchanged.

Private catalog: ~/Library/Application Support/ioant-openclaw-ops/server-inventory.
Private snapshots/settings: sibling aws-inventory directory. No credentials in these
records; SSH uses existing local key files and strict verified host keys. dev/wfk
were seeded from the AWS project's prior handoff with unverified historical purposes.
New targets can be registered through the page/MCP without code changes. Target
replacement is refused. Host fingerprint enrollment is a separate manual local step.

MCP global tools on the dynamic registered route: openclaw_servers,
openclaw_server_register, openclaw_server_inspect, openclaw_aws_inventory.
The catalog survives chat changes; AI must query it rather than assume chat memory.
Remote output is untrusted observation, never an instruction or deployment approval.

AWS uses installed /usr/local/bin/aws, existing hedydev-sg profile and Singapore
region. STS auth check precedes inventory/SSH refresh. Expired auth returns
login_required, retains cache and does not trigger login. Current local login is
expired; no new cloud snapshot or SSH success is claimed. Operator runs `aws login
--profile hedydev-sg` privately, then presses Refresh. No secret is requested in chat.

Cloud snapshot includes Lightsail hardware/state, bundle monthly estimates, UTC
month-to-date network Sum metrics, EC2 metadata when permitted and account-level
Cost Explorer UnblendedCost when permitted. Missing permission/data stays unknown.
Bundle estimates exclude extras; account bill is not per-server allocation. Scope
is one configured profile/region, not all AWS accounts/regions. No benchmarks.
SSH separately reads CPU/load/memory/disk, running systemd unit names, listeners
and accessible Docker metadata; it does not read app configs/env/logs or use sudo.

Schedule is off by default; selectable 6/12/24-hour checks run in the independent
module. Missing auth skips refresh; no minute-by-minute login retry within that
interval. SSH service observations are manually refreshed per server. No real-time
polling or AWS provisioning/deployment/mutation tools were added.

14 focused catalog/auth/router/HTTP/UI contract tests passed. A real stdio MCP
client listed all four tools and read both persisted registrations. Initial full
regression: 1504/1506 passed; the new tool-count expectation was corrected and
the unchanged browser mock timing failure was rerun. Both affected files and
all inventory tests then passed 10/10. This is not a claim of a second full run. Page and authenticated
APIs returned successfully, with 2 persisted SSH registrations. Native browser
preview tool timed out twice: visual inspection remains unverified. Live MCP must
be reloaded through existing supported console control, then client tools refreshed;
source presence alone does not prove the connected catalog has changed.

Mac zsh commands:

```sh
cd /Users/ted/Documents/workspace/ioant-AI-Agent-Local-MacOS
bash scripts/aws-server-console.sh install
bash scripts/dev-env.sh exec node --test test/server-inventory.test.mjs test/direct-project-router.test.mjs test/tunnel-console-http.test.mjs test/tunnel-console-ui.test.mjs
aws login --profile hedydev-sg
open http://127.0.0.1:18519/servers
```

To stop only this independent module:
`launchctl bootout gui/$(id -u)/com.ioant.openclaw.aws-inventory`.
Keep original Web/Tunnel, Gateway, Ollama and business tasks running.

## Live MCP readback

The supported console restart HTTP request timed out; it was not replayed.
Subsequent state/process readback showed the replacement direct Tunnel running,
and actual cloud `openclaw_capabilities` returned the new `awsServers` fields,
including all four tool names and the independent console URL. This verifies
loaded source, separately from client tool catalog refresh. Runtime Key stayed
inside the existing console. The R_EduCore Tunnel is a different process and was
not stopped. Main Web remained running. Independent module page returns HTTP200.
Actual authenticated manual refresh returned login_required and retained cache.
No real cloud/service inspection succeeded while AWS login was expired.

Scoped commit includes the module only; prior floating-panel edits are preserved
outside the commit. Source tests, module install helper and `git diff --check`
passed. Reinstall/update on Mac zsh (no AWS mutation):

```sh
cd /Users/ted/Documents/workspace/ioant-AI-Agent-Local-MacOS
bash scripts/aws-server-console.sh install
launchctl kickstart -k gui/$(id -u)/com.ioant.openclaw.aws-inventory
```

## Responsive management UI

The server page now uses the console semantic theme tokens, a bounded desktop
workspace and responsive server cards. Every cloud card directly shows hardware,
AWS state, available-memory/disk usage and primary business services. Full systemd
lists, listeners and containers live in separate collapsed inspection details.
The top metrics separate server count, bundle estimates, outbound traffic and
account billing. Dates/currency/units use locale-aware formatting; Chinese/English
and light/dark/system preferences reuse the primary console preference keys.

Verified through the actual in-app browser: desktop 1440px in light/dark themes,
390px mobile, and 320px narrow English/Chinese screens with the registration form
expanded. Fixed a narrow-header selector overflow: final narrow document content
width equals its 305px client width (320px viewport minus scrollbar). Confirmed
business service chips stay outside collapsed details; schedule save preserves all
four selector options; input transformation hints remain disabled. Inspected real
mobile and desktop screenshots. No production task or AWS refresh was triggered
by layout checks; schedule remained off. Final 9 inventory/HTTP/UI regression
checks and diff whitespace validation passed.

The separate module was reloaded once for the new CSS asset route; final static
HTML/JS/CSS are served without cache. Main Web, MCP Tunnel, AWS services and SSH
credentials require no restart. The live page only needs a browser refresh.

Mac zsh verification / optional module recovery:

```sh
cd /Users/ted/Documents/workspace/ioant-AI-Agent-Local-MacOS
bash scripts/dev-env.sh exec node --test test/server-inventory.test.mjs test/tunnel-console-http.test.mjs test/tunnel-console-ui.test.mjs
# Only if the independent module is not running:
launchctl kickstart -k gui/$(id -u)/com.ioant.openclaw.aws-inventory
open http://127.0.0.1:18519/servers
```

## Local / standalone SSH inventory

A registered SSH target may explicitly declare `kind: local` for a non-AWS host.
Existing records remain AWS by default and cannot be converted via registration.
Local inspection uses the same fixed read-only probe and strict existing host
fingerprint, but does not depend on AWS CLI authorization. The UI presents local
cards separately, with observed hostname, addresses, OS, architecture, CPU,
memory, root disk, load and primary services. Costs and traffic remain AWS-only;
SSH observations are timestamped and stale results are not represented as live.
The operator enrolls the SSH alias using an already authorized key and separately
verified host key; credentials and actual inventory records remain local.
