# Plan invitation: exact pre-submit recovery

When the ordinary Chrome provider positively proves a plan invitation was never submitted, the original employee lane is retired as `not_submitted`, preserving the request and provider receipt. The room shows “明确未提交，可重试”. A deliberate owner retry reserves a fresh request ID for the same member, generation, approved request revision and plan version. The original and at most two retries are retained. An uncertain or completed request is never re-sent.

Receipt validation remains exact: project, account, conversation, employee generation, original request ID, no native user/reply turn and no submitted/completed/automation evidence. Lead draft and invitation transitions are distinct; no generic lane release. A negative receipt creates no plan feedback or execution task, grants no tool access, and never changes an approved plan. Stale positive responses still cannot alter a different plan version.

Verification: scoped transport, exact mismatched identity rejection, preserved requests, bounded retry, no task dispatch, normal plan review and existing Lead draft flow.
