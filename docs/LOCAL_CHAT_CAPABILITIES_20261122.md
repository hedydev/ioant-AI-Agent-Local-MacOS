# Local chat files, saved notes and music previews

Follow-up: real user requests exposed failures despite the explicit-step test
below. See [natural-language acceptance and first-class music tool](LOCAL_CHAT_NATURAL_INTENT_20261122.md).
Do not treat the original plumbing check as universal capability acceptance.

The operator requested enhancing the existing OpenClaw local chat and asked
whether the phone app can play music. Native installed documentation confirms
iOS/macOS inline managed audio playback and HTTPS `MEDIA:` references. This is
attachment playback, not authorization to control a subscription music app.

The owner-private local-chat configuration was backed up, native dry-run checked,
patched and compared against the entire prior configuration. Only local-chat
description and its tool allowlist changed. All four Gateway config layers read
back `web_fetch`, `web_search`, `read`, `write`, `edit`. Files remain workspace-only;
exec stays denied, elevated execution and cross-Agent calls stay disabled.
Role text is 1,849 characters, below its 2,000-character bootstrap limit.

The role now describes saving reports and explicitly requested compact user
preferences with actual file tools. Semantic memory search remains disabled;
this is workspace note persistence and direct reading, not vector retrieval.
It also requires tool-backed answers and reasonable task decomposition before
asking unnecessary questions. A role update is not evidence of general improved
reasoning or financial quote accuracy.

Music lookup uses the public Apple song-search endpoint through existing web_fetch,
selects actual `previewUrl` and `trackViewUrl`, and emits a standalone `MEDIA:`
reference. Previews are clearly distinguished from full tracks. No music-account
credentials, paid inference, new daemon or arbitrary shell access were added.

Native test `agent:local-chat:capabilities-music-check-20261122` finished in
50,671 ms. GPT-OSS 20B terminal receipt confirms successful write/read/web_fetch,
test report readback and an HTTP 200 Apple search result. The final reply includes
structured `mediaUrl` and `mediaUrls` for the actual official M4A preview.
This verifies server tool execution and audio reply production; the phone app's
Play action is pending on-device acceptance. No autoplay or full subscription
playback is claimed.

Evidence: `/Users/ted/Documents/ChatGPT/AI-OpenClaw工作流/reports/local-chat-enhancement-2026-11-22/verification.json`.
Private rollback backup: `~/.openclaw/backups/local-chat-capabilities-20261122T131605Z`.
Do not blindly restore the entire old configuration over later unrelated changes;
compare and restore only this Agent's reviewed tool/role changes if requested.
