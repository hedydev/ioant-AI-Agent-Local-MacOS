# ChatDock + Black Relay: clean Mac deployment checklist

Status: documented from the current application/service contracts; a wholly clean physical Mac installation still needs an end-to-end acceptance run. Do not copy the existing owner's machine-specific paths, databases, tokens, account labels or browser profile directory to a new user by default.

## Primary Mac (all-in-one)

| Component | Required | Purpose / startup check |
|---|---|---|
| Supported macOS and Google Chrome | Yes | Chrome starts normally; user logs into ChatGPT in their own persistent Profile. Confirm Chat and Dot access on the actual account; subscription alone is not a connection receipt. |
| ChatDock macOS package | Yes | Includes the ICD Rust core and extension resources; app connects to local ICD, client API 38472. Match installed core, client and extension versions. |
| Chrome Bridge extension | Yes for the ordinary Chrome route | Load from the matching ChatDock unpacked extension; give each independent Profile its own stable identifier and pair with the corresponding Bridge (38471). Do not share another profile's pairing or identity. |
| Node.js 24 (recommended) | Yes for source-deployed services | Session Manager declares Node >=20; BR persistence uses node:sqlite, so use the known supported Node 24 runtime for the combined deployment. |
| Session Manager | Yes for the full independent provider registry | Install compatible service revision; admin/provider API 38473 by default. Register each actual node/Profile/Chat binding and check identity, connected state and last heartbeat. Use separate provider/admin credentials. |
| Black Relay backend | Yes | Start `scripts/team-console.mjs` with an explicit installation-specific configuration, owner identity, private state directory and scoped provider registration. Configure the desktop's 18542 loopback endpoint; the unconfigured backend default is 18521. |
| Black Relay Mac app | Yes for native use (browser UI optional alternative) | Desktop loads the already-running backend, not a second service. Check project access, provider status and office. |
| Persistent application and browser data; managed login startup | Yes | Preserve on restart; separate primary and remote node state; store pairing secrets through normal local credential handling, not in Git or project docs. |
| OpenClaw | Optional for MCP/local execution | Install only when the user needs its tool execution. BR/CD browser communication is independent of local model inference. |
| Tailscale or approved private network | Optional | Needed for remote provider and phone access; use authenticated private network instead of exposing admin endpoints publicly. |
| Git, Xcode, Rust toolchain | Optional development/build | Packaged native clients/core do not require build tools. Managed service source checkout may use Git; a packaged distribution should not need it. |
| Ollama, Hermes, local model weights | Optional | Not a requirement for normal ChatDock, BR or ChatGPT communication. |

## Remote provider-only Mac

Chrome + matching native Bridge/provider runtime + per-Profile pairing, persistent login and private connection to the primary node. No requirement to install the ChatDock Mac UI or second BR backend. Use a distinct node ID, even if the upstream ChatGPT subscription/account is shared. Install only the required runtime dependencies for its transport.

## First-run acceptance sequence

1. Confirm OS/CPU architecture and matching packages. Start ICD, Session Manager and BR in that order, each with explicitly scoped local configuration and a health check; configure login startup only after success.
2. User signs into ChatGPT in the intended Chrome Profile. Install/pair matching extension for the ordinary Chrome route; check exact profile/account/node, live heartbeats, and independent routing. Never import cookies or clone a live login as setup.
3. Verify the actual Chat and Dot entries and a synthetic disposable conversation. Confirm read/activate/send/reply, cached history after reopening, and no duplicate tabs. Do not claim attachments or mobile features until separately tested.
4. Register the authorized BR project/provider and the owner-selected assistant binding. The assistant's display label should follow the verified Dot display name, independent of stable binding ID; missing/unverified name falls back to “CEO 助理”. Do not automatically select a different account or copy the original user's nickname.
5. Restart the local services through their declared lifecycle and check that the same bindings, history and data persist, without replaying a prior message. Confirm direct desktop access; optional iPhone/i7 access separately.
6. Record installed versions, exact configuration location (without secrets), health checks, recovery procedure, and real acceptance evidence. Do not ship user-specific machine identifiers or settings in a general installer.

## Current product gap

The Mac client installers are not yet a single first-time bootstrap package for all three services. The existing BR office includes user-specific assistant text; dynamic binding/name integration is tracked separately as BR-21. A repeatable primary-machine installer and clean-machine smoke acceptance remain SYS-02 follow-up work.
