# 多电脑 ChatDock Provider / 第一阶段：只读核验

Black Relay 中央管理节点清单，但这一阶段只读。看见节点在线不等于可以派发；不迁移会话、不重放旧请求、不自动选择另一台电脑。现有单机 Provider 和 ChatDock App 不改。

## 接入边界

1. 每台机器继续自行运行 ChatDock 与它的登录会话。中心端用各自独立的私有传输，将该设备的 Provider 转发到中心端的独立 loopback 端口。只读检查器不会连接任意网络地址，也不建立隧道。正式接入应使用已验证的 SSH/Tailnet 私有链路，禁止公网监听。
2. 在中心端创建仅运行账户可读的配置及每节点独立凭据文件（文件权限 0600）。配置文件中存绝对凭据路径，不写明文令牌、不把配置放入 Git。用 `OPENCLAW_CHATDOCK_NODE_CATALOG` 指向它，配置无效只停用多节点检查。
3. 首次用现有真实绑定抄录 `projectKey/memberId/generation/providerProjectId/conversationId/accountId/profileId`，再指定节点 ID。不是只按名字、Project 标题或 URL 匹配。Provider v1.1 当前配置要求账号 ID 与 profile ID 一致，不人为伪造两个概念。
4. 在「AI Providers → Provider 节点」看联通与授权；项目级 `readProviderNodeBindingHealth` 只有授权后的项目才能查询，不返回 provider account、Chat ID 或凭据。节点在线但绑定错误、被更换、不可验证时，不会尝试别的节点。

配置形状（仅示例，使用真实管理员已核实的数据；不要把示例启用到生产）：

```json
{"schemaVersion":1,"nodes":[{"id":"lab-mac","label":"Lab Mac","port":38490,"accountId":"11111111-1111-4111-8111-111111111111","profileId":"11111111-1111-4111-8111-111111111111","tokenFile":"/absolute/local/path/node.token"}],"bindings":[{"projectKey":"team-lab","memberId":"lab-member","generation":1,"providerProjectId":"g-p-22222222222222222222222222222222","conversationId":"33333333-3333-4333-8333-333333333333","nodeId":"lab-mac","accountId":"11111111-1111-4111-8111-111111111111","profileId":"11111111-1111-4111-8111-111111111111"}]}
```

下一阶段：两台真实电脑只读验收，验证节点链路身份和隔离故障；随后实现能保留请求 ID 的租约/回执、重启恢复和手动切换。正式启用前不自动派发或故障转移，也不把发消息能力交给节点健康页。Session Manager 独立打包在此之后。

### 第二阶段的本地验证账本

`team-provider-node-leases.mjs` 仅在隔离测试使用。唯一 Chat 锁跨节点、岗位代次及不同进程，重启不丢；同请求 ID 只读回，迟到或串线的回执不能解锁。只允许取消还没进入发送阶段的记录；发出与否不明时保留占用，等待经过核验的回执。正式派发前还需把授权节点的真实提交与回执接入这一账本，并验证服务端能证明未提交的恢复流程。此文件没有连接任何生产发送接口。

隔离测试入口 `team-provider-route-pilot.mjs` 先独立核验项目、员工代次和证据，再预约测试租约。调用方如果传入其他节点，系统不会改用该节点。暂未与生产 Provider 写入连接。

接第二台电脑前可运行 `node scripts/team-provider-node-preflight.mjs --once`，或用 `--poll 15 8` 做限时检查，只在状态变更时输出。退出码 0 表示已配置的节点均核验，1 表示至少一台不就绪，2 表示未配置或配置错误。它不会启动浏览器、变更账户或调用发送接口。

只读恢复验证器 `team-provider-lease-reconcile.mjs` 只按原请求 ID 向原节点查回执。错误项目、断线和停止结果都不能释放未确认的任务；仅身份与完成证据完全匹配时解除锁，不会补发。

本机 Lab 读测：已有 3 条登记会话均通过真实 Provider 的只读归属检查；该次项目列表扫描用时约 6 秒，故将项目扫描与 2.5 秒心跳超时分开。未发送消息或变更绑定。这不等同于第二台电脑接入验收。

### mac i7 / m1 pro：隔离验收

试点控制台启用 `OPENCLAW_TEAM_LAB_NODE_SELECTION=1`，只允许本机操作员在停止派发的 AI-Team-Lab 操作。全局「模型连接」可编辑节点显示名，稳定节点 ID、连接端口和凭据文件不变。同一个节点的显示名会同步用于员工详情。

给已有会话的验收镜像选择节点时，后端从本地员工登记获取员工代次、项目和 Chat ID，不接受浏览器提交这些远端身份。保存前重新对指定 Provider 检查项目与会话归属；在途、员工变化、未知会话或写入版本冲突会拒绝保存。试点记录与显示名保存在隔离 SQLite，重启后保留。不会变更正式员工 Chat 或任何现有派发路由。

独立机器使用各自的 Chrome Profile，主节点通过仅回环监听的 SSH 隧道到 i7。macOS 12 / Chrome 150 的 i7 仅用于试点。正式派发仍需要持久租约、原始节点回执及安全审核后再单独启用。

### 工作聊天试点派发
选择节点后的文本消息走现有 Work Chat 界面；启动发送前再次检查该节点的账号、Project、目标 Chat 和当前空闲状态。跨节点租约固定实际节点和请求 ID，超时或掉线只从原节点读回，不换机、不重发。收到同一请求、账号、项目、对话及双方消息 ID 的完整回执才显示回复。附件不走此试点。

该能力默认关闭。仅可在暂停调度、独立存储、项目清单只有 ai-team-lab 的试点实例，显式通过 `OPENCLAW_TEAM_LAB_NODE_CHAT_SCOPE` 指定 projectId、登记账号 registryAccountId 和独立合成测试会话 conversationIds；独立试点也可与普通 Owner Work Chat 共存，但必须匹配同一登记账号和 Project，且只向白名单内的确切会话切换节点，不允许扩大项目范围。该白名单由管理员控制，不由网页修改。禁止把现有正式员工聊天放进试点白名单。当前测试验证双节点协议与错配、超时、断线、重发；不等同于已向真实上游发消息。

### 2026-12-22 候选发布验收

两台真实 Provider 在同一 Lab 项目中独立核对了 3 条已有员工会话。主 Mac 的隔离控制台支持改显示名，验收镜像的绑定在服务重启后仍保留。经负责人同意，mac i7 在 Lab 创建一条独立测试会话并只提交一条固定测试消息：原请求已核验完成，准确回复 I7-OK，且消息属于同一项目和会话。未修改已有员工会话或正式派发。

工作聊天向已有会话的派发、超时后的原节点回查和防重复只通过离线双节点测试。本次发布不启用 `OPENCLAW_TEAM_LAB_NODE_CHAT_SCOPE`，不把 macOS 12 / Chrome 150 的 i7 用作生产节点。正式路由仍需单独验证已有专用测试会话的真机收发和异常恢复。未更改正式环境、打包或虚拟机。

### 已绑定合成会话的真机工作聊天验收

基线 `908b1d3`。在全新、仅包含 AI-Team-Lab 合成岗位的本机隔离存储中，使用正式的 Team Operator 路径登记既有 i7 测试会话。先比对原合成回执和 i7 Provider 的账号、Profile、Project、会话及空闲状态；未复用任何已有员工会话，也没有创建新 Chat。独立发送一次入职确认，正常核验 ACK 后，把合成岗位选到 i7。

通过同一工作聊天服务提交一条独立合成测试消息，只按原请求读回，状态从发送中变为完成，返回精确约定文本。持久记录显示一条完成的工作聊天、一条结清且固定在 i7 的跨节点租约；两次不同用途的提交各有独立执行记录，没有重发或切到 M1。未启用自动派发，未改变正式配置或运行中的服务；没有做浏览器界面验收。

真机只验证了正常提交及回执读回。模拟提交应答丢失、断线、错误回执、防重发与不切换节点仍仅由隔离双节点回归覆盖，不视为正式派发已启用或已通过真机异常恢复验收。


### 普通工作聊天与选定节点共存

共存时使用现有工作聊天记录和授权。在 AI-Team-Lab 中，只有运营者配置的精确会话白名单才使用选定节点；未列入的对话、其他项目及默认附件能力保持原路由。白名单会话走文本试点，节点不可用时明确不发送，绝不静默改投主节点。每次提交前交易式标记路由，旧请求继续向原节点只读查回执，即使后续取消白名单或更改节点。没有启用原节点时，这些历史请求保留待核对，不向主节点猜测回执。

加入了双路离线回归：切换后 i7 原请求仍从 i7 读回，初始主节点请求仍归原主节点，且 i7 不可用不跨节点补发。普通附件回归不变。此前独立 i7 真实发送及桌面/手机入口检查与此测试分别记录，不应视为正式环境已启用选定节点。

已在同一专用合成会话做一次独立共存真机验收：普通工作聊天启用、精确白名单选择 i7、严格匹配接收文本、并通过普通工作聊天记录读回。仅使用隔离存储。浏览器检查覆盖桌面和窄屏的实际节点列表与只读操作；主节点路径切换/断线仍属于离线回归。


### 员工详情手动启用节点

设置 `OPENCLAW_TEAM_LAB_OPERATOR_WORKCHAT=1` 后，可在 AI-Team-Lab 的本机操作员界面，从「项目团队 → 员工详情 → Provider 节点」勾选「用所选节点处理此员工的文字工作聊天」并保存。需要已有、核验且空闲的员工会话；可在首次入职成功后或显式换绑时设置。每次保存核对 Project、会话与节点，并从该时点开始绑定员工当前代次；旧绑定位不自动启用。取消勾选并保存后，新消息用默认路由，旧消息仍向原节点核对。

该方式不需要为每名员工更新隐藏测试白名单；系统配置只准许精确的 AI-Team-Lab 项目，不扩展其他项目。文字测试不涉及附件、任务派发、历史迁移或自动切换；节点离线或无法核验时不提交。手动操作和合成固定白名单走同一租约机制，但需要显式打开此功能才会出现勾选项。

独立 Chrome 验收：从真实项目团队页面打开专用合成员工详情，桌面宽屏选择 mac i7 并成功保存工作聊天开关；窄屏重新登录同一隔离服务看到已保存状态，再取消并保存，提示回到默认连接。未配置固定合成会话白名单，未触发任何聊天发送或任务操作。


### 正式环境发布回执

正式 Black Relay 本机控制台 `18542/autonomous` 已上线运行版本 `2bec8ed1e60a1c26d4dbc45805c9354cbfb0ff38`。发布只更新核对过的 19 个运行时文件：先对照生产基线，再建立独立代码目录与本地 SQLite 备份。保留原生产数据目录、会话绑定、普通工作聊天和现有 Tailscale 监听；按原启动参数回退的路径已预留。

在实际生产入口用 Chrome 核对了桌面与手机宽度：模型连接显示 mac i7 与 m1 pro，已有员工详情可见文字工作聊天勾选，保持未启用。未勾选/未更改任何现有员工，未向生产会话发送测试消息；自动派发、其他项目及附件路由未扩大。独立合成真机对话与预发布回归不混入正式记录。


### 原会话已删除：重新绑定

从「项目团队 → 员工详情 → AI 会话」进入。只有后台确认原会话不在精确项目中且员工空闲时，才显示「重新绑定」。再次确认后，服务用原账号/项目/会话核对失联、核对没有运行中或结果不明的会话任务，如果原先选了独立节点，还会向那个节点独立核对。查询失败、仍可见、在途任务、活跃执行环境或会话级权限未清理时，不解除绑定。

第一步只登记替换并解除已失联的当前绑定，不创建会话，不删除员工、原绑定历史、任务或回执。第二步在同一详情或员工卡明确点击「创建新会话并重新入职」后，由项目配置的入职连接创建、核对并办理入职。原 Provider 与项目默认入职账号不同时，必须额外确认允许用默认入职连接，才能进入第二步；不会自动切换。重绑后可为新代次重新选择工作聊天节点。可直接在 i7 创建/初始化新会话的独立多节点入职不是这个修复的范围。

隔离服务回归验证了确认、忙碌拒绝、i7 不自动切换、旧记录保留、分步新会话创建及入职完成；合成 Chrome 桌面和手机宽度验证了显式入口、原节点提示、新会话单独确认与暂无法核验时隐藏动作。没有删除或修改任何真实员工会话。

发布回执：正式控制台运行 `1e417cc7ad9283b28d08c9ba2a52d239b4624197`，更新前核对了 7 个运行文件并备份 SQLite，保留原多节点设置和 Tailscale 监听。发布后核对 Lab 的恢复开关、当前 Provider 及两台节点正常。32 项隔离回归通过；没有更改真实员工或提交真实会话消息。


### 指定节点重新入职与 Instant

新招聘不指定节点时继续使用项目默认入职连接（现有 M1 Pro）。重新绑定可以在员工详情选择新会话节点，原节点仍在线时作为建议。服务将节点和实际 Provider 的账号、Profile、Project 与新员工代次一并持久固定。创建、读取原回执、项目归属校验及正式入职 ACK 均用同一节点；离线、账号更换或项目不匹配时不会切换到其他节点。对于有权使用节点的关联项目，入职后可显式切换文字工作聊天节点；双节点须分别核对同一上游 Project 和会话存在、空闲且无未决任务。不会改变其他任务路由或附件权限。

创建首条消息、入职确认及文字工作聊天明确请求 Instant，不固定 GPT 系列。Provider 在提交前核验 Instant；不可核验时不发。先前设置曾在创建前因指定系列不可用停止，无真实会话 ID。仅当旧请求、账号和项目完全匹配，且 Provider 证明未尝试提交、未提交、无会话或消息 ID 时，才可由操作员明确选择节点重试，归档旧记录并创建独立新请求。未知、提交中及已提交的请求只允许查回执。

隔离真机：mac i7 上使用专用合成岗位实际新建一条会话，并对新会话完成一次独立入职确认；两次均核验 Instant，校验真实会话 ID、Project、Provider 账号和精确 ACK，严格入职记录已就绪。实际报告模型为 `gpt-6-2`，不把模型名称当作 Instant 档位的证据。没有改写原合成会话、正式员工或正式 Chat 历史。会话标题仍按原有实际/计划名称核对，本次未自动改写。


正式 ioant-Clip 恢复发布：`54fb2ff2509d77eb36811c0d6ebb07490eb61888` 已通过正式入口验证。M1 节点清单对齐现有已授权的默认入职连接；mac i7 保持原配置，同时检查两个节点精确可见 ioant-Clip 项目。未变更真实员工、未提交生产测试消息，旧请求回执保持不变。

### 工作区异步反馈规范

反馈紧贴对应员工卡及详情，不放到与员工无关的整页提示，也不使用虚构进度条。蓝色带转动图标表示在提交或只读查询；黄色表示查询暂不可达或自动核对暂停；红色表示未能确认/确定未提交；绿色表示已经核实结果。每个状态有文字标题、可执行的下一步，只有真实返回查询结果时显示最近核对时间。组件使用礼貌播报与明确状态文字，减弱动画偏好下不旋转。

正在处理或自动核对原回执时，禁用同一员工的重复操作。超过自动核对期限后，「核对原回执」只读原请求，不开始入职、不重发。当后台已经证实未提交时才显示明确的重新创建入口。已创建但尚未入职时显示独立「继续入职」步骤。已用于入职、失联重绑和重新入职的员工反馈；不统一改造其他业务模块。

反馈 UI 正式回执：`184f2b3fccda4fb4fceab9bac44a604ed29edbcb` 的 4 个静态资产已在现有 `18542/autonomous` 原子替换并逐项回读确认，保留后端 `54fb2ff`，未重启服务、未写数据库、未发送消息。响应式 Chrome 合成验收和只读回查回归通过。

### Chat 注册中心

AI Providers → Chat 注册中心 lists currently registered employee conversations in projects the operator is authorized to view. It uses the existing employee-generation registry and existing explicit node selection (or project default). It does not create a separate directory or authorizations. Each employee's on-demand check compares authenticated upstream identities independently at each node before reading exact Project membership and exact conversation state. An unmatched upstream identity is never queried for that Chat. A disconnected node or locally unobserved conversation remains unknown rather than being reported idle. Timestamps indicate when each observation was taken, not when the conversation last replied. This view does not expose account IDs, raw conversation IDs, Chat contents, credential information, or pretend to enumerate duplicate tabs globally. It is read-only and leaves grants, writer leases, task routing, and explicit transfers unchanged.

### Persistent service health and live communication

The top bar has a compact Black Relay status and per-node Provider health. It reads only the existing authenticated node readiness snapshot, approximately every 30 seconds while the page is visible. Green means readiness was verified, yellow means setup/readiness needs confirmation, red means an observed failure, and gray means unobserved/stale. A local robot notice shows an actual healthy-to-failed or failed-to-healthy change once, includes a shortcut to AI Providers, and does not send external notifications or restart services.

An employee's historical onboarding receipt is separate from their current exact account/Project/chat availability. Employee detail shows the most recent live check time; if it cannot verify the connection, Work Chat retains messages and drafts with send paused until exact current availability has been checked. Server-side send/session/activity/lease validation remains authoritative. None of these read checks change routing or start jobs.

The top status strip shows the default ChatDock connection independently of each pinned node, because authorization can fail for the default connection while both node clients stay reachable. Both views use the same status mapping; an explicit detailed status check immediately updates the top strip. Authentication failure is distinct from connectivity failure or a status that was not checked.

When the default service URL is exactly a pinned local Provider node, it can be configured with that node's existing catalog reference (OPENCLAW_CHATDOCK_DEFAULT_NODE). The runtime verifies the exact loopback endpoint and reuses the designated private token file without embedding its value in a new configuration. Older deployments can still supply the existing environment credential where the default is not configured as a named node.

### Office service-health blackboard

The 3D office blackboard by the meeting area and its 2D fallback read the same passive, authenticated health snapshot used by the standard header. A healthy snapshot shows a muted green heartbeat, an observed fault shows a muted red alarm line, and stale or unknown data remains neutral. The animation does not flash and is static with reduced motion. Clicking the board or using its keyboard focus target opens the global-standard service-details dialog in place. The top health strip and transition notices are suppressed only in the office; standard pages retain both. The mobile office header keeps project selection and theme on the same row. The board never starts any job or sends a message.

Isolated browser acceptance covers desktop Three.js and narrow mobile Canvas fallback; verifies actual click targets, keyboard activation, outside/X dismissal, healthy → authentication failure → unknown, and restoration of the standard status strip. All responses use synthetic fixtures; no live employee Chats or production writes are involved.

Formal release receipt (2026-12-22): source `0152393df4cf8e7b5694d798795c27c18f60d648` was deployed to the existing Black Relay service after verified SQLite backups and an authenticated preflight. Local and existing Tailnet HTTPS both returned 200; the delivered blackboard module matched the pinned source by SHA-256 over both routes, and formal HTML contains the accessible office health trigger. The default Provider and the M1 and i7 nodes returned verified readiness; the original employee remained ready and idle with the same settled receipt. No messages were sent, no Provider was restarted, and existing route and binding configuration was retained. Chrome desktop actual WebGL/mobile 2D acceptance used isolated synthetic fixtures; the full Node 24 gate returned 494 passed, 2 skipped.

### Bound Chat thinking-mode evidence

Employee details and the Work Chat header separate the Black Relay default request (Instant) from the last available picker proof. The current observation comes only from the existing completed creation receipt for the same project, employee generation and exact bound Chat. A manually registered, old or replaced Chat with no matching verified receipt is shown as unverified. A Provider-reported reply model slug, when present, is displayed separately in details and may differ from the verified picker selection, for example a fallback. The view does not claim the current Chat mode is known, poll the browser picker, select a model, or send a message.

Formal release receipt (2026-12-22): `d2793427b13cdb2c754539822ef847546f3cc828` deployed after the same formal instance and zero pending or uncertain execution lanes were confirmed. The local and Tailnet pages returned 200 and served the exact frontend asset. Authenticated default, M1 and i7 checks verified readiness, and the original settled employee receipt remained unchanged and ready. The exact existing creation showed verified Instant selection and a separately reported reply model; current picker state remained unknown. No new messages or Provider restarts. Full Node 24 tests: 496 passed, 2 skipped; Chrome desktop/mobile fixture passed.

## BR03 — fault reason and freshness acceptance (2026-12-23)

Each configured Provider node is independently probed over its own authenticated local HTTP endpoint. A genuine 401/403 is authorization failure, an aborted bounded probe is connection timeout, and an explicit matching Profile state `login_required`, `expired`, or `logged_out` means re-login is needed. Unknown/wrong identity and service incompatibility remain distinct; no credentials or raw diagnostic responses are returned. Healthy peers are not re-routed or considered failed when another node fails. The existing per-job write-reconciliation fence has higher precedence for an otherwise verified node.

The 4-second cache no longer accepts negative age after a wall-clock rollback. A fresh single top-strip polling response can reset the clock baseline if no intervening newer response was accepted; stale detail responses cannot override it. Top strip, Provider details and office blackboard share the reason-to-status mapping; bad/unknown reason codes fall back safely.

Reproduced a false green after clock rollback with two real disposable loopback HTTP servers; fixed test covers authorization failure, login-required, 2.5 s actual timeout, recovery, no writes and concurrent read deduplication. The existing actual browser acceptance now checks server time rollback, top warning, same Provider detail reason, unaffected i7, and recovery in desktop/mobile; the existing real 3D and 2D fallback blackboard also passed. No real Provider login, message, rebinding or restart was performed by these fixtures. Real live M1/i7 directory was verified separately, with the prior M1 write guard still preserved.

正式发布：`f86ce2600baaf0b5d9cfcde7bc3ef3dd7cbd6740` 已切换本机 18542 及原 Tailnet 18543 团队服务，549 项团队回归通过、2 项旧跳过（真实截图桥环境补齐）。真实 M1/i7 与默认 Provider 仍 verified，默认及 M1 原 `reconciliation_required` 写保护保留；SQLite 备份及成员/原始回执逐一核对保持一致，CEO 助理试点开关不变，无生产消息或 Provider 重启。现有 Mac/iOS 外壳加载同一服务，本次无原生壳变更。真实登录续用、实际节点长时并发仍待持续验收。

### CD-25: ordinary Chrome Profile transport (explicit opt-in)

The transport can use ordinary Chrome Bridge without CDP. A physical node may host multiple separate Chrome Profiles. The legacy BR `accountId` is the provider's local Profile key; the signed-in upstream account must be proved separately by the Bridge before dispatch. Never cross-route based on a display name or a shared physical computer.

`OPENCLAW_ORDINARY_CHROME_CONFIG` is an optional absolute owner-only (0600) JSON file, schema version 1. It contains `registry` (`baseUrl`, `tokenFile`), `nodes` (`nodeId`, `registryNodeId`, `baseUrl`, `profileIds`, `preparationTokenFile`, `accountTokenFile`, `messageTokenFile`), and `bindings` (`nodeId`, `projectKey`, `memberId`, `generation`, `accountId`, `profileId`, `providerProjectId`, `conversationId`). Each binding is exact. All endpoints must be loopback; the corresponding Registry, preparation, account-proof and message grants must be separately scoped to the exact Profile/project/conversation. No credentials belong in Git. Unconfigured deployments retain the existing CDP route. An assigned member with changed identity fails closed, never falls back to CDP. Multiple Profiles may share the node and port.

The owner chat transport reserves a durable BR employee lane and the shared cross-transport conversation lease, then calls the scoped Bridge message client. The lease records transport and exact payload fingerprint. A lost receipt is read-only on the original transport; a different Profile or CDP may not acquire that conversation while a lease is uncertain. `document_turn` and `platform_message` completion evidence requires verified Instant and exact scope; `observed_ui` is explicitly not automation eligible. A positively verified `not_submitted` releases the lease without retry. Attachments and enrollment are not implemented by the ordinary owner-chat transport; do not claim those capabilities or enable it as the default scheduler until the matching flows have been tested. The config is an explicit developer pilot; production configuration and existing CDP jobs are not changed by this code.

**Version 2 Profile selector.** Use `version:2` with the same registry, nodes and bindings. Each `nodes[]` row adds `label` (physical computer display name) and `profileLabels`, an exact object mapping every `profileIds[]` UUID to its own display name (e.g. `ab`, `Free QA`). A v2 assignment does not dispatch until the local owner selects its exact authorized Profile in the employee details while the project is paused and the employee/conversation has no unsettled work. The selection requires a fresh real visible account proof, persists with the employee generation, account, project, conversation, node and revision, and becomes invalid when those change. Another Profile may share the same physical node yet remains disabled for an existing conversation without its own matching registered scope. The old CDP writer cannot be selected in parallel for an assigned ordinary member. The conversation registry and floating binding label distinguish ordinary Profile from default CDP. The displayed catalog connection is not a promise that an account is currently authenticated; every dispatch still performs a new verification. The v1 developer pilot remains backwards compatible with its explicit owner-configured bindings. No production credentials/configuration are created by installing this code.

**Ordinary enrollment and dispatch development (CD-25).** `ordinary-creations` and `ordinary-creation-state` accept only a separate local creation grant scoped to an exact Profile and Project. A new creation requires the local owner binding and a fresh visible account proof inside the selected browser; its durable request records proof-required origin and the original payload fingerprint. `default` can be used for an isolated Free account QA; it is never an Instant enrollment receipt. `team-ordinary-chrome-creation` persists original transport/route in the existing BR creation journal and checks exact Instant plus independently observed membership before proposing enrollment; the next step is wiring creation choices and scoped grants into the actual BR creation UI. The ordinary onboarding adapter and hierarchical initial-task provider reuse the selected exact conversation grant, the durable conversation lease, real Instant user/reply turns and BR execution fences. They are guarded by existing policy; unverified, non-Instant or unsupported paths never fall back to CDP. Legacy lead/employee dialogue paths not yet implemented for ordinary nodes remain unavailable in that pilot. Formal deployment requires complete end-to-end creation → registration → onboarding ACK → approved task acceptance on an isolated Instant employee.
