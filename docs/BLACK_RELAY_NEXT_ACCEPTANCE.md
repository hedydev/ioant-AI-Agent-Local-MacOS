# Black Relay 下一版验收记录

本轮是候选验收，不替换当前正式环境。发布分支 `release/ai-team-desktop` 上现有 Mac 包、iPhone ILS OTA 和正式 Web 保持可用。新增代码与证据在 `feature/black-relay-next-integration`。

| 事项 | 已验证 | 仍须满足的条件 |
|---|---|---|
| 多电脑 ChatDock Provider | 两个独立 HTTP 节点夹具通过了登录态、账号、项目和真实会话范围校验；模拟断线不串线、不切换节点、不发送。当前 Lab Mac 用真实 Provider 只读核对 3/3 条已登记会话，没有读取正文或写请求。 | 第二台电脑未完成可信接入与 ChatDock 授权。证据只支持单台实机 + 双节点夹具，不能标记多机正式可用。 |
| 节点任务租约 | 隔离账本支持同请求去重、同 Chat 互斥、原节点回执核对、重启保留不确定占用。 | 仍须单独接入真实签发和回执并做双机验证；生产派发不调用试点账本。 |
| 员工 Chat 标题 | 标记实际显示名、计划名、无法核对；Lab 真实读取 3/3 与当前登记一致，无改名。 | Provider PATCH 暂无可靠的期望标题写入前置条件；不覆盖用户手动更名，也不猜测删除后的替代会话。 |
| Session Manager 单独分发 | 私有包与源码备份已保存于 Mac 下载目录；274 项回归、离线安装、localhost 管理页与配对通过。 | 独立源码尚未推送 ChatDock GitHub；第二台电脑和真实浏览器尚未验收。 |
| ChatDock 内嵌已有 Dot | 官方渠道可使用同一个 Dot。 | [官方渠道列表](https://learn.chatgpt.com/docs/dots/channels)未提供现有 Dot 会话、选项卡片、头像动画及状态的内嵌接口；[ChatKit](https://developers.openai.com/api/docs/guides/chatkit)是独立聊天，不等于现有 Dot。保持官方界面，不能把跳转说成内嵌。 |
| 现有 iPhone OTA | ILS 发布与标准网关链接仍正常；签名 IPA 和清单已验证。 | 真机配对记录存在，但设备连接当前不可用；安装和首次连入仍未验收。 |

回归记录：`ae79c15` 源码通过 465 项 Team 测试，0 失败、0 跳过。已包含隔离的真实 Chromium 来源与移动端输入检查，以及独立 Provider 截图桥测试。测试跑法见下方，不从进程/服务在线冒充真机安装或真实多机派发。

```bash
TEAM_SCREENSHOT_PROVIDER_BRIDGE=/path/to/verified/chatdock/session-manager/src/provider-employee-screenshot-local-bridge.mjs \
TEAM_TEST_CHROME=/path/to/chromium \
node --test --test-concurrency=4 test/team-*.test.mjs
```

### 隔离提交与回执回归（2026-12-21）

新增 `test/team-provider-submit-receipt-fixture.test.mjs`，在 Mac 独立通过。组合现有节点核验、ChatDock 客户端、持久租约和回执校验；注入假 HTTP 响应，不连接外部或真实 Provider。模拟服务接收一次 POST 后丢回执，重开 SQLite 后仍不补发；原节点离线、回错会话以及登记换节点都不能解除旧占用。只有从原节点读到匹配的完整回执，才允许为下一次独立任务预约。该测试没有改正式派发，也未验证第二台真实设备。
