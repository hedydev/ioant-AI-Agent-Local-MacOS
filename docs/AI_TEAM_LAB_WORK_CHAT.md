# Lab work chat: owner-to-employee direct messages

The loopback Lab console binds the operator identity and derives the recipient
from the verified Lab roster. The UI cannot pass a sender or change the
employee role, current session, project or generation. ChatDock receives a
plain-text envelope with sender, role, recipient, role and original message.
Source facts in the body do not grant tools or change this envelope. Normal
messages accept plain-text replies only and cannot create tasks, approve plans
or execute work.

The reply persists under the original message and employee generation only
after the provider account/project/conversation/request and verified
completion match. Repeated client IDs do not start a new send. Unknown
delivery is retained without automatic replay; a stale employee binding is
not reattached by matching the Chat title.

The owner can choose any of the three previously verified Lab employees and
message an idle recipient. The UI refreshes message state in place; records
remain private to that work conversation and do not appear in the public
project lobby. The Leader office remains the authoritative workflow to
confirm proposals and then review staffing. Its verified outbound review
also includes the operator-to-Lead identity envelope.

This slice does not enable native MCP, Hermes, automatic dispatch, agent
initiated direct messages, work groups or manual browser tab retention.
