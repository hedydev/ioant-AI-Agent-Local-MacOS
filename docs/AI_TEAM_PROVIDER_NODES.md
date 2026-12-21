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

该能力默认关闭。仅可在暂停调度、独立存储、项目清单只有 ai-team-lab 的试点实例，显式通过 `OPENCLAW_TEAM_LAB_NODE_CHAT_SCOPE` 指定 projectId、登记账号 registryAccountId 和独立合成测试会话 conversationIds；不能同时启用普通 Owner Work Chat。该白名单由管理员控制，不由网页修改。禁止把现有正式员工聊天放进试点白名单。当前测试验证双节点协议与错配、超时、断线、重发；不等同于已向真实上游发消息。
