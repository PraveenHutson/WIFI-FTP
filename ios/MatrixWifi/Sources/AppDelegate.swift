import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, NetServiceBrowserDelegate, NetServiceDelegate {
    var window: UIWindow?

    let ftpServer = FtpServer()
    lazy var webServer = WebServer(ftpServer: ftpServer)

    private var netService: NetService?
    private var browser: NetServiceBrowser?
    private var resolvingServices: [NetService] = []
    private var peersMap: [String: DiscoveredPeer] = [:]
    private var bgTask: UIBackgroundTaskIdentifier = .invalid
    private var launchedFromShareUrl = false

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        if let url = launchOptions?[.url] as? URL, url.scheme == "matrixwifi" {
            launchedFromShareUrl = true
        }

        webServer.onServerRunningChanged = { [weak self] isRunning, ftpPort in
            DispatchQueue.main.async {
                if isRunning {
                    self?.startBonjourAdvertise(ftpPort: ftpPort)
                    self?.beginBackgroundTransferTask()
                } else {
                    self?.stopBonjourAdvertise()
                    self?.endBackgroundTransferTask()
                }
            }
        }

        do {
            try webServer.start()
        } catch {
            NSLog("MatrixWifi WebServer failed to start: %@", error.localizedDescription)
        }

        startBonjourDiscovery()

        let win = UIWindow(frame: UIScreen.main.bounds)
        let vc = ViewController(webPort: webServer.port, initialShared: launchedFromShareUrl)
        win.rootViewController = vc
        win.backgroundColor = UIColor(red: 9/255, green: 10/255, blue: 13/255, alpha: 1)
        win.makeKeyAndVisible()
        self.window = win
        return true
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        if url.scheme == "matrixwifi" {
            if let vc = window?.rootViewController as? ViewController {
                vc.notifySharedQueueReady()
            }
            return true
        }
        return false
    }

    func applicationWillTerminate(_ application: UIApplication) {
        stopBonjourDiscovery()
        stopBonjourAdvertise()
        ftpServer.stop()
        webServer.stop()
    }

    // MARK: - Background Keep-Alive

    private func beginBackgroundTransferTask() {
        if bgTask != .invalid { return }
        bgTask = UIApplication.shared.beginBackgroundTask(withName: "MatrixWifiFtpServer") { [weak self] in
            self?.endBackgroundTransferTask()
        }
    }

    private func endBackgroundTransferTask() {
        if bgTask != .invalid {
            UIApplication.shared.endBackgroundTask(bgTask)
            bgTask = .invalid
        }
    }

    // MARK: - Bonjour (_matrixwifi._tcp.)

    private func startBonjourAdvertise(ftpPort: Int) {
        stopBonjourAdvertise()
        let serviceName = "MatrixWifi-\(UIDevice.current.name.prefix(16))"
        let service = NetService(domain: "local.", type: "_matrixwifi._tcp.", name: serviceName, port: Int32(ftpPort))
        service.publish()
        netService = service
    }

    private func stopBonjourAdvertise() {
        netService?.stop()
        netService = nil
    }

    private func startBonjourDiscovery() {
        let b = NetServiceBrowser()
        b.delegate = self
        b.searchForServices(ofType: "_matrixwifi._tcp.", inDomain: "local.")
        browser = b
    }

    private func stopBonjourDiscovery() {
        browser?.stop()
        browser = nil
        resolvingServices.removeAll()
        peersMap.removeAll()
    }

    func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        service.delegate = self
        resolvingServices.append(service)
        service.resolve(withTimeout: 5.0)
    }

    func netServiceBrowser(_ browser: NetServiceBrowser, didRemove service: NetService, moreComing: Bool) {
        peersMap.removeValue(forKey: service.name)
        webServer.updatePeers(Array(peersMap.values))
    }

    func netServiceDidResolveAddress(_ sender: NetService) {
        guard let addrs = sender.addresses else { return }
        let myIps = Set(NetworkUtils.getNetworkIps().map { $0.address })

        for data in addrs {
            var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            let res = data.withUnsafeBytes { ptr -> Int32 in
                guard let sa = ptr.bindMemory(to: sockaddr.self).baseAddress else { return -1 }
                guard sa.pointee.sa_family == UInt8(AF_INET) else { return -1 }
                return getnameinfo(sa, socklen_t(sa.pointee.sa_len), &hostname, socklen_t(hostname.count), nil, 0, NI_NUMERICHOST)
            }
            if res == 0 {
                let ip = String(cString: hostname)
                if !myIps.contains(ip) && ip != "127.0.0.1" {
                    peersMap[sender.name] = DiscoveredPeer(name: sender.name, host: ip, port: sender.port)
                    webServer.updatePeers(Array(peersMap.values))
                    break
                }
            }
        }
    }
}
