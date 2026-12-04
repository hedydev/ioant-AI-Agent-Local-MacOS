import AppKit

enum MonitorHelper {
    case stop, recover
    var filename: String {
        switch self { case .stop: return "stop-openclaw-task.mjs"; case .recover: return "reconcile-openclaw-task.mjs" }
    }
}

extension AppDelegate {
    func requestRecovery(_ task: MonitorTask) {
        guard model.stopping == nil, task.isRecoverable else { return }
        model.stopping = task.operationId; model.actionMessage = nil
        let project = task.id.split(separator: ":").dropFirst().first.map(String.init) ?? ""
        helper(["inspect", project, task.operationId], kind: .recover) { [weak self] preview in
            guard let self else { return }
            guard preview["canRecover"] as? Bool == true, let digest = preview["reviewDigest"] as? String else {
                self.model.stopping = nil
                self.model.actionMessage = preview["state"] as? String == "resolved" ? "recoverDone" : "recoverUnavailable"
                self.resize(); return
            }
            let alert = NSAlert(); alert.alertStyle = .warning
            alert.messageText = self.language.text("recoverConfirm")
            alert.informativeText = (task.projectName ?? project) + " · " + task.operationId + "\n\n" + self.language.text("recoverExplain")
            alert.addButton(withTitle: self.language.text("recoverKeep"))
            alert.addButton(withTitle: self.language.text("recoverNow"))
            guard alert.runModal() == .alertSecondButtonReturn else { self.model.stopping = nil; return }
            self.helper(["resolve", project, task.operationId, digest], kind: .recover) { [weak self] reply in
                guard let self else { return }
                self.model.stopping = nil
                self.model.actionMessage = reply["state"] as? String == "resolved" && reply["lockReleased"] as? Bool == true ? "recoverDone" : "recoverUnavailable"
                self.collapsed = false; self.resize(); self.showPanel()
            }
        }
    }
}
