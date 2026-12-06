import Foundation

@MainActor final class Language: ObservableObject {
    @Published var code: String {
        didSet { UserDefaults.standard.set(code, forKey: "language") }
    }
    init() { code = UserDefaults.standard.string(forKey: "language") ?? "zh" }
    func text(_ key: String) -> String { (code == "en" ? Self.en : Self.zh)[key] ?? Self.en[key] ?? key }
    static let zh = [
        "minimize": "最小化为小卡片", "recentCompleted": "近期完成", "drag": "拖动此处移动浮窗",
        "recover": "检查并释放占用…", "recovering": "正在核查…", "recoverConfirm": "释放这个已中断任务的执行占用？", "recoverExplain": "重新核验原回执、代码和进程。只释放本任务的执行锁；保留原始回执与日志，不重跑任务，不认定测试成功，不关闭共享 Xcode 服务或模拟器。已经产生的影响仍需单独检查。", "recoverNow": "释放执行占用", "recoverKeep": "继续保留", "recoverDone": "已释放执行占用，原任务结果仍未确认", "recoverUnavailable": "暂不能安全释放，请在控制台查看原任务；仍有进程、代码已变化或核查已过期。",

        "ollamaUnknown": "状态待确认", "ollamaLoaded": "已加载模型", "ollamaReady": "就绪 · 无模型", "ollamaMemory": "模型内存", "ollamaScope": "Ollama 报告的模型驻留内存，不含全部进程开销；已加载不代表正在推理。状态过期时不展示旧数值。",
        "longTask": "任务已持续运行 30 分钟以上", "overBudget": "已超过本步骤时限，请检查或停止", "quietAlert": "已超过 5 分钟没有新日志", "step.full_regression": "运行完整回归检查",
        "stop": "停止任务…", "stopping": "正在停止…", "stopConfirm": "停止这个任务？", "stopExplain": "先尝试正常停止；3 秒后仍未退出时，强制结束能确认属于该任务的进程。已产生的文件或远端操作不会自动回滚。其他排队任务不会被取消。", "continue": "继续执行", "stopNow": "停止任务", "stopDone": "任务已停止，结果未确认", "stopReview": "进程已停止，执行状态仍需核查", "stopUnavailable": "现在无法安全停止；任务可能已结束、步骤已变化，或进程归属不明确。请打开控制台检查。", "notice": "任务提示", "autoShow": "异常时显示浮窗",
        "recentEnd": "结束记录保留 2 分钟，完整历史见控制台",
        "waitingElapsed": "已等待", "queuePosition": "项目排队位置", "preparing": "准备执行",
        "agentTimeout": "本地 Agent 调用超时，结果待核查",
        "app": "OpenClaw 任务", "idle": "当前没有任务在执行", "idleDetail": "有新任务时会自动出现在这里。",
        "connecting": "正在读取本机状态…", "offline": "任务监视器已断开", "stale": "状态暂未更新", "staleDetail": "上次状态已过期，暂时无法确认当前进展。",
        "retry": "重新连接", "console": "打开控制台", "hide": "隐藏浮窗", "show": "显示任务浮窗", "quit": "退出任务浮窗", "collapse": "收起", "expand": "展开",
        "running": "执行中", "queued": "排队中", "attention": "需要检查", "completed": "已完成", "failed": "执行未通过", "reviewed": "已恢复 · 结果未确认",
        "runningCount": "项任务正在执行", "queuedCount": "项排队", "attentionCount": "项需要检查", "more": "更多任务请在控制台查看",
        "elapsed": "已用时", "activity": "最近进展", "ago": "前更新", "noLog": "等待首条日志", "quiet": "暂无新日志，进程仍在运行", "steps": "步骤",
        "runnerExited": "执行进程已退出，等待安全核查", "retained": "执行状态待核查，请查看控制台", "receipt": "部分执行记录暂时无法读取",
        "transportReady": "MCP 已连接", "transportOffline": "MCP 未连接", "transportStale": "MCP 连接待确认", "local": "每 3 秒读取本机状态", "language": "语言", "theme": "外观", "system": "跟随系统", "light": "浅色", "dark": "深色", "reset": "移回右上角", "launchNote": "不影响正在执行的任务",
        "task.validate": "验证与构建", "task.build": "构建应用", "task.sync": "同步项目代码", "task.fetch": "获取远端更新", "task.computer": "本机 Agent 任务", "task.task": "项目任务",
        "phase.executing": "脚本正在执行", "phase.checks": "已收到检查结果", "phase.errors": "日志中出现错误，等待最终结果", "phase.compiling": "正在编译代码", "phase.building": "正在构建应用", "phase.testing": "正在运行测试", "phase.fetching": "正在获取代码", "phase.computer": "本机 Agent 正在处理",
        "step.verify_core_and_apple_builds": "验证核心代码与 Apple 平台构建", "step.activate_mac": "安装并启动 Mac 应用", "step.validate": "执行项目验证", "step.build": "编译与构建", "step.fetch": "获取远端代码", "step.fast_forward": "同步本地版本"
    ]
    static let en = [
        "minimize": "Minimize to card", "recentCompleted": "Recent done", "drag": "Drag here to move the window",
        "recover": "Check and release execution…", "recovering": "Checking…", "recoverConfirm": "Release this interrupted task's execution lease?", "recoverExplain": "Recheck the original receipt, source and processes. Release only this task's lease; preserve its receipt/logs. No task replay, success claim, shared Xcode service or simulator shutdown. Existing effects still need independent review.", "recoverNow": "Release execution", "recoverKeep": "Keep reserved", "recoverDone": "Execution released; original outcome remains unverified", "recoverUnavailable": "Cannot safely release. Processes remain, source changed or the review expired. Check the original task in the console.",

        "ollamaUnknown": "Unconfirmed", "ollamaLoaded": "Models loaded", "ollamaReady": "Ready · no model", "ollamaMemory": "Models", "ollamaScope": "Engine-reported loaded-model memory, excluding other process overhead. Loaded does not mean inference is running. Stale readings are hidden.",
        "longTask": "Task has been running for over 30 minutes", "overBudget": "Step deadline exceeded; check or stop", "quietAlert": "No new logs for over 5 minutes", "step.full_regression": "Run full regression checks",
        "stop": "Stop task…", "stopping": "Stopping…", "stopConfirm": "Stop this task?", "stopExplain": "First request a normal stop. After 3 seconds, force-quit only verified task processes. Existing files and remote effects will not be rolled back. Other queued tasks are not cancelled.", "continue": "Keep running", "stopNow": "Stop task", "stopDone": "Task stopped; outcome unverified", "stopReview": "Processes stopped; execution still needs review", "stopUnavailable": "Cannot safely stop now. The task may have ended, changed steps, or lack verified process identity. Check the console.", "notice": "Task update", "autoShow": "Show window on interruption",
        "recentEnd": "Shown for 2 minutes · full history in console",
        "waitingElapsed": "Waiting", "queuePosition": "Project queue position", "preparing": "Preparing to start",
        "agentTimeout": "Local Agent call timed out; outcome needs review",
        "app": "OpenClaw Tasks", "idle": "No tasks running", "idleDetail": "New tasks appear here automatically.",
        "connecting": "Reading local status…", "offline": "Task monitor disconnected", "stale": "Status is out of date", "staleDetail": "The last snapshot is stale. Current progress is unconfirmed.",
        "retry": "Reconnect", "console": "Open console", "hide": "Hide window", "show": "Show task window", "quit": "Quit task window", "collapse": "Collapse", "expand": "Expand",
        "running": "Running", "queued": "Queued", "attention": "Needs review", "completed": "Completed", "failed": "Checks failed", "reviewed": "Recovered · outcome unverified",
        "runningCount": "running", "queuedCount": "queued", "attentionCount": "need review", "more": "See more tasks in the console",
        "elapsed": "Elapsed", "activity": "Latest activity", "ago": "ago", "noLog": "Waiting for the first log", "quiet": "No new logs; process is still running", "steps": "Steps",
        "runnerExited": "Runner exited; safe review required", "retained": "Execution needs review in the console", "receipt": "Some task records could not be read",
        "transportReady": "MCP connected", "transportOffline": "MCP disconnected", "transportStale": "MCP connection unconfirmed", "local": "Local status · every 3 seconds", "language": "Language", "theme": "Appearance", "system": "System", "light": "Light", "dark": "Dark", "reset": "Move to top right", "launchNote": "Running tasks are unaffected",
        "task.validate": "Validate & build", "task.build": "Build application", "task.sync": "Sync project", "task.fetch": "Fetch updates", "task.computer": "Local Agent task", "task.task": "Project task",
        "phase.executing": "Executing script", "phase.checks": "Check results received", "phase.errors": "Errors in log; awaiting final result", "phase.compiling": "Compiling code", "phase.building": "Building application", "phase.testing": "Running tests", "phase.fetching": "Fetching code", "phase.computer": "Local Agent is working",
        "step.verify_core_and_apple_builds": "Core verification and Apple builds", "step.activate_mac": "Install and launch the Mac app", "step.validate": "Validate project", "step.build": "Compile and build", "step.fetch": "Fetch remote code", "step.fast_forward": "Sync local version"
    ]
    func step(_ value: String?) -> String? {
        guard let value else { return nil }
        return (code == "en" ? Self.en : Self.zh)["step." + value] ?? value.replacingOccurrences(of: "_", with: " ")
    }
}
