# BR40: recover positively unsubmitted finalization packets

A native provider may positively prove a finalization invitation was not
submitted before the page was ready. Previously the Lead lock transport did
not expose the same no-submission proof already supported for other planning
invitations; its execution lane stayed running forever.

- Only an exact positively verified native original `not_submitted` result
  with no user/reply turn and no verified completion can release the
  corresponding Lead lock lane.
- Verify original Lead/session/generation, scope, review digest, packet
  index/digest and current pending lane before retirement.
- Up to three total attempts for that same exact packet or finalization
  decision. Every retry gets a fresh operation ID and a compact numbered
  work key; old states are retained. Repeated calls while a lane runs return
  that same operation. Restart preserves the bounded sequence.
- A failed or uncertain submission cannot be retried by this mechanism.
  Only a matching native ACK advances a packet; no data is discarded,
  no final approval or task execution is granted.
- 64 focused tests passed, including wrong scope, wrong user/reply evidence,
  restart, retry exhaustion, same packet hash, and fresh ACK advancement.
