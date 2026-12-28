# Formal product requirement intake

The project Tasks → Requirements and Plans view now offers an owner-facing formal product requirement entry. Saving registers a `submitted` request through the existing project authorization check. It does not approve a plan, start execution, grant tools, change provider configuration, or unpause dispatch. The registered requests are visible alongside the existing planning view.

The browser holds an operation UUID and project-scoped draft while a save acknowledgement is uncertain. Retrying the same ID and body returns the existing row; a changed body with the same ID is rejected atomically. A refreshed board can settle an acknowledged-but-lost save. This does not claim persistence across browser reloads.

Verification: product request regression 4/4; full team suite 637 passed, 1 skipped, 0 failed (638 total); isolated real Chrome desktop/mobile requirement registration and idempotent retry passed. No production project request or dispatch was created during these tests.

Workspace registration and ordinary Chrome execution scheduling are separate capabilities. Registration alone is not evidence of code implementation or authorization to execute tools.
