import AppKit
import SwiftUI

// An explicit title drag target works even where SwiftUI consumes background clicks.
private struct PanelDragHandle: NSViewRepresentable {
    final class DragView: NSView {
        private var initialMouse: NSPoint?
        private var initialOrigin: NSPoint?
        override var mouseDownCanMoveWindow: Bool { false }
        override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
        override func mouseDown(with event: NSEvent) {
            initialMouse = window?.convertPoint(toScreen: event.locationInWindow)
            initialOrigin = window?.frame.origin
        }
        override func mouseDragged(with event: NSEvent) {
            guard let window, let initialMouse, let initialOrigin else { return }
            let mouse = window.convertPoint(toScreen: event.locationInWindow)
            window.setFrameOrigin(NSPoint(x: initialOrigin.x + mouse.x - initialMouse.x,
                                          y: initialOrigin.y + mouse.y - initialMouse.y))
        }
        override func mouseUp(with event: NSEvent) { initialMouse = nil; initialOrigin = nil }
    }
    func makeNSView(context: Context) -> DragView { DragView() }
    func updateNSView(_ nsView: DragView, context: Context) {}
}

private enum Theme {
    static let accent = Color(nsColor: .systemPurple)
    static let muted = Color.secondary
    static let surface = Color(nsColor: .controlBackgroundColor)
    static func status(_ state: String) -> Color {
        switch state { case "running": return accent; case "completed": return .green; case "failed", "attention": return .orange; default: return .secondary }
    }
}
struct TaskPanel: View {
    @ObservedObject var model: TaskStatus
    @ObservedObject var language: Language
    let collapsed: Bool
    let collapse: () -> Void
    let hide: () -> Void
    let console: () -> Void
    let stopTask: (MonitorTask) -> Void
    let recoverTask: (MonitorTask) -> Void
    var dragHandleEnabled = true
    private let cardLimit = 5
    private func t(_ key: String) -> String { language.text(key) }
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let stale = model.stale(at: context.date)
            VStack(alignment: .leading, spacing: collapsed ? 10 : 14) {
                HStack(spacing: 10) {
                    Image(systemName: "bolt.horizontal.circle.fill").font(.system(size: collapsed ? 22 : 27)).foregroundStyle(Theme.accent)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(t("app")).font(.system(size: collapsed ? 12 : 13, weight: .semibold))
                        if !collapsed { Text(headline(stale)).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1) }
                    }
                    Spacer(minLength: 0)
                    Button(action: collapse) { Image(systemName: collapsed ? "chevron.down" : "chevron.up").frame(width: 22, height: 24) }.help(t(collapsed ? "expand" : "collapse")).accessibilityLabel(t(collapsed ? "expand" : "collapse"))
                    Button(action: collapsed ? hide : collapse) { Image(systemName: "minus").frame(width: 22, height: 24) }.help(t(collapsed ? "hide" : "minimize")).accessibilityLabel(t(collapsed ? "hide" : "minimize"))
                }.buttonStyle(.plain)
                if collapsed {
                    compactStatus(stale: stale)
                    ollamaStatus(stale: stale, compact: true)
                } else {
                    if let message = model.actionMessage { Text(t(message)).font(.system(size: 11)).foregroundStyle(.orange).fixedSize(horizontal: false, vertical: true) }
                    if !model.connected || stale {
                        HStack(alignment: .top, spacing: 10) {
                            Image(systemName: "wifi.exclamationmark").foregroundStyle(.orange)
                            VStack(alignment: .leading, spacing: 8) {
                                Text(t(model.failure ? "offline" : model.receivedAt == nil ? "connecting" : "stale")).font(.system(size: 13, weight: .medium))
                                if model.receivedAt != nil { Text(t("staleDetail")).font(.system(size: 11)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                                if model.failure { Button(t("retry")) { model.start() }.buttonStyle(.bordered).controlSize(.small) }
                            }
                            Spacer(minLength: 0)
                        }.padding(12).frame(maxWidth: .infinity, alignment: .leading).background(Theme.surface.opacity(0.65), in: RoundedRectangle(cornerRadius: 12))
                    } else if model.tasks.isEmpty && model.snapshot?.warnings?.isEmpty == false {
                        Label(t("receipt"), systemImage: "exclamationmark.triangle").font(.system(size: 12)).foregroundStyle(.orange).padding(.vertical, 12)
                    } else if model.tasks.isEmpty {
                        HStack(spacing: 12) {
                            Image(systemName: "checkmark.circle").font(.system(size: 25)).foregroundStyle(.green)
                            VStack(alignment: .leading, spacing: 5) {
                                Text(t("idle")).font(.system(size: 13, weight: .medium))
                                Text(t("idleDetail")).font(.system(size: 11)).foregroundStyle(.secondary)
                            }
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 12)
                    } else {
                        ForEach(Array(model.tasks.prefix(cardLimit))) { task in taskCard(task, now: context.date) }
                        if model.tasks.count > cardLimit { Text("+\(model.tasks.count - cardLimit) · " + t("more")).font(.system(size: 10)).foregroundStyle(.secondary) }
                    }
                    if model.snapshot?.warnings?.isEmpty == false {
                        Label(t("receipt"), systemImage: "exclamationmark.triangle").font(.system(size: 10)).foregroundStyle(.orange)
                    }
                    ollamaStatus(stale: stale)
                    Divider().opacity(0.55)
                    HStack {
                        Circle().fill(transportColor).frame(width: 5, height: 5)
                        Text(t(transportKey)).font(.system(size: 10)).foregroundStyle(.secondary)
                        Spacer()
                        Button(action: console) { Label(t("console"), systemImage: "arrow.up.right").font(.system(size: 10, weight: .medium)) }.buttonStyle(.plain).foregroundStyle(Theme.accent)
                    }
                }
            }
            .padding(collapsed ? 12 : 16).frame(width: collapsed ? 300 : 360, alignment: .topLeading)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.primary.opacity(0.10), lineWidth: 1))
            .overlay(alignment: .topLeading) {
                if dragHandleEnabled {
                    PanelDragHandle().frame(width: collapsed ? 200 : 248, height: collapsed ? 34 : 54)
                        .padding(.leading, 10).padding(.top, 8).help(t("drag"))
                        .accessibilityHidden(true)
                }
            }
        }
    }
    private func compactStatus(stale: Bool) -> some View {
        let current = model.connected && !stale
        let counts = model.snapshot?.counts ?? [:]
        let completed = model.tasks.filter { $0.status == "completed" }.count
        let running = model.tasks.first { $0.status == "running" }
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 0) {
                compactCount("running", value: current ? String(counts["running"] ?? 0) : "—", color: Theme.accent)
                Spacer(minLength: 6)
                compactCount("queued", value: current ? String(counts["queued"] ?? 0) : "—", color: .secondary)
                Spacer(minLength: 6)
                compactCount("recentCompleted", value: current ? String(completed) : "—", color: .green)
            }.help(t("recentEnd"))
            HStack(spacing: 6) {
                Circle().fill(current ? transportColor : .orange).frame(width: 5, height: 5)
                if !current {
                    Text(t(model.failure ? "offline" : "stale")).foregroundStyle(.orange)
                } else if (counts["attention"] ?? 0) > 0 || model.tasks.contains(where: { $0.status == "failed" }) || model.snapshot?.warnings?.isEmpty == false {
                    Text(t("attention")).foregroundStyle(.orange)
                } else if let running {
                    Text(running.projectName ?? t("running")).lineLimit(1)
                    Spacer(minLength: 4)
                    if let total = running.totalSteps { Text("\(running.completedSteps)/\(total) " + t("steps")).monospacedDigit() }
                    else { Text(t("running")) }
                } else {
                    Text(t((counts["queued"] ?? 0) > 0 ? "queued" : "idle"))
                }
            }.font(.system(size: 10)).foregroundStyle(.secondary)
        }
    }
    private func compactCount(_ key: String, value: String, color: Color) -> some View {
        HStack(spacing: 5) {
            Text(value).font(.system(size: 15, weight: .semibold)).monospacedDigit().foregroundStyle(color)
            Text(t(key)).font(.system(size: 10)).foregroundStyle(.secondary)
        }
    }
    private func ollamaStatus(stale: Bool, compact: Bool = false) -> some View {
        let engine = model.snapshot?.ollama
        let available = !stale && model.connected && engine?.state != "unavailable" && engine != nil
        let key = !available ? "ollamaUnknown" : engine?.state == "loaded" ? "ollamaLoaded" : "ollamaReady"
        let memory = available ? engine?.residentBytes : nil
        let memoryText = memory.map { String(format: "%.1f GiB", $0 / 1_073_741_824) } ?? "—"
        let names = engine?.modelNames?.joined(separator: ", ") ?? ""
        return VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 6) {
                Circle().fill(available ? Color.green : Color.orange).frame(width: 5, height: 5)
                Text("Ollama · " + t(key)).lineLimit(1)
                Spacer(minLength: 4)
                Text((compact ? "" : t("ollamaMemory") + " ") + memoryText).monospacedDigit()
            }
            if !compact && available && !names.isEmpty {
                Text(names).lineLimit(1).truncationMode(.middle).help(names)
            }
        }
        .font(.system(size: 10)).foregroundStyle(.secondary)
        .help(t("ollamaScope"))
    }
    private var transportKey: String {
        switch model.snapshot?.transport { case "ready": return "transportReady"; case "stale", "degraded", "starting": return "transportStale"; default: return "transportOffline" }
    }
    private var transportColor: Color { model.snapshot?.transport == "ready" ? .green : .orange }
    private func headline(_ stale: Bool) -> String {
        if !model.connected { return t(model.failure ? "offline" : "connecting") }
        if stale { return t("stale") }
        let counts = model.snapshot?.counts ?? [:]
        var parts: [String] = []
        for (key, label) in [("running", "runningCount"), ("queued", "queuedCount"), ("attention", "attentionCount")] {
            if let n = counts[key], n > 0 { parts.append("\(n) " + t(label)) }
        }
        return parts.isEmpty ? t("local") : parts.joined(separator: " · ")
    }
    private func taskCard(_ task: MonitorTask, now: Date) -> some View {
        let color = Theme.status(task.status)
        let isLive = task.status == "running"
        let elapsedEnd = isLive || task.status == "queued" ? now : statusDate(task.finishedAt ?? task.lastActivityAt) ?? now
        let elapsed = statusDate(task.startedAt).map { shortDuration(elapsedEnd.timeIntervalSince($0)) }
        let quiet = statusDate(task.lastActivityAt).map { now.timeIntervalSince($0) } ?? 0
        return VStack(alignment: .leading, spacing: 9) {
            HStack(alignment: .firstTextBaseline) {
                Text(task.projectName ?? "OpenClaw").font(.system(size: 13, weight: .semibold)).lineLimit(1)
                Spacer()
                HStack(spacing: 5) {
                    if isLive { Circle().fill(color).frame(width: 5, height: 5) }
                    Text(t(task.status)).font(.system(size: 10, weight: .medium))
                }.foregroundStyle(color)
            }
            Text(task.title ?? t("task." + task.titleKey)).font(.system(size: 12, weight: .medium)).lineLimit(2).fixedSize(horizontal: false, vertical: true)
            if task.status == "queued", let position = task.queuePosition {
                Text(position > 0 ? t("queuePosition") + " \(position)" : t("preparing")).font(.system(size: 11)).foregroundStyle(.secondary)
            } else if task.status == "attention" {
                Label(t(["agent_cli_timeout", "agent_run_timeout"].contains(task.reason ?? "") ? "agentTimeout" : task.reason == "project_runner_exited" ? "runnerExited" : "retained"), systemImage: "exclamationmark.triangle").font(.system(size: 11)).foregroundStyle(.orange).lineLimit(2)
            } else if let step = language.step(task.step) {
                Text(step).font(.system(size: 11)).foregroundStyle(.secondary).lineLimit(1)
            }
            HStack(spacing: 8) {
                if let elapsed { Text(t(task.status == "queued" ? "waitingElapsed" : "elapsed") + " " + elapsed).monospacedDigit() }
                Spacer(minLength: 0)
                if let total = task.totalSteps { Text("\(task.completedSteps)/\(total) " + t("steps")) }
                else if task.completedSteps > 0 { Text("\(task.completedSteps) ✓") }
            }.font(.system(size: 10)).foregroundStyle(.secondary)
            if isLive {
                if let budget = task.budgetSeconds, let start = statusDate(task.stepStartedAt), now.timeIntervalSince(start) > budget + 15 {
                    Text(t("overBudget")).font(.system(size: 10)).foregroundStyle(.orange)
                } else if let start = statusDate(task.startedAt), now.timeIntervalSince(start) > 1800 {
                    Text(t("longTask")).font(.system(size: 10)).foregroundStyle(.orange)
                }
                if quiet > 300 { Text(t("quietAlert")).font(.system(size: 10)).foregroundStyle(.orange) }
                HStack(alignment: .top, spacing: 5) {
                    Circle().fill(color.opacity(0.7)).frame(width: 4, height: 4).padding(.top, 4)
                    Text(t(quiet > 90 ? "quiet" : "phase." + (task.phaseKey ?? "executing"))).font(.system(size: 10)).foregroundStyle(.secondary).lineLimit(2)
                    Spacer(minLength: 0)
                    if task.lastActivityAt != nil { Text(shortDuration(quiet) + " " + t("ago")).font(.system(size: 9)).foregroundStyle(.tertiary).monospacedDigit() }
                }
            }
            if ["completed", "failed", "reviewed"].contains(task.status) {
                Text(t("recentEnd")).font(.system(size: 9)).foregroundStyle(.secondary)
            }
            if task.isRecoverable {
                Button(model.stopping == task.operationId ? t("recovering") : t("recover")) { recoverTask(task) }
                    .font(.system(size: 10, weight: .medium)).foregroundStyle(Theme.accent).buttonStyle(.plain)
                    .disabled(model.stopping != nil)
            }
            if task.isStoppable {
                Button(model.stopping == task.operationId ? t("stopping") : t("stop")) { stopTask(task) }
                    .font(.system(size: 10, weight: .medium)).foregroundStyle(.orange).buttonStyle(.plain)
                    .disabled(model.stopping != nil)
            }
        }.padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface.opacity(0.62), in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(color.opacity(0.13), lineWidth: 1))
            .accessibilityElement(children: .contain)
    }
}
