# Create an independent project in the AI Team console

Enable the project-setup dialog on a trusted, operator-only console by configuring
`OPENCLAW_TEAM_SETUP_ROOT` (an absolute root containing existing GitHub clones)
and `OPENCLAW_TEAM_SETUP_PROVIDER_ACCOUNT` (an authorized ChatDock profile ID).
The existing ChatDock URL and provider token must also be configured. The
browser never receives the provider token or local checkout paths.

The owner selects an existing local GitHub clone and an unregistered ChatGPT
Project, sets a display name and unique short identifier, then confirms creation.
The Mac verifies both sources again before writing. Existing GitHub and ChatGPT
resources are not created or modified. The ChatGPT Project can be associated
with only one Team project. Submitting the exact same configuration is idempotent.

A new project has its own empty team and task namespace. Its GitHub association
is inventory metadata, not an execution grant. No employee is added or bound,
and no message, job, Git operation against a remote, or release is triggered.
Lead binding and execution policy are separate operations.
