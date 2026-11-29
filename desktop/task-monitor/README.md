# OpenClaw 桌面任务浮窗

原生 macOS 14+ AppKit/SwiftUI 客户端，默认放在桌面右上角。菜单栏闪电图标
可找回隐藏的窗口。支持拖动、收起、系统/浅色/深色外观、中文/英文，记住窗口位置。
只监视当前执行锁/队列，不把历史 `running` 回执当成正在执行的任务。

显示项目、任务标题、当前步骤、实际完成步骤数、耗时和最近日志活动。
没有可验证的步骤总数时不显示虚构百分比。只传递固定的日志阶段分类，不转发日志正文、
Agent 提示词、密钥、浏览器内容。每3秒读取一次本机元数据；超过12秒没收到新状态，
明确显示状态过期。MCP 连接状况与本地任务执行状况分开显示。

任务结束后，从最终回执重建卡片：更新真实步骤数并取消停止权限。成功的一步任务显示
1/1；失败任务保留实际已通过的步骤数。客户端也独立限制仅运行中任务可显示/触发停止。
结束卡片从首次观测完成起保留2分钟，随后自动收起；完整历史仍可在控制台查看。
卡片注明此保留规则。状态标签更新但其余字段沿用旧值的完成态缓存问题已修复。

进程退出、执行失败、监视器断连时默认重新展开浮窗，不抢键盘焦点。
运行超过30分钟、超过5分钟没有日志更新，或超过已记录步骤时限15秒时提示检查。
这些提示不自动停止任务。菜单可关闭异常时弹出。

## 停止任务

“停止任务…”仅用于有可核实进程记录的 current-workspace 固定脚本任务。
点击后先预检，再由用户确认项目和任务。先向已确认的命令进程组发送SIGTERM；
3秒后仍有原任务成员存活才向同一组发送SIGKILL。核实 runner 身份后按需终止它。
每次信号请求前先保存审计。预检绑定阶段、进程身份、原始任务摘要和60秒确认期限。
任务已结束、步骤切换、PID身份变化、未记录命令组及 Alice 生命周期任务拒绝停止。
本地模型/桌面 Agent 的取消尚未接入官方按会话取消接口，因此不显示停止按钮。

不使用广泛pkill，不关闭用户产品应用，不删除文件，不回滚已经产生的本地/远端效果。
保存停止前回执和日志副本、请求审计、最终进程证据。进程退出后，只有现有恢复引擎的
完整校验通过才能释放该操作锁；否则明确提示仍需核查。重复请求只读原审计，
不能重放任务或释放后来任务的锁。客户端不会代替用户取消任何生产任务。

## 安装与运行（Mac / bash）

```bash
cd /Users/ted/Documents/workspace/ioant-AI-Agent-Local-MacOS
bash scripts/task-monitor.sh run
```

需要本机现有 Xcode/Swift 编译器与 OpenClaw Node，无下载、付费API或新增后台服务。
构建与模块缓存使用LunaDrive的现有项目缓存。安装到
`~/Applications/OpenClaw Tasks.app`，不是替换官方OpenClaw.app。
再次run只更新本浮窗，不重启MCP/Tunnel/Gateway/Ollama或项目任务。
本版不自动添加登录启动项。退出浮窗会结束自己的只读监视进程，不停止项目任务。

## 数据与诊断

Swift客户端通过stdin/stdout启动固定只读Node入口，父进程EOF使监视器退出。
监视器不需要Runtime Key，不新增HTTP监听端口。停止动作使用单独固定CLI，
只有用户点确认才进入stop模式；操作ID、项目注册和进程身份由后端重新检查。

私有监视诊断：
`~/Library/Application Support/ioant-openclaw-ops/task-monitor-diagnostics/session-*`。
停止审计：对应项目执行目录的`task-cancellation/`。
复用有界/脱敏诊断机制，不记录凭据、命令参数或原始日志正文。

```bash
bash scripts/dev-env.sh exec node --test test/task-monitor.test.mjs test/task-stop.test.mjs
bash scripts/dev-env.sh exec node scripts/openclaw-task-monitor.mjs --once
```

已使用真实临时进程组验证正常终止，使用隔离测试验证强制升级、过期确认、阶段变化、
PID替换、缺失进程记录、不可重放和后续锁保护。生产任务不作为取消测试对象。
原生运行界面已核查，真实Clip任务、步骤、日志更新时间及停止按钮可见。
