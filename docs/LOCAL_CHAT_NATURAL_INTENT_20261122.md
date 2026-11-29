# Local-chat natural requests: corrected acceptance and music tool

The operator reported that actual local-chat conversations still lacked the
announced capabilities. Read-only inspection of the selected Agent's transcript
confirmed refusal to play music, fabricated song attribution, and a response
consisting of lyrics rather than playback. Its actual main-session prompt report
already included the updated untruncated role and file/web tools. This was not
evidence that the configuration had failed to load.

The previous test explicitly named the file tools, Apple API and attachment
format. It proved infrastructure, not ordinary task understanding. Fresh tests
using only `放一首有歌词的中文歌` reproduced the failure: GPT-OSS searched/fetched
but returned lyrics with no audio. A targeted role clarification did not fix it.
Trace inspection also showed manually generated percent-encoding turning Chinese
song/artist names into unrelated characters, yielding zero catalogue results.

Existing model alternatives were tested sequentially. The Qwen 27B alias timed
out at 181,301 ms without successful tools; Qwen3-VL 4B timed out at 120,782 ms
after web activity. No general model ranking is inferred. GPT-OSS stays default;
the unsuccessful temporary 4B local-chat option was removed. Other Agents keep
their models and policies.

## Implemented correction

`integrations/local-chat-music` is a no-dependency optional OpenClaw tool plugin.
`music_search` accepts plain song/artist text; code owns encoding, fixed Apple
endpoint, timeout, streaming byte bound, result shaping and HTTPS host checks.
The HK catalogue returned original Chinese vocals where the US query returned
only an instrumental cover. Native public-source checks verified both Jay Chou
and G.E.M. metadata with actual previews. Results always identify previews as
previews and retain official song-page links; there is no subscription playback.

The tool factory returns null for every Agent other than local-chat and is
registered optional. Native backed-up config patch adds only its local-chat
allowlist entry. Role instructions use plain queries rather than model-generated
URLs. Install and supported hot reload reported Gateway generation 5 with
restartRequired=false. Final hot reload is generation 6. Runtime plugin inspection confirms loaded/music_search.
No Gateway restart, Chrome polling, new daemon or shell privilege was needed.

Four meaningful regression tests pass: Chinese query encoding/source URL
validation; explicit empty/403/oversized failures; optional per-Agent exposure;
and separation of playback intent words from catalogue metadata.
`git diff --check` passes. Source and ledger changes remain local/uncommitted.

Actual natural-language test now returned a structured official audio mediaUrl
after successful `music_search` and dispatch_action, in 51,007 ms. This validates
one ordinary request at the server, not universal task competence or observed
iPhone playback. The first named-song follow-up appended a separate playback
intent token to the catalogue query and received irrelevant results. Code now
removes those standalone intent tokens. Final ordinary `放一首《光年之外》`
returned the real official audio attachment in 28,314 ms. The model's stated
preview duration is not independently verified; no exact duration is claimed.

## Still missing

Reliable derivatives quotes, image generation, full music-account control, and
local-chat access to registered project execution are separate integrations.
This fix does not claim those are implemented, nor that saved-note file access
constitutes semantic memory search.

Evidence: `/Users/ted/Documents/ChatGPT/AI-OpenClaw工作流/reports/local-chat-natural-intent-2026-11-22/verification.json`.
