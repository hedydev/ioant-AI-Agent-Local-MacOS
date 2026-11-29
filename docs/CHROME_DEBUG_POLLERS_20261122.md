# Chrome debugging loop: retired legacy webpage watchers

The operator reported repeated OpenClaw Chrome debugging banners on 2026-11-22.
Gateway logs showed recurring `browserType.connectOverCDP` timeouts, separated
by approximately 41 seconds. Live process parentage identified the caller as
the old Alice webpage coordinator, launched on October 28 and still running
its earlier in-memory loop. Although the on-disk loop now has a circuit breaker,
this process had never loaded it. Its own log continued printing raw failures
each interval. A second legacy workflow webpage watcher had loaded the newer
breaker and was retrying every 15 minutes.

These are early webpage-polling transports. They are separate from the current
direct MCP fixed executor and native computer Agent. Stopping recurrent browser
acquisition means retiring those obsolete automatic callers, rather than hiding
the Chrome banner or resetting extension permissions.

Supported local repair completed:

```
launchctl disable gui/501/com.ioant.openclaw.alice-coordinator
launchctl disable gui/501/com.ioant.openclaw.safe-watcher
launchctl bootout gui/501/com.ioant.openclaw.alice-coordinator
launchctl bootout gui/501/com.ioant.openclaw.safe-watcher
```

Both services were unloaded and their disabled overrides read back. No remaining
`stage2/chatgpt-loop.mjs` process was found. Plists, scripts, logs, operation
claims and user tabs remain preserved. Gateway, Tunnel, Ollama, Chrome and the
extension were not restarted or reconfigured. Actual MCP SoWhat agent_status
remained ready with full tools and computer control enabled. This is local
service configuration repair; no runtime source patch is needed.

Rollback, only if the operator explicitly wants the old webpage channel again:
enable the corresponding exact label with `launchctl enable`, then bootstrap
its existing plist. Loading the old channel will resume automatic browser reads;
prefer the current direct MCP channel for development and tests.

Observation evidence is stored in the operator workspace under
`reports/chrome-debug-loop-2026-11-22`. The observation checks recurring request
and process evidence; it does not claim that a particular banner frame was
visually inspected or that manual browser actions never show Chrome's normal
debugging notice.
