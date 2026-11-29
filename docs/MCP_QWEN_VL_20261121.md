# Qwen3-VL for the MCP computer executor — 2026-11-21

The operator requested updating the MCP Agent after local GUI-model comparison.
The selected target is the existing SoWhat project Agent; other project Agents
retain their configured models and permissions.

## Runtime contract

- Reuse the existing owner-operated Ollama endpoint at `127.0.0.1:11435`.
- Explicit model: `ollama/qwen3-vl:4b-instruct`. The plain `4b` registry tag
  currently selects Thinking, so it is deliberately not the migration target.
- `computer-model.mjs` accepts only the existing Gemma model and this explicit
  Qwen model, with no fallback model and no external provider endpoint.
- Admission validates local project permissions. At invocation, read the current
  private configuration and pin `--model`; the MCP caller cannot select a model.
- Native completion metadata and, when present, the effective terminal model must
  match that exact model. Rerouting or a different model cannot become a successful
  receipt. Existing historical receipts are retained, never replayed.
- Residency diagnostics compare against the configured model rather than a
  hardcoded Gemma name. Inference-lane capacity and operation session isolation
  remain unchanged.

`scripts/configure-qwen-computer-agent.mjs --project <registered-key> --apply`
is an explicit one-project migration. It checks the installed model's vision and
tool capabilities, validates a native config patch, saves owner-private config and
role backups, updates the model catalog and selected Agent, compares the entire
configuration, and reads back native Gateway config layers. It adds guidance to
use fresh provider reference frames and the screenshot's pixel coordinate space.
The Agent's actual tool permissions are preserved.

## Why the native Ollama package is used

The earlier successful benchmark used MLX-VLM and the MLX community checkpoint.
The installed Ollama rejected that checkpoint's `Qwen3VLForConditionalGeneration`
MLX architecture. Its upstream index also referred to original unconverted shards;
a separate import staging copy corrected that index without changing the verified
benchmark weights, then exposed the actual unsupported-architecture error.

Use Ollama's supported GGUF Instruct package instead. Its inference speed,
grounding accuracy and tool-call parsing must be revalidated; the earlier MLX
measurements are not a performance claim about this different runtime.

## Validation and rollout

The final bridge regression passed **1,423 tests** at concurrency 4. Checks cover
local endpoint/fallback restrictions, explicit model selection, receipt mismatch
and reroute rejection, queue settlement, historical Gemma compatibility and Qwen
residency metadata.

The existing Tunnel was reloaded using the local console's retained in-memory
Runtime Key, without reading or exporting that key. The known console restart
race returned `tunnel_starting` after the old process exited normally. A fresh
read confirmed stopped state and old PID absence; a supported start then restored
the Tunnel. The existing Gemma-configured SoWhat MCP readiness call succeeded
after reload. Gateway and Ollama were not restarted.

The checked-out source includes unrelated pre-existing local edits. These were
preserved; validation covers the current local tree, not a clean published commit.
Final native package, Agent configuration and actual MCP operation evidence are
recorded in the rollout acceptance section below.

## Rollout acceptance

The SoWhat Agent now uses `ollama/qwen3-vl:4b-instruct`; four live config layers
agree. Other Agents and tool permissions match the private pre-migration backup.
Native Instruct vision tests hit all six controlled targets. These warm/cache
measurements are not fresh-inference speed claims.

Actual MCP operation `sowhat_qwen_mcp_accept_20261121_01` verified the exact
Ollama model and successful native `read`/`computer` tools, including cursor
inspection, in 80,525 ms. Its scalar coordinate output was rejected. Follow-up
`sowhat_qwen_vision_format_20261121_01` returned `{x:627,y:596}` in normalized
coordinates in 23,909 ms: pixel point (627,417.2) is within the controlled Open
button bounds (504,386)-(652,434). No click or business UI effect is claimed.
Both runs settled with the inference lane released.

Separately, the old SoWhat repository diagnostic timed out after 110 seconds and
retained its fixed-project lease. Reviewed manifest, Bash/Swift source and log
show only screenshot/OCR/window inspection. The screenshot remains preserved;
no open file, scoped process or compiler remained. The supported local
reconciliation tool released only that operation's lease. Actual MCP readback
reports `resolved`, `lockReleased=true`, `originalReceiptPreserved=true`, and
`effectsVerified=false`. The original inconclusive result remains do-not-repeat.
No Git sync, Room cleanup or Cargo.lock deletion was performed.

Evidence: `/Users/ted/Documents/ChatGPT/AI-OpenClaw工作流/reports/mcp-qwen-rollout-2026-11-22/verification.json`.
