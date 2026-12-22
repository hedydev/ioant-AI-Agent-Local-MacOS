# Black Relay formal release receipts

| Release | Tested source | Formal verification |
| --- | --- | --- |
| Durable employee enrollment | `d40a5179d8569b450fc4f3ae4b08f25676c5dcb8` | Published 2026-12-22. Local and Tailnet console listeners stayed paired, authenticated project board passed, original scoped enrollment and lane identities unchanged. |
| Compact employee details | `a9c71ce461023e1b9c0e9901153f30b0c965dce2` | Published 2026-12-22 after durable release verification. Local and existing Tailnet HTTPS both returned 200; original enrollment retained. The separate desktop and mobile Chrome fixtures verified the modal interactions. |

The release procedure used consistent SQLite backups with integrity checks and preserved the original production state, binding, request identity and Tailnet route. Neither cutover submitted or replayed a message. The original employee's approval receipt remained pending formal attestation at these cutovers; a route being healthy is not proof of completed onboarding. Existing Mac and iOS ILS clients consume the current service; this is a server and web UI update, not a new native package.

The read-only Chat Registry candidate is separate and not included in these two cutovers.

### Original enrollment verified

Formal source `939a583315b279a2fb4c4e426a59ff591ea9256e` was then deployed with both listeners and immutable original receipt preserved. The same original authenticated ACK settled successfully in 12.93 seconds, with verified Instant, a ready employee, and no resent message or replacement Chat. Previously, readback took roughly 45–47 seconds and rejected the otherwise exact first-line marker because an optional persona line was not in the required format. The fix discarded that optional line without storing or interpreting it. Project discovery was reused only within the authenticated operation; exact Chat membership and scoped identifiers continued to be verified. The separate provider restart and recovery did not rerun the original message.
