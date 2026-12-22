# Black Relay formal release receipts

| Release | Tested source | Formal verification |
| --- | --- | --- |
| Durable employee enrollment | `d40a5179d8569b450fc4f3ae4b08f25676c5dcb8` | Published 2026-12-22. Local and Tailnet console listeners stayed paired, authenticated project board passed, original scoped enrollment and lane identities unchanged. |
| Compact employee details | `a9c71ce461023e1b9c0e9901153f30b0c965dce2` | Published 2026-12-22 after durable release verification. Local and existing Tailnet HTTPS both returned 200; original enrollment retained. The separate desktop and mobile Chrome fixtures verified the modal interactions. |

The release procedure used consistent SQLite backups with integrity checks and preserved the original production state, binding, request identity and Tailnet route. Neither cutover submitted or replayed a message. The original employee's approval receipt remained pending formal attestation at these cutovers; a route being healthy is not proof of completed onboarding. Existing Mac and iOS ILS clients consume the current service; this is a server and web UI update, not a new native package.

The read-only Chat Registry candidate is separate and not included in these two cutovers.

### Original enrollment verified

Formal source `939a583315b279a2fb4c4e426a59ff591ea9256e` was then deployed with both listeners and immutable original receipt preserved. The same original authenticated ACK settled successfully in 12.93 seconds, with verified Instant, a ready employee, and no resent message or replacement Chat. Previously, readback took roughly 45–47 seconds and rejected the otherwise exact first-line marker because an optional persona line was not in the required format. The fix discarded that optional line without storing or interpreting it. Project discovery was reused only within the authenticated operation; exact Chat membership and scoped identifiers continued to be verified. The separate provider restart and recovery did not rerun the original message.

### Read-only Chat Registry

Formal cumulative source `6ed995c87c9a0e292aace860844cbf706a9dcc71` was published after original onboarding became ready. Local and existing Tailnet HTTPS entry points both returned 200. The authenticated project board and registry confirmed that the same employee remained ready and idle, the original ACK remained settled, M1 remained the sole configured writer, and no new message or task was sent. The designated Provider writer does not change when a fresh node observation is unavailable. At the first post-cutover check, the M1 process was reachable but its exact profile returned an authorization error; the registry correctly did not report either node as having freshly verified Chat scope. Full cumulative Node 24 gate: 489 passed, 2 skipped; desktop and mobile browser acceptance passed.

### Top service health and separate live Chat availability

Formal source `3a7ec0f7921571734a0c0966bc29af7eb152b136` was published while retaining the original settled receipt and existing listeners. Local and existing Tailnet HTTPS both returned 200. The actual status endpoint verified both M1 Pro and mac i7; the original employee remained ready and idle and its exact live Work Chat was verified. The cutover and final read-only checks sent no Chat message or task.

Desktop/mobile browser evidence covers compact top chips, an in-app notice once per real failure/recovery transition, independent historical/live modal states, disabled sending and retained drafts while unverified, and normal rich and Drive attachments when live health is verified. Full gate on production Node 24: 491 passed, 2 skipped.

### Default Provider status discrepancy

On 2026-12-22, The reported red Provider detail with an all-green header was reproduced: two pinned Providers each returned successful authenticated readiness, while a separate default client targeting the same M1 endpoint used an obsolete credential and got HTTP 401. The default is an actual operational route, so it is monitored separately rather than hidden or mislabeled as an i7 outage.

Formal source b3623ef71cc582ae58f8eb1b3633a6f2995d09fd aligned the default connection to its existing exact M1 catalog reference, without adding, printing or copying a credential into deployment configuration. Header and Provider detail use the shared status classification and an explicit detailed check updates the header at once. Post-cutover both views reported the default authorized and ready, both pinned nodes verified, local and existing Tailnet HTTPS HTTP 200, and the original employee still ready/idle with the same settled receipt. Neither Provider was restarted; no messages were sent. Production Node gate: 492 passed, 2 skipped; real browser desktop/mobile reproduced default authorization failure alongside healthy nodes and verified the immediate synchronized indicator.
