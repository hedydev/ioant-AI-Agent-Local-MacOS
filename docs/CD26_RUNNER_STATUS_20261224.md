# CD-26 · CEO 助理受控后台步骤

## 合同与范围
当前网页观察、手工工作台汇报、真正本机 runner 是三种证据，不相互推断。受控 CLI `scripts/ceo-runner.mjs <已存在绝对台账文件> <已有任务 ID> <test|build|git|diagnose|publish|receipt|inspect> -- <命令> [参数...]` 只运行本机用户显式指定的程序（无 shell eval、无远端执行入口）。进程 spawn 后每四秒更新；receipt 步骤标记等待，退出产生单个步骤结果，不结算任务。超 15 秒、未来时钟、连接丢失均未知；不会认定全局空闲。另一个仍存活的 supervisor 不被抢占；原请求不会重放。SQLite 只新增独立 runner 表，原任务、员工、会话、授权不变。附加的 mode 0600 最小投影只含任务号、步骤、状态、时间及随机运行 ID，不包含命令、工作目录、日志、凭据、聊天。BR owner-only 轻量读取单独刷新，不使用本地模型或打开 Chrome。原手工活动仍单独显示，任务表继续以原台账为准。

## 验证（20:23）
- 590/590 团队及 CEO 工作台回归，实际受控子进程和真实团队测试中读回 `CD-26 / test / working`（文件 0600）、退出回执与过期未知。并发租约、非 owner 读取、错误任务、未来时钟、权限、单步骤非整任务通过。
- BR 真实独立 Chrome 1240/390/320 三宽度回归通过，无用户 Chrome 操作。ChatDock 客户端候选独立验证并发布另见 CD 仓库。
- 规则：Hero Skills 本机 23ed313 `code-modularity.md`、`git-delivery.md`、`execute-staged-work/SKILL.md` 已按需阅读；隔离候选不触及旧生产 checkout。当前只是受控本地命令，不可观测 Dot 云端推理；无可信信号显示未知。
