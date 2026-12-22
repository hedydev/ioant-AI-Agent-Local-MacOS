# Durable employee enrollment

In the employee card, "创建并入职" is one explicit operation. The console stores the user's continuation intent atomically with the existing creation request. The same selected node, account, Project and employee generation remain pinned. The worker may read back the original Provider request after an HTTP disconnect or console restart and enroll once after a verified Instant completion and verified Project membership. It never retries a submitted or unknown creation; a still-reserved request is before the first Provider call and can resume its original request. Existing requests without durable consent are not silently adopted.

Initialization uses the current-generation onboarding lane. A running or uncertain lane is observed only; its message is not replayed even when a browser refresh or server response fails. A user can still explicitly retry a positively verified pre-submit failure using the existing separate confirmation. A loss of Provider readiness is not evidence of an absent Chat or completed ACK. The UI distinguishes creation pending, verified Chat registration, known initialization in progress and completed onboarding.

Verification includes original receipt lookup after lost HTTP response and reopened SQLite, verified completion plus membership, no continuation for older requests without explicit intent, an isolated complete flow with an ambiguous initialize response and exactly one creation and one initialization, and mobile/desktop pending-state review. This does not replace the Provider's proof of completion or authorize recovery on another node.

### Exact acknowledgment and receipt-read budget

The authenticated, correlated ACK marker is the first line. Optional persona formatting or unrelated trailing text cannot block a valid first-line acknowledgment, and is never saved or interpreted unless it independently passes the strict persona schema. A mismatch in original operation, digest, account, project, conversation, message IDs, Instant or completion proof remains a hard failure.

An original selected-node ACK readback shares the Project list only within that exact readback and exact node/profile/account/project (up to eight seconds after a successful list response). Account readiness, exact conversation membership, generation/registry and the original genuine Provider receipt are independently rechecked; there is no global persisted authority cache or use on a write path.
