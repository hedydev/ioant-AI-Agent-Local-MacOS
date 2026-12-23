# AI-01 isolated routing experiment

Evidence only, not installed or exposed to clients. See [the benchmark report](../../docs/MCP_LOW_MEMORY_ROUTING_20261223.md). The SQLite queue is a proof of routing and receipt semantics, not a complete authentication or worker service. Its verified principal must come from an independently authenticated transport; request bodies never provide authorization. The Dot queue is a name for a candidate route, not a working Dot ingress. No production execution, live wake, or restart is connected.

Run the disposable queue tests with Python 3 from this directory:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest -v test_router.py
```

The fixture files and prompts are synthetic. The recorded result JSON files preserve the comparison including failed or context-mismatched trials. Only the report's matching observed context runs are comparable. The original temporary instrumented model runs used owner-local isolated profiles and are not installed by this experiment. Do not interpret configuration or model output as an execution receipt. A production integration requires separate authorization, worker isolation, recovery, and actual transport acceptance.
