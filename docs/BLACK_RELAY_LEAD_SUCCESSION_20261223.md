# Black Relay 的 Lead 交接流程

## 入口

在研发项目的员工详情展开「会话异常与工作交接」，选择单个 Chat 达到长度上限或持续出错，补充进度，点击「交给 Lead 接替」并确认。没有正式任务的员工需要补充说明。账号额度不足时等待恢复。此版本不读取账户剩余额度，也不会为账号限额自动换号。普通聊天不触发招聘。

功能沿用项目对招聘、会话创建、入职、工作聊天的授权。原员工必须是本项目已绑定的内置研发岗位，Lead 必须已入职。本入口不用于更换 Lead。旧员工仍占用名额，满员时需要先处理团队容量。

## 处理和恢复

1. 本地控制台确认后，按项目、员工和会话代次保存一次申请。BR 固定 Lead、员工、任务版本和岗位。交接资料含负责人说明、任务目标、验收摘要和能核实的 Git、测试、审查状态。长文本标记为节选。仅在本项目工作聊天内传递，不复制旧聊天、附件和授权。请勿在说明里放密钥。
2. Lead 给出下一步建议，或暂缓。只有确认接手且格式有效才进入招聘。人数不足、Lead 暂缓或请求明确未送出时，原员工详情允许显式重试。后端核对上次申请标识，重复点击不会另招一人。
3. BR 复用项目岗位配置、现有 Instant 创建与入职流程。核对新会话、归属、代次和入职回执后才发交接材料。入职创建明确未提交时，在新员工详情继续入职。发送状态未知时只核对原请求。服务重启后从 lead-successions.sqlite 和原消息、创建记录恢复。交接轮询连续等待 60 次后转核对状态，已在途的独立入职流程仍按原规则处理。
4. 新员工返回签收标识、未决事项和下一步草案。BR 将摘要转给 Lead。可在员工详情刷新进度，双方工作聊天可查回复。签收不代表完成原任务。
5. 自动调度候选列表排除已接替的旧会话。旧任务、未决派工或响应存在时，新人也不进入自动调度。当前正式分支的 Alpha 执行适配器未开放运行中写权限撤销与租约转移。不得改写原任务归属、重复下发或复用旧授权。待旧任务按原流程验收完成、员工已释放、派工和响应均结清后，新员工可参与后续调度。任务停滞、绑定或版本变化、回执异常时，请由负责人核查，无法自动续写未提交代码。

## 验证与发布边界

本地 Node 24 运行 node --test --test-concurrency=6 test/*.test.mjs。专项测试使用 SQLite 员工、响应通道、工作消息和交接记录，模拟 Provider、创建及入职。覆盖并发申请、重启、丢回执、篡改身份、权限撤销、满员、无效签收、旧任务核对与界面确认。上线前在隔离项目做浏览器和实际 Provider 验收。升级或回退前须核对在途创建与消息，保留数据目录，勿重放不确定请求。

## 2026-12-23 15:05 real native isolated acceptance

- Candidate 6ef59e2 was tested with the prior disposable AI-Team-Lab roster (three verified synthetic employees, independent local DB and repository, real M1 Provider). The actual provider previously returned outer `<escape>` replies; the new parser only accepts the exact complete outer envelope and a full JSON fence for Lead review, preserving exact ACK line and rejecting trailing instructions/ambiguous wrappers. Targeted 15/15, full Node24/isolated browser regression 2113/2113, no failures/skips.
- Native `startLeadSuccession` was invoked once with the exact ready synthetic developer, generation 1 and Lead, no live task and one bounded context-only handoff note. Native background timer advanced real Lead review → recruiting → enrolling → receiving → reporting → received; exactly one new synthetic developer, verified distinct new Instant chat and actual onboarding acknowledgement, roster 3 → 4. Independent read-only lookups of all three durable work-chat request IDs on the original M1 Provider confirmed actual submitted/complete, matching request and project and verified assistant completion. The original receipt was not replayed.
- No active workspace/task lease was transferred, no actual code or external tools were executed by the employee, no formal project roster or existing conversation was modified. This establishes real owner-triggered native context succession only, not running-task write-grant migration or general autonomous hierarchy dispatch. The old and new synthetic chats remain isolated test fixtures; no deletions were attempted. Physical mobile UI remains separately unverified.

## Formal web release receipt

At the 15:07 local cutover, `ccf0a082acfa3c9da1df41074b7523fe26c0f238` was fast-forwarded to `release/ai-team-desktop` and formally published. Preflight confirmed no in-flight production instruction, creation, dispatch, work chat, or succession; SQLite backup quick checks passed. Verified exact original identity and receipt rows unchanged before/after, no production messages, primary and both node signals verified, local HTTP 200 and actual Tailnet HTTPS 200. Existing Mac and iOS clients use this same web service and did not require repackaging for this server-side compatibility patch. Source worktree of the previous 7220665 build remains available for rollback. No broad hierarchy execution or running-task lease migration was enabled.
