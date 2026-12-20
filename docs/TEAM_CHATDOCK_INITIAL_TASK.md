# 首轮任务：授权 Provider 投递

首轮和员工聊天是独立授权。开发运行环境可为指定项目配置 `initialTaskDelivery: { "mode": "authorized-provider-v1", "accountId": "...", "providerProjectId": "..." }` 和显式的 `OPENCLAW_ENABLE_INITIAL_TASK_DELIVERY=1`。可信项目运行时还须允许 `allowInitialTaskDelivery` 和 `allowHierarchicalPlanExecution`，有自己的已授权工作区配置，并已明确放行版本。Alpha 即使配置此 Provider 也仍然暂停，不提供文件执行能力。

只投放已定稿的叶子任务，只给原绑定员工；再次核对账号、项目、员工代次、任务、派发、工作区租约和回复通道。Adapter 只转发任务和验收条件，不转发路径、代码、Git token、工具许可或历史聊天。仅靠收消息并不能访问仓库；独立工作区和工具授权是另外的能力。

任务请求 ID=持久的派发 ID。Provider 注册了队列不算送达；获得项目验证、实际提交和用户消息 ID 后才核销「送达待核对」。回复完毕需要同一请求、会话及可信完成回执，但仍不算开始改代码、任务完成、测试或验收。恢复时只查询原请求，不重复发送。

Alpha 可选配置绝对路径 `approvedRepositoryRoot`，在项目条目提供 `executionRepository: { path, repository, branch, baseCommit }`（`repository` 为 GitHub 的 owner/name）。只读取本地 Git 状态并核对工作区真实路径、origin、当前分支、固定提交与干净状态。不自动拉取，不启用调度，也不代表员工已获得执行权限。
