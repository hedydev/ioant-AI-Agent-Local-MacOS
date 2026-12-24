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

## 每项目排队（2026-11-30）

固定脚本/Git执行器现在每项目最多接收3项，1执行、2按序等待；不同项目独立。
浮窗显示项目等待位置和等待时长，最多展示5张任务卡片，窗口高度随卡片增加并受屏幕可用区域限制。
更多任务显示剩余数量并可进入控制台查看。此展示上限不改变每项目1执行、2排队的接收规则。
等待上限1小时，脚本运行时限另计；排队任务没有运行中的停止按钮。
停止当前任务不取消其他排队任务。AI Agent仍是独立的全局4名额/1运行通道。
已记录的Agent调用超时显示具体超时原因，不被正常退出的runner提示覆盖。

## Ollama 状态与模型内存（2026-12-01）

展开的浮窗增加 Ollama 状态、已加载模型名称和模型内存（GiB）。
复用配置中的本机引擎 `127.0.0.1:11435/api/ps` 只读查询，2 秒超时，
随原有 3 秒状态循环刷新；不加载/卸载模型，不发送推理请求。
“就绪 · 无模型”表示引擎可达且当前没有加载模型，模型内存显示0.0GiB；
“已加载模型”不表示正在推理。内存为引擎报告的驻留模型总量，
不是全部进程RSS、系统内存或单任务消耗。缺少大小时显示`—`，
接口失联或快照过期时显示“状态待确认”，隐藏旧内存数值。
中英文、系统/浅色/深色外观均复用既有设置。

验收：新增4项状态/内存测试，既有浮窗与MCP恢复共41项针对性检查通过；
原生编译通过，已安装运行并核查真实浮窗中的Ollama状态、模型内存与MCP连接。

## 中断任务恢复（2026-12-05）

需要检查的固定脚本任务可点击 **检查并释放占用… → 释放执行占用**。
先核查，再由用户确认，最后重新核查并仅释放原任务的执行占用。
不杀进程、不重跑任务、不删除归档或签名资产，不把超时结果改成成功。
仍有活动进程、代码发生变化或凭证过期时拒绝释放。
已释放的记录显示“已恢复 · 结果未确认”，不会继续提供停止/恢复按钮。
只读状态轮询仍不执行恢复操作；详细证据和MCP旧参数兼容说明见
[恢复机制](../../docs/REPOSITORY_TASK_RECOVERY_UI_20261205.md)。

## 五张任务卡片（2026-12-06）

浮窗卡片上限从2张提高到5张，超过上限时的剩余数量也按5张计算。
展开窗口按内容增高，上限由900点及所在屏幕可用高度共同约束；折叠行为保持原样。
本次仅更新显示容量，不修改执行或排队并发规则。

原生编译及15项监视器/Ollama回归通过。使用6条演示任务渲染确认仅展示前5张，
未创建真实执行任务。新版已安装到 `~/Applications/OpenClaw Tasks.app` 并运行；
实际原生界面显示空闲、Ollama就绪和MCP已连接。MCP/Tunnel及项目任务未重启。

## 可拖动迷你卡片（2026-12-06）

展开状态点击右上角“−”或收起箭头，会缩为300点宽的小卡片；
显示执行数、排队数、近期完成数、当前项目的已完成/总步骤、异常提示，以及
Ollama服务状态和模型驻留内存。近期完成复用原有2分钟完成记录，不是累计统计。
状态过期时数量和内存显示“—”，不沿用旧数值；模型已加载不代表正在推理。
迷你卡片中的展开箭头返回最多5张完整任务卡片，“−”隐藏窗口，菜单栏可重新显示。

两种尺寸均可拖动图标或标题区域，并沿用位置记忆；展开/收起保持右上角锚点。
标题拖动直接根据鼠标事件的屏幕位置更新窗口，适用于不抢焦点的浮窗。
拖动区域避开展开、最小化和隐藏按钮。

原生编译及15项监视器/Ollama回归通过。忙碌、空闲、过期三种迷你预览
均为300×123点，已核查步骤进度、完成数量、模型内存及过期值隐藏。
实机完成展开/最小化切换、标题拖动及位置保存核验，新版已安装运行。
只重启本伴随浮窗，项目任务、MCP/Tunnel和Ollama均未重启。
`--preview-compact <snapshot.json> <output.png>` 可渲染相同迷你布局；
离屏渲染跳过不产生视觉内容的原生鼠标拖动层，避免ImageRenderer占位符。

### Monitor child recovery
The floating panel supervises only its own metadata bridge process. An unexpected exit, EOF, or 45 seconds without a valid status frame causes a single-child recovery with 1–60 second exponential backoff. Successful frames reset the backoff; intentional app quit cancels retry and watchdog timers. If a child has been asked to terminate but has not exited, no duplicate child is launched. None of these actions restarts the Gateway, cancels a project task, or loads/unloads an Ollama model. The UI continues to hide stale model readings instead of showing guessed zero.

2026-12-25 local acceptance: Swift build and 15 status/queue tests passed. Real disposable app process was launched, its exact metadata process received SIGTERM, a different child automatically appeared with one child maximum, remained live, and no child remained after intentional app exit. Existing installed companion and actual jobs were left untouched in that acceptance.
