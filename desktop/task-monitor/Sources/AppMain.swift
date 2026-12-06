import AppKit
import SwiftUI

final class FloatingPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}
final class PanelHost: NSHostingView<TaskPanel> {
    override var mouseDownCanMoveWindow: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}
@MainActor final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    let model = TaskStatus()
    let language = Language()
    var panel: FloatingPanel!
    var host: PanelHost!
    var statusItem: NSStatusItem!
    var collapsed = UserDefaults.standard.bool(forKey: "collapsed")
    var positioning = false
    var observedAlerts = Set<String>()
    var healthTimer: Timer?
    var wasHealthy = false
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        panel = FloatingPanel(contentRect: NSRect(x: 0, y: 0, width: 360, height: 200), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.title = "OpenClaw Tasks"; panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = true
        panel.hidesOnDeactivate = false; panel.isMovableByWindowBackground = true
        panel.isReleasedWhenClosed = false; panel.delegate = self
        host = PanelHost(rootView: root()); panel.contentView = host
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.image = NSImage(systemSymbolName: "bolt.horizontal.circle", accessibilityDescription: language.text("app"))
        applyAppearance(); rebuildMenu()
        model.onChange = { [weak self] in self?.resize(); self?.updateBadge(); self?.checkAlerts() }
        if let saved = UserDefaults.standard.string(forKey: "panelFrame") {
            let rect = NSRectFromString(saved)
            if NSScreen.screens.contains(where: { $0.visibleFrame.intersects(rect) }) { panel.setFrame(rect, display: false) }
            else { moveToCorner() }
        } else { moveToCorner() }
        resize(); panel.orderFrontRegardless(); model.start()
        healthTimer = Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in
            DispatchQueue.main.async { self?.checkAlerts() }
        }
    }
    func root() -> TaskPanel {
        TaskPanel(model: model, language: language, collapsed: collapsed, collapse: { [weak self] in self?.toggleCollapse() }, hide: { [weak self] in self?.hidePanel() }, console: { [weak self] in self?.openConsole() }, stopTask: { [weak self] task in self?.requestStop(task) }, recoverTask: { [weak self] task in self?.requestRecovery(task) })
    }
    func resize() {
        host.rootView = root(); host.layoutSubtreeIfNeeded()
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.host.layoutSubtreeIfNeeded()
            let old = self.panel.frame
            let screen = NSScreen.screens.first(where: { $0.visibleFrame.intersects(old) })?.visibleFrame ?? NSScreen.main!.visibleFrame
            let height = min(900, screen.height - 24, max(66, self.host.fittingSize.height))
            let width: CGFloat = self.collapsed ? 300 : 360
            let y = max(screen.minY + 12, min(old.maxY, screen.maxY - 12) - height)
            self.positioning = true
            self.panel.setFrame(NSRect(x: min(max(old.maxX - width, screen.minX + 12), screen.maxX - width - 12), y: y, width: width, height: height), display: true)
            self.positioning = false
        }
    }
    func updateBadge() {
        let counts = model.snapshot?.counts ?? [:]
        let count = (counts["running"] ?? 0) + (counts["queued"] ?? 0)
        statusItem.button?.title = count > 0 ? " \(count)" : (counts["attention"] ?? 0) > 0 ? " !" : ""
        statusItem.button?.toolTip = language.text("app")
    }
    @objc func toggleCollapse() { collapsed.toggle(); UserDefaults.standard.set(collapsed, forKey: "collapsed"); resize() }
    @objc func showPanel() { panel.orderFrontRegardless() }
    @objc func hidePanel() { panel.orderOut(nil) }
    @objc func openConsole() { NSWorkspace.shared.open(URL(string: "http://127.0.0.1:18489/")!) }
    @objc func quit() { NSApp.terminate(nil) }
    @objc func moveToCorner() {
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        panel.setFrameOrigin(NSPoint(x: screen.maxX - panel.frame.width - 16, y: screen.maxY - panel.frame.height - 16))
    }
    @objc func chooseLanguage(_ sender: NSMenuItem) { language.code = sender.representedObject as? String ?? "zh"; rebuildMenu(); resize() }
    @objc func chooseTheme(_ sender: NSMenuItem) { UserDefaults.standard.set(sender.representedObject as? String ?? "system", forKey: "theme"); applyAppearance(); rebuildMenu() }
    func applyAppearance() {
        let choice = UserDefaults.standard.string(forKey: "theme") ?? "system"
        panel.appearance = choice == "dark" ? NSAppearance(named: .darkAqua) : choice == "light" ? NSAppearance(named: .aqua) : nil
    }
    func rebuildMenu() {
        let menu = NSMenu()
        func item(_ title: String, _ action: Selector) { let i = NSMenuItem(title: title, action: action, keyEquivalent: ""); i.target = self; menu.addItem(i) }
        item(language.text("show"), #selector(showPanel)); item(language.text("hide"), #selector(hidePanel)); item(language.text("reset"), #selector(moveToCorner))
        item(language.text("console"), #selector(openConsole)); menu.addItem(.separator())
        let locales = NSMenu(), languages = NSMenuItem(title: language.text("language"), action: nil, keyEquivalent: "")
        for (key, name) in [("zh", "简体中文"), ("en", "English")] { let i = NSMenuItem(title: name, action: #selector(chooseLanguage(_:)), keyEquivalent: ""); i.target = self; i.representedObject = key; i.state = language.code == key ? .on : .off; locales.addItem(i) }
        languages.submenu = locales; menu.addItem(languages)
        let themes = NSMenu(), theme = NSMenuItem(title: language.text("theme"), action: nil, keyEquivalent: "")
        for key in ["system", "light", "dark"] { let i = NSMenuItem(title: language.text(key), action: #selector(chooseTheme(_:)), keyEquivalent: ""); i.target = self; i.representedObject = key; i.state = (UserDefaults.standard.string(forKey: "theme") ?? "system") == key ? .on : .off; themes.addItem(i) }
        theme.submenu = themes; menu.addItem(theme)
        let auto = NSMenuItem(title: language.text("autoShow"), action: #selector(toggleAutoShow(_:)), keyEquivalent: ""); auto.target = self; auto.state = UserDefaults.standard.object(forKey: "autoShow") as? Bool != false ? .on : .off; menu.addItem(auto)
        menu.addItem(.separator()); item(language.text("quit"), #selector(quit)); statusItem.menu = menu
    }
    func checkAlerts() {
        let healthy = model.connected && !model.stale(at: Date())
        if healthy { wasHealthy = true }
        var keys = Set(model.tasks.filter { ["attention", "failed"].contains($0.status) }.map { $0.id + ":" + $0.status })
        if wasHealthy && !healthy { keys.insert("monitor:disconnected") }
        if healthy {
            for task in model.tasks where task.status == "running" {
                if let start = statusDate(task.startedAt), Date().timeIntervalSince(start) > 1800 { keys.insert(task.id + ":long") }
                if let last = statusDate(task.lastActivityAt), Date().timeIntervalSince(last) > 300 { keys.insert(task.id + ":quiet") }
                if let budget = task.budgetSeconds, let start = statusDate(task.stepStartedAt), Date().timeIntervalSince(start) > budget + 15 { keys.insert(task.id + ":deadline") }
            }
        }
        let fresh = keys.subtracting(observedAlerts)
        observedAlerts.formUnion(keys)
        if healthy { observedAlerts.remove("monitor:disconnected") }
        if !fresh.isEmpty && UserDefaults.standard.object(forKey: "autoShow") as? Bool != false {
            collapsed = false; resize(); showPanel()
        }
    }
    @objc func toggleAutoShow(_ sender: NSMenuItem) {
        UserDefaults.standard.set(!(UserDefaults.standard.object(forKey: "autoShow") as? Bool ?? true), forKey: "autoShow"); rebuildMenu()
    }
    func helper(_ args: [String], kind: MonitorHelper = .stop, completion: @escaping ([String: Any]) -> Void) {
        guard let repository = Bundle.main.object(forInfoDictionaryKey: "OpenClawRepositoryPath") as? String,
              let node = Bundle.main.object(forInfoDictionaryKey: "OpenClawNodePath") as? String else { completion([:]); return }
        DispatchQueue.global(qos: .userInitiated).async {
            let process = Process(), pipe = Pipe()
            process.executableURL = URL(fileURLWithPath: node)
            process.arguments = [repository + "/scripts/" + kind.filename] + args
            process.currentDirectoryURL = URL(fileURLWithPath: repository)
            process.environment = ["HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin:/opt/homebrew/bin", "LANG": "en_US.UTF-8"]
            process.standardOutput = pipe; process.standardError = FileHandle.nullDevice
            var result: [String: Any] = [:]
            do { try process.run(); let data = pipe.fileHandleForReading.readDataToEndOfFile(); process.waitUntilExit(); result = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:] } catch {}
            let reply = result
            DispatchQueue.main.async { completion(reply) }
        }
    }
    func requestStop(_ task: MonitorTask) {
        guard model.stopping == nil, task.isStoppable else { return }
        model.stopping = task.operationId; model.actionMessage = nil
        let project = task.id.split(separator: ":").dropFirst().first.map(String.init) ?? ""
        helper(["inspect", project, task.operationId]) { [weak self] preview in
            guard let self else { return }
            guard preview["canStop"] as? Bool == true, let digest = preview["reviewDigest"] as? String else {
                self.model.stopping = nil; self.model.actionMessage = "stopUnavailable"; self.resize(); return
            }
            let alert = NSAlert(); alert.alertStyle = .warning
            alert.messageText = self.language.text("stopConfirm")
            alert.informativeText = (task.projectName ?? "OpenClaw") + " · " + self.language.text("task." + task.titleKey) + "\n\n" + self.language.text("stopExplain")
            alert.addButton(withTitle: self.language.text("continue"))
            alert.addButton(withTitle: self.language.text("stopNow"))
            guard alert.runModal() == .alertSecondButtonReturn else { self.model.stopping = nil; return }
            self.helper(["stop", project, task.operationId, digest]) { [weak self] reply in
                guard let self else { return }
                self.model.stopping = nil
                self.model.actionMessage = reply["state"] as? String == "stopped" ? "stopDone" : reply["state"] as? String == "stopped_review_required" ? "stopReview" : "stopUnavailable"
                self.collapsed = false; self.resize(); self.showPanel()
            }
        }
    }
    func windowDidMove(_ notification: Notification) { if !positioning { UserDefaults.standard.set(NSStringFromRect(panel.frame), forKey: "panelFrame") } }
    func applicationWillTerminate(_ notification: Notification) { healthTimer?.invalidate(); model.stop() }
}
@main struct Main {
    @MainActor static func main() {
        let app = NSApplication.shared
        if CommandLine.arguments.count == 4, ["--preview", "--preview-compact"].contains(CommandLine.arguments[1]) {
            do {
                let model = TaskStatus(), language = Language()
                model.snapshot = try JSONDecoder().decode(MonitorSnapshot.self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[2])))
                model.connected = true; model.receivedAt = Date()
                let view = TaskPanel(model: model, language: language, collapsed: CommandLine.arguments[1] == "--preview-compact", collapse: {}, hide: {}, console: {}, stopTask: { _ in }, recoverTask: { _ in }, dragHandleEnabled: false)
                let renderer = ImageRenderer(content: view)
                renderer.scale = 2
                guard let image = renderer.nsImage, let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff), let png = bitmap.representation(using: .png, properties: [:]) else { throw CocoaError(.fileWriteUnknown) }
                try png.write(to: URL(fileURLWithPath: CommandLine.arguments[3]))
                print("Rendered owned task panel preview: \(image.size)")
            } catch { fputs("Task panel preview failed\n", stderr); exit(1) }
            return
        }
        let delegate = AppDelegate(); app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
}
