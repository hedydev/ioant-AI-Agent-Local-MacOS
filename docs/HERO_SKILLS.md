# Black Relay · Hero Skills 索引

共享规则只维护在 [Hero Skills](https://github.com/hedydev/hero-skills)。本仓库保留 Black Relay、OpenClaw Agent 与 ChatDock 的边界、实际部署和验收证据，不复制上游正文。

## 接手任务

先读本仓库 [AGENTS.md](../AGENTS.md)、[README](../README.md) 及当前任务记录，再读上游 [AGENTS](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/AGENTS.md)、[AI_START_HERE](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/AI_START_HERE.md) 和 [Instant 优先开发](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/ai-models/INSTANT_DEVELOPMENT.md)。建索引时核对的上游提交为 `3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc`。本页链接固定在该版本供复查；任务另有批准的版本时遵循该版本，并在交接中记录实际读到的提交。只按任务加载详细规则。

| 任务 | 上游规则 | 本项目入口 |
|---|---|---|
| 分阶段改动、测试及恢复 | [阶段执行](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/skills/execute-staged-work/SKILL.md)、[代码模块化](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/standards/code-modularity.md) | [候选验收](BLACK_RELAY_NEXT_ACCEPTANCE.md)：区分单项测试、真实 Provider 和正式验收 |
| 在 Mac 跑仓库任务 | [MCP 本地执行](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/standards/mcp-local-execution.md) | [固定仓库任务](PROJECT_EXECUTION_MCP_20261030.md)：用准确项目身份和回执核对执行 |
| 员工入职、分工和绑定 | [AI Team 岗位](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/skills/operate-ai-team-roles/SKILL.md) | [节点和绑定](AI_TEAM_PROVIDER_NODES.md)：按项目与员工代次验证；状态不明不补发 |
| Mac / iOS 构建与安装 | [Apple 构建契约](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/standards/apple-release-build-contract.md)、[ILS 发布](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/skills/publish-localservice-builds/SKILL.md) | [Black Relay 发布指南](AI_TEAM_DESKTOP_RELEASE.md)：标准 ILS 入口和真机验收分别记录 |
| 向 Git 交付 | [Git 交付](https://github.com/hedydev/hero-skills/blob/3de1b9ac96f8e4870f9bc5eb6f698dc26c4251fc/standards/git-delivery.md) | 区分开发分支、正式发布分支和 Mac 当前运行版本 |

索引不授予工具、发布或生产操作权限。未实际读取的上游文件不算已遵循；仅改文档不需要构建或重启。
