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

## Local Git and workspace membership

A development project can point to a verified local Git directory without
a GitHub remote or a ChatGPT Project. When there is no ChatGPT connection,
locally discovered checkout choices still load. The user may associate
the project with one configured Team workspace; membership only affects
navigation. It does not copy employee bindings or execution permissions.

The project card and overview report the approved Mac checkout path and
current branch/HEAD and recognized GitHub repository, or indicate that
the repository is local-only. No arbitrary path from the page is used:
discovery is scoped to existing non-symlink Git directories directly under
the configured root. Git metadata is read locally with fixed read-only
commands, not fetched from a remote. In the existing-directory flow no repository changes. The default new-local-Git flow initializes an empty `main` in a new directory named for the project key (editable before confirmation). It does not initialize or claim a directory that already exists, and does not configure or push a remote.
