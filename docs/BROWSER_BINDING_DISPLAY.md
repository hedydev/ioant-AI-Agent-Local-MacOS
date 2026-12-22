# ChatDock browser binding display (BR source)

The browser overlay is a read-only view of the existing registered employee
Chat and writer node. It does not create a registry, change binding/lease,
inspect message content, or send a turn. Project authorization and exact
member, generation, Project and conversation verification are rechecked
from existing stores. A replaced or retired Chat is omitted, and node
readiness is reported separately from the employee task/response lane.

For owner-local activation set both service environment variables:
- OPENCLAW_TEAM_BINDING_DISPLAY_FILE: absolute path to the paired ICD data
  directory's team-binding-display.json.
- OPENCLAW_TEAM_BINDING_DISPLAY_PROFILES: comma-separated UUIDs of existing
  explicitly approved locally paired Chrome Bridge profiles.

The publisher atomically writes a mode-0600 minimal snapshot every ten
seconds, and ICD rejects old or ambiguous snapshots after 30 seconds. No
account ID, token, conversation contents or task payload are exported.
Project/employee names, role and assigned node are registration evidence,
not proof of the account currently signed into the browser. The viewer
uses the existing loopback bridge pairing, not a new owner credential.
For additional computers use a deliberately configured local SSH tunnel
and scoped snapshot delivery; no unauthenticated LAN endpoint is added.

Verification: BR Team tests 498 passed, 2 existing optional skipped.
Real SQLite replacement/onboarding fixture confirms old Chat disappears
and the exact newly bound i7 Chat and generation appear. The projection
and publisher tests verify no leaked metadata, wrong-generation denial,
mode-0600 atomic replacement and shutdown cleanup. Hero Skills checked
from local 23ed313: AI_START_HERE, Instant development and modularity.

This is a candidate branch; production exporter activation and actual
paired profile validation are separate release steps.

Owner-local persistence: the BR data root may contain an explicit
mode-0600 browser-binding-display.json with schemaVersion:1, file (absolute
snapshot location), and profiles (approved Chrome Bridge UUIDs). When no
explicit environment override is provided the launcher loads this file.
Missing config is disabled; malformed or public config does not interrupt
the BR service. No secret is stored in this configuration.

M1 release: the formal BR server was upgraded from 1be2649 to 7673a38 after
three projects confirmed idle/unbound, no active response lanes or recovery
required. Its fresh private publisher reported four unchanged registrations,
all assigned node connections verified; the existing primary remained
ready. The new matching app preview and existing paired Chrome Bridge
were installed locally. Four actual registry lookups passed on the updated
local ICD; wrong profile and Chat rejected in independent preview readback.
No employee messages or binding changes were performed.
