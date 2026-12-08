import UIKit
import WebKit

final class ViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let webPort: Int
    private var initialShared: Bool
    private var webView: WKWebView!

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    init(webPort: Int, initialShared: Bool = false) {
        self.webPort = webPort
        self.initialShared = initialShared
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 9/255, green: 10/255, blue: 13/255, alpha: 1)

        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []

        webView = WKWebView(frame: .zero, configuration: cfg)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 9/255, green: 10/255, blue: 13/255, alpha: 1)
        webView.scrollView.backgroundColor = UIColor(red: 9/255, green: 10/255, blue: 13/255, alpha: 1)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        view.addSubview(webView)

        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: guide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])

        let urlStr = initialShared
            ? "http://127.0.0.1:\(webPort)/?tab=client&shared=1"
            : "http://127.0.0.1:\(webPort)/"
        if let url = URL(string: urlStr) {
            webView.load(URLRequest(url: url))
        }
    }

    func notifySharedQueueReady() {
        guard isViewLoaded else {
            initialShared = true
            return
        }
        DispatchQueue.main.async {
            if let cur = self.webView.url?.absoluteString, cur.hasPrefix("http://127.0.0.1") {
                self.webView.evaluateJavaScript("window.__onMatrixSharedIntent && window.__onMatrixSharedIntent();", completionHandler: nil)
            } else if let url = URL(string: "http://127.0.0.1:\(self.webPort)/?tab=client&shared=1") {
                self.webView.load(URLRequest(url: url))
            }
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        if let url = navigationAction.request.url {
            let abs = url.absoluteString
            if abs.hasPrefix("http://127.0.0.1") || abs.hasPrefix("http://localhost") ||
                abs.hasPrefix("http://192.168.") || abs.hasPrefix("http://10.") || abs.hasPrefix("http://172.") {
                decisionHandler(.allow)
                return
            }
            if abs.hasPrefix("http://") || abs.hasPrefix("https://") {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    // MARK: - WKDownloadDelegate

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let downloadsDir = NetworkUtils.documentsDir().appendingPathComponent("Downloads")
        try? FileManager.default.createDirectory(at: downloadsDir, withIntermediateDirectories: true)
        var dest = downloadsDir.appendingPathComponent(suggestedFilename)
        if FileManager.default.fileExists(atPath: dest.path) {
            let stem = dest.deletingPathExtension().lastPathComponent
            let ext = dest.pathExtension
            let ts = Int(Date().timeIntervalSince1970)
            let name = ext.isEmpty ? "\(stem)_\(ts)" : "\(stem)_\(ts).\(ext)"
            dest = downloadsDir.appendingPathComponent(name)
        }
        completionHandler(dest)
    }

    func downloadDidFinish(_ download: WKDownload) {
        DispatchQueue.main.async {
            let alert = UIAlertController(
                title: "Download Complete",
                message: "Saved to On My iPhone › MatrixWifi-Server&Client › Downloads",
                preferredStyle: .alert
            )
            alert.addAction(UIAlertAction(title: "OK", style: .default))
            self.present(alert, animated: true)
        }
    }

    // MARK: - WKUIDelegate

    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(.grant)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: "MatrixWifi-Server&Client", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: "MatrixWifi-Server&Client", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }
}
