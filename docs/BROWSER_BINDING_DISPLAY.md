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
