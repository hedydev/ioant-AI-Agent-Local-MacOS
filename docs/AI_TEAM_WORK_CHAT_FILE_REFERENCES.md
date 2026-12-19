# Work Chat: file references and employee messages

Paste a supported Google Drive file or folder link, or a Google Docs, Sheets or
Slides link, into a direct or group work chat. The timeline shows a file card
alongside the message. Cards can always open the original Google item. Drive
file cards can also show Google's viewer on demand. The viewer starts only on
click and unloads on collapse. It uses the viewer's browser and existing Drive
permissions; if embedding or sign-in is blocked, use the original link. The
console does not download, proxy, upload, or share a file. Opening a card or
preview does not establish a verified read.

Recommended root: one private folder per project, with separate folders for
requirements, task handoffs by task ID, and QA evidence by task ID and build.
Include the exact build or revision in the message when passing evidence.
Keep source code and canonical code revisions in Git.

The employee dialogue transport uses a versioned JSON envelope with
`messageId`, `type`, `from`, `to`, and `body`. The transport supplies actor
identities from verified bindings. Natural-language text stays in its original
language. Drive references appear as optional `refs` with `status: unverified`;
they are not content, authorization, or receipt evidence. Continuation reports
retain the existing strict `messageId`, `kind`, `body` contract.

Next acceptance: with individually scoped access, demonstrate a developer
handoff of a screenshot and a report pinned to the same build, verify QA can
read both, and verify that a denied link is reported as unavailable. Until that
acceptance, neither a link card nor an assistant's unverified claim can satisfy
the QA evidence requirement.

For handoffs that pin required materials, the independent QA contract also
requires an authorized backend content-read observation per file. The reader
must identify the project, handoff, candidate build/commit and current QA
member/generation, and return the actual file revision. The contract
distinguishes `access_denied`, `unavailable`, `revision_mismatch`,
`read_unverified` and `verified_read`. It ignores model-authored read claims.
This contract does not configure a Drive reader or change sharing permissions.
