import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let appGroupId = "group.com.matrixwifi.serverclient"

    private let statusLabel: UILabel = {
        let lbl = UILabel()
        lbl.translatesAutoresizingMaskIntoConstraints = false
        lbl.textColor = UIColor(red: 244/255, green: 245/255, blue: 247/255, alpha: 1)
        lbl.font = UIFont.systemFont(ofSize: 16, weight: .semibold)
        lbl.textAlignment = .center
        lbl.numberOfLines = 3
        lbl.text = "Preparing shared files for MatrixWifi-Server&Client..."
        return lbl
    }()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 9/255, green: 10/255, blue: 13/255, alpha: 0.96)
        view.addSubview(statusLabel)
        NSLayoutConstraint.activate([
            statusLabel.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            statusLabel.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            statusLabel.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 24),
            statusLabel.trailingAnchor.constraint(lessThanOrEqualTo: view.trailingAnchor, constant: -24)
        ])

        stageSharedAttachments()
    }

    private func stageSharedAttachments() {
        guard let items = extensionContext?.inputItems as? [NSExtensionItem] else {
            finishExtension()
            return
        }

        let providers = items.compactMap { $0.attachments }.flatMap { $0 }
        guard !providers.isEmpty else {
            finishExtension()
            return
        }

        let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId)
            ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let inboxDir = container.appendingPathComponent("shared_inbox")
        try? FileManager.default.createDirectory(at: inboxDir, withIntermediateDirectories: true)
        if let existing = try? FileManager.default.contentsOfDirectory(at: inboxDir, includingPropertiesForKeys: nil) {
            for u in existing { try? FileManager.default.removeItem(at: u) }
        }

        let group = DispatchGroup()
        var stagedCount = 0
        let countLock = NSLock()

        for (index, provider) in providers.enumerated() {
            let typeId = provider.registeredTypeIdentifiers.first ?? UTType.data.identifier
            group.enter()
            provider.loadFileRepresentation(forTypeIdentifier: typeId) { tempUrl, _ in
                defer { group.leave() }
                guard let srcUrl = tempUrl else { return }

                let suggestedName = provider.suggestedName
                var fileName = srcUrl.lastPathComponent
                if let s = suggestedName, !s.isEmpty {
                    let ext = srcUrl.pathExtension
                    fileName = ext.isEmpty || s.contains(".") ? s : "\(s).\(ext)"
                }
                if fileName.isEmpty {
                    fileName = "shared_item_\(index + 1)"
                }

                var destUrl = inboxDir.appendingPathComponent(fileName)
                if FileManager.default.fileExists(atPath: destUrl.path) {
                    let stem = destUrl.deletingPathExtension().lastPathComponent
                    let ext = destUrl.pathExtension
                    let alt = ext.isEmpty ? "\(stem)_\(index + 1)" : "\(stem)_\(index + 1).\(ext)"
                    destUrl = inboxDir.appendingPathComponent(alt)
                }

                do {
                    try FileManager.default.copyItem(at: srcUrl, to: destUrl)
                    countLock.lock()
                    stagedCount += 1
                    countLock.unlock()
                } catch {}
            }
        }

        group.notify(queue: .main) { [weak self] in
            guard let self = self else { return }
            if stagedCount > 0 {
                self.statusLabel.text = "\(stagedCount) file(s) staged — opening MatrixWifi-Server&Client..."
                self.openMainApp()
            } else {
                self.statusLabel.text = "No readable items found."
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                    self.finishExtension()
                }
            }
        }
    }

    private func openMainApp() {
        guard let url = URL(string: "matrixwifi://share") else {
            finishExtension()
            return
        }
        var responder: UIResponder? = self
        let selector = sel_registerName("openURL:")
        while let current = responder {
            if current.responds(to: selector) {
                current.perform(selector, with: url)
                break
            }
            responder = current.next
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            self.finishExtension()
        }
    }

    private func finishExtension() {
        extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }
}
