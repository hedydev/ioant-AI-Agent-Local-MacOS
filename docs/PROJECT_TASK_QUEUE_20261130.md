# 每项目固定执行队列：1 执行 + 2 排队

用户选择每项目最多接收3个固定执行任务，共用当前工作目录，按顺序执行。
不是3个同时构建或修改同一目录。不同项目仍可独立执行。本地AI/电脑Agent
继续使用独立的全局4名额/1执行通道，与固定脚本队列分别计数。

## 数据与执行契约

- 原有`active.lock`继续是唯一执行所有权；排队任务没有仓库执行权限。
- 私有项目执行目录下`queue/slot-{0,1,2}.json`保存3个名额，包含操作摘要、
  私有随机身份和顺序。MCP及UI只返回数量、操作编号、位置，不暴露名额凭据。
- 运行中的旧版任务算一个名额，不要求改写其原始回执、终止或重跑。
- 每个新操作有唯一worker声明；即使进程或MCP重启，也不以同一操作ID重放工作。
- 排队工作由短生命周期的detached固定runner等待，不安装新的持久服务，
  不调用模型、切换分支或创建额外工作目录。
- 最早的排队任务取得执行锁后才进入原有执行器。预期commit、分支、已提交
  入口脚本和执行权限仍在开始前重新验证；变更不匹配则明确阻止，不擅自同步。
- 第4个操作保留拒绝回执，reason=`project_execution_queue_full`。
  同ID重复提交只读取原结果，不会在以后空位出现时重放曾被拒绝的任务。
- 等待上限1小时，与每个脚本自己的运行时限分开。等待超时不执行源码，
  也不释放其他操作的执行锁。已过期的队首也不会因为拿得到锁就执行。
- 对已证明worker退出、仍为accepted/queued、无startedAt/执行步骤且身份匹配
  的操作，记录未执行源码的blocked结果并释放其自己的名额。无法证明未执行、
  已经running或不确定的任务继续保留保护，不能靠时间强行接管。

运行结束先释放自己的名额，再释放匹配的执行锁；中间中断会保留原锁供核查。
已结束且没有占用执行锁的遗留名额可安全清理，不影响后续任务。
恢复/停止原任务不会重放它，但其他已经授权的排队任务会在锁释放后依次开始。
停止确认因此明确说明：其他排队任务不会被取消。本版未加入排队任务的取消按钮。

## 显示与接口

`project_actions.repositoryQueue`与`capabilities.repositoryTasks.queue`
返回capacity=3、maxRunning=1、maxWaiting=2、waitTimeoutSeconds=3600。
`project_inspect.currentExecution.queue`及执行回执提供当前占用/等待位置。
工具输入参数不变，无需新增调用参数；已加载的MCP进程需要一次源代码重载。

浮窗显示运行与排队数量、排队位置及已等待时间。排队任务不能使用运行中的
强制停止操作。浮窗保持最多两张卡片，更多任务通过控制台查看。
控制台“排队中”也识别固定执行任务的queued阶段；更新后的服务可提供实时位置。

## 同次核查：Clip Agent超时

`clip_popup_language_ui_probe_20261130`是本地AI任务，不是固定脚本队列。
调用预算300秒，CLI外层约336.6秒后返回超时，exitCode=null。
原逻辑仅对整数exitCode检查底层会话，因此漏掉了这种超时路径。
独立查询证明原会话killed、hasActiveRun=false、activeRunIds=[]，runner61296退出。
已通过现有审计恢复释放原名额，MCP结果inferenceLaneHeld=false、
laneReconciliation=released，原inconclusive回执SHA保持
`feeb4efd04add6402ad131973b6cbc16c0d6e003ce5cc9328d7c35f80723e39b`。
不重跑检查，不将效果标为成功，不修改Clip源码、安装数据或配置。

新runner也会核查CLI超时的null-exit情形。为覆盖CLI退出后原生会话还需清理的
已观察延迟，最多检查3次，间隔10秒；仅查询原会话，不重做模型调用。
必须得到对应会话的终态、无活跃运行及有效时间证据才释放。无法确认仍保留锁。
浮窗展示回执里的超时原因，不用“runner退出”覆盖已知的超时原因。

## 验证和维护（Mac / bash）

```bash
cd /Users/ted/Documents/workspace/ioant-AI-Agent-Local-MacOS
bash scripts/dev-env.sh exec node --test test/repository-queue.test.mjs test/execution-status.test.mjs test/computer-job.test.mjs test/task-monitor.test.mjs
bash scripts/task-monitor.sh run
```

上述run只更新任务浮窗，不重启MCP/Gateway/Ollama，不取消项目任务。
MCP源代码通过原Console的内存密钥重载Tunnel即可；不读取或恢复密钥。
更完整的验证与运行时核对在本机私有报告中保存，Git仅包含代码、测试、文档和任务记录。

验证记录：74项队列/执行器/恢复定向检查和26项补充检查通过（包含重叠用例）。
全量低并发回归1463/1465通过；未修改的Stage2反馈恢复及端到端夹具失败，
未将全量描述为通过。原生客户端编译通过。

## 实际部署核对

源码提交`01bf0c2c9df4ebe76d2062fdcb8028ae319d3c7e`已推送，原Console内存密钥重载了Tunnel，
新Tunnel PID80125 / MCP PID80130。实际云端project_actions返回capacity3、
maxRunning1、maxWaiting2、waitTimeoutSeconds3600；当前idle、available3。
未用生产任务做排队试验；序列化/容量/不可重放通过真实私有文件的隔离测试验证。
更新后的原生应用已实际显示空闲且MCP连接正常。无Gateway、Ollama或Clip重启。
全量中失败的Stage2反馈恢复文件单独复测5/5通过，端到端夹具的既有失败仍保留；
没有将全量回归标成全部通过。
