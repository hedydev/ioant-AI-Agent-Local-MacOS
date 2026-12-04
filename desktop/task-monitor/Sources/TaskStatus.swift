import Foundation

struct MonitorTask: Decodable, Identifiable {
    let id: String
    let operationId: String
    let projectName: String?
    let kind: String
    let titleKey: String
    let title: String?
    let status: String
    let reason: String?
    let step: String?
    let script: String?
    let phaseKey: String?
    let startedAt: String?
    let finishedAt: String?
    let lastActivityAt: String?
    let completedSteps: Int
    let totalSteps: Int?
    let canStop: Bool?
    let canRecover: Bool?
    let stepStartedAt: String?
    let budgetSeconds: Double?
    let queuePosition: Int?
    var isRecoverable: Bool { status == "attention" && kind == "execution" && canRecover == true }
    var isStoppable: Bool { status == "running" && canStop == true }
}
struct MonitorOllama: Decodable {
    let state: String
    let modelCount: Int?
    let modelNames: [String]?
    let residentBytes: Double?
}
struct MonitorSnapshot: Decodable {
    let schemaVersion: Int
    let at: String
    let transport: String?
    let ollama: MonitorOllama?
    let tasks: [MonitorTask]?
    let counts: [String: Int]?
    let warnings: [String]?
    let error: String?
}
func statusDate(_ value: String?) -> Date? {
    guard let value else { return nil }
    let parser = ISO8601DateFormatter()
    parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return parser.date(from: value) ?? ISO8601DateFormatter().date(from: value)
}
func shortDuration(_ interval: TimeInterval) -> String {
    let seconds = max(0, Int(interval))
    if seconds < 60 { return "\(seconds)s" }
    if seconds < 3600 { return "\(seconds / 60)m \(seconds % 60)s" }
    return "\(seconds / 3600)h \(seconds / 60 % 60)m"
}

@MainActor final class TaskStatus: ObservableObject {
    @Published var snapshot: MonitorSnapshot?
    @Published var receivedAt: Date?
    @Published var connected = false
    @Published var failure = false
    @Published var stopping: String?
    @Published var actionMessage: String?
    private var process: Process?
    private var input: Pipe?
    private var output: Pipe?
    private var buffer = Data()
    private var generation = UUID()
    var onChange: (() -> Void)?

    func start() {
        stop()
        let runID = UUID(); generation = runID
        guard let repository = Bundle.main.object(forInfoDictionaryKey: "OpenClawRepositoryPath") as? String,
              let node = Bundle.main.object(forInfoDictionaryKey: "OpenClawNodePath") as? String,
              FileManager.default.isExecutableFile(atPath: node),
              FileManager.default.fileExists(atPath: repository + "/scripts/openclaw-task-monitor.mjs") else {
            failure = true; onChange?(); return
        }
        let child = Process(), stdout = Pipe(), stdin = Pipe()
        child.executableURL = URL(fileURLWithPath: node)
        child.arguments = [repository + "/scripts/openclaw-task-monitor.mjs"]
        child.currentDirectoryURL = URL(fileURLWithPath: repository)
        // Never inherit the desktop app's provider, tunnel or model credentials.
        child.environment = ["HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin:/opt/homebrew/bin", "LANG": "en_US.UTF-8"]
        child.standardOutput = stdout; child.standardInput = stdin
        child.standardError = FileHandle.nullDevice
        stdout.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            DispatchQueue.main.async {
                guard let self, self.generation == runID else { return }
                if data.isEmpty { return }
                self.consume(data)
            }
        }
        child.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self, self.generation == runID else { return }
                self.connected = false; self.failure = true; self.onChange?()
            }
        }
        process = child; output = stdout; input = stdin; buffer.removeAll()
        connected = false; failure = false
        do { try child.run() } catch { failure = true; onChange?() }
    }
    private func consume(_ data: Data) {
        buffer.append(data)
        if buffer.count > 262144 { buffer.removeAll(); failure = true; connected = false; onChange?(); return }
        while let newline = buffer.firstIndex(of: 10) {
            let line = buffer.prefix(upTo: newline)
            buffer.removeSubrange(...newline)
            guard let value = try? JSONDecoder().decode(MonitorSnapshot.self, from: line), value.schemaVersion == 1 else { continue }
            snapshot = value; receivedAt = Date(); connected = value.error == nil; failure = value.error != nil
            onChange?()
        }
    }
    func stop() {
        generation = UUID()
        output?.fileHandleForReading.readabilityHandler = nil
        try? input?.fileHandleForWriting.close()
        if let process, process.isRunning { process.terminate() }
        process = nil; input = nil; output = nil
        connected = false
    }
    var tasks: [MonitorTask] { snapshot?.tasks ?? [] }
    func stale(at now: Date) -> Bool {
        guard let at = receivedAt, let sampledAt = statusDate(snapshot?.at) else { return true }
        return now.timeIntervalSince(at) > 12 || now.timeIntervalSince(sampledAt) > 15
    }
}
