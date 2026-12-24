# CD-26 · CEO 助理受控后台步骤

## 合同与范围
当前网页观察、手工工作台汇报、真正本机 runner 是三种证据，不相互推断。受控 CLI `scripts/ceo-runner.mjs <已存在绝对台账文件> <已有任务 ID> <test|build|git|diagnose|publish|receipt|inspect> -- <命令> [参数...]` 只运行本机用户显式指定的程序（无 shell eval、无远端执行入口）。进程 spawn 后每四秒更新；receipt 步骤标记等待，退出产生单个步骤结果，不结算任务。超 15 秒、未来时钟、连接丢失均未知；不会认定全局空闲。另一个仍存活的 supervisor 不被抢占；原请求不会重放。SQLite 只新增独立 runner 表，原任务、员工、会话、授权不变。附加的 mode 0600 最小投影只含任务号、步骤、状态、时间及随机运行 ID，不包含命令、工作目录、日志、凭据、聊天。BR owner-only 轻量读取单独刷新，不使用本地模型或打开 Chrome。原手工活动仍单独显示，任务表继续以原台账为准。

## 验证（20:23）
- 590/590 团队及 CEO 工作台回归，实际受控子进程和真实团队测试中读回 `CD-26 / test / working`（文件 0600）、退出回执与过期未知。并发租约、非 owner 读取、错误任务、未来时钟、权限、单步骤非整任务通过。
- BR 真实独立 Chrome 1240/390/320 三宽度回归通过，无用户 Chrome 操作。ChatDock 客户端候选独立验证并发布另见 CD 仓库。
- 规则：Hero Skills 本机 23ed313 `code-modularity.md`、`git-delivery.md`、`execute-staged-work/SKILL.md` 已按需阅读；隔离候选不触及旧生产 checkout。当前只是受控本地命令，不可观测 Dot 云端推理；无可信信号显示未知。

## 正式服务验收 20:24
实际 BR 正式监听 18542/18543 切换至 d665a39，原程序及 SQLite 可回滚备份通过，员工/创建/消息回执行前后一致，无在途或不确定员工写操作被改变。正式 owner-only `ceoRunnerStatus` 真实读回 CD-26 / build / working（正在执行 ChatDock 1770 Mac 构建），i7 原 Provider verified、M1 原 CDP unverified 防护保持，AI-Team-Lab 普通 Chrome 试点配置不变。正式 GitHub release/ai-team-desktop 已正常快进。此次 BR 为服务端 Web 功能，原 Mac/iOS 1422/1423 壳继续兼容，不额外重打相同壳。

## 20:30 · macOS 实装发现并修复
CD 1770 启动后本机 ICD 主线程在 `__open` 阻塞，所有 HTTP/RPC 超时。立即回滚 1768，ab/Free QA 均重新连接、owner binding 保留。原始候选让 ICD 读取 Documents 中 BR 投影，属于 macOS 受保护路径；不要求用户修改权限。修复：实际本机 supervisor 在原台账旁 owner-only 0600 `ceo-runner-local-mirror.json` 明确启用后，另外在 **ICD 自有 App Support 私有目录** 原子发布同样最小回执。BR 台账仍是权威状态，镜像失败不会制造真实回执或阻断 BR 原记录；用独立 fake HOME 及实际本机受控进程验收。7/7 CEO 工作台及 runner 测试通过。正式服务端 d665a39 的 read-only 状态行为不变；新的 supervisor writer 使用此次源，下一次常规 BR 重启自然加载新实现。没有添加权限、迁移员工或发送消息。
