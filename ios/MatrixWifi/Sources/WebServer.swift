import Foundation
import Darwin
import CryptoKit
import CoreImage
import UIKit
import AVFoundation

final class WebServer: NSObject, FtpServerDelegate {
    let ftpServer: FtpServer
    let ftpClient = FtpClientManager()
    private(set) var port: Int = 8080

    private let serverQueue = DispatchQueue(label: "com.matrixwifi.webserver", qos: .userInitiated)
    private let stateLock = NSLock()
    private var running = false
    private var listenFd: Int32 = -1
    private var sseFds: [Int32] = []
    private var recentLogs: [[String: Any]] = []
    private var discoveredPeers: [DiscoveredPeer] = []
    private var clipboardItems: [[String: Any]] = []

    var onServerRunningChanged: ((Bool, Int) -> Void)?

    init(ftpServer: FtpServer) {
        self.ftpServer = ftpServer
        super.init()
        self.ftpServer.delegate = self
    }

    func updatePeers(_ peers: [DiscoveredPeer]) {
        stateLock.lock()
        discoveredPeers = peers
        stateLock.unlock()
    }

    func start(preferredPorts: [Int] = [8080, 8081, 8082, 8083, 8088, 0]) throws {
        if running { return }

        var boundFd: Int32 = -1
        var boundPort = 8080
        var lastErrCode: Int32 = EADDRINUSE

        for candidate in preferredPorts {
            let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
            guard fd >= 0 else { continue }

            var yes: Int32 = 1
            setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
            setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

            var addr = sockaddr_in()
            addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
            addr.sin_family = sa_family_t(AF_INET)
            addr.sin_port = candidate > 0 ? in_port_t(candidate).bigEndian : 0
            addr.sin_addr = in_addr(s_addr: UInt32(0))

            let res = withUnsafePointer(to: &addr) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                    Darwin.bind(fd, saPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
                }
            }
            if res == 0 && Darwin.listen(fd, 32) == 0 {
                var actualAddr = sockaddr_in()
                var len = socklen_t(MemoryLayout<sockaddr_in>.size)
                _ = withUnsafeMutablePointer(to: &actualAddr) {
                    $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                        Darwin.getsockname(fd, saPtr, &len)
                    }
                }
                boundFd = fd
                boundPort = Int(UInt16(bigEndian: actualAddr.sin_port))
                break
            } else {
                lastErrCode = errno
                Darwin.close(fd)
            }
        }

        guard boundFd >= 0 else {
            throw NSError(domain: "WebServer", code: Int(lastErrCode), userInfo: [NSLocalizedDescriptionKey: "Unable to bind HTTP port"])
        }

        stateLock.lock()
        listenFd = boundFd
        port = boundPort
        running = true
        stateLock.unlock()

        serverQueue.async { [weak self] in
            self?.acceptLoop(listenFd: boundFd)
        }
    }

    func stop() {
        stateLock.lock()
        running = false
        let fd = listenFd
        listenFd = -1
        let activeSse = sseFds
        sseFds.removeAll()
        stateLock.unlock()

        for s in activeSse {
            Darwin.shutdown(s, SHUT_RDWR)
            Darwin.close(s)
        }
        if fd >= 0 {
            Darwin.shutdown(fd, SHUT_RDWR)
            Darwin.close(fd)
        }
    }

    // MARK: - FtpServerDelegate

    func ftpServerDidStart(port: Int) {
        onServerRunningChanged?(true, port)
        broadcastSse(event: "status", payload: ["running": true, "port": port])
    }

    func ftpServerDidStop() {
        onServerRunningChanged?(false, ftpServer.port)
        broadcastSse(event: "status", payload: ["running": false])
    }

    func ftpServerDidLog(direction: String, clientId: Int, code: String, message: String) {
        let df = DateFormatter()
        df.dateFormat = "HH:mm:ss"
        let entry: [String: Any] = [
            "timestamp": df.string(from: Date()),
            "direction": direction,
            "clientId": clientId,
            "code": code,
            "message": message
        ]
        stateLock.lock()
        recentLogs.append(entry)
        if recentLogs.count > 120 { recentLogs.removeFirst() }
        stateLock.unlock()
        broadcastSse(event: "log", payload: entry)
    }

    func ftpServerClientsDidChange() {
        broadcastSse(event: "client:connected", payload: [:])
    }

    func ftpServerStatsDidChange(uploaded: Int64, downloaded: Int64) {
        broadcastSse(event: "stats", payload: ["uploaded": uploaded, "downloaded": downloaded])
    }

    private func broadcastSse(event: String, payload: [String: Any]) {
        guard let jsonData = try? JSONSerialization.data(withJSONObject: payload),
              let jsonStr = String(data: jsonData, encoding: .utf8) else { return }
        let msg = Data("event: \(event)\ndata: \(jsonStr)\n\n".utf8)

        stateLock.lock()
        let targets = sseFds
        stateLock.unlock()

        for fd in targets {
            if !sendAll(fd: fd, data: msg) {
                removeSse(fd: fd)
            }
        }
    }

    private func removeSse(fd: Int32) {
        stateLock.lock()
        sseFds.removeAll { $0 == fd }
        stateLock.unlock()
        Darwin.close(fd)
    }

    private func acceptLoop(listenFd: Int32) {
        while running {
            var addr = sockaddr_in()
            var len = socklen_t(MemoryLayout<sockaddr_in>.size)
            let clientFd = withUnsafeMutablePointer(to: &addr) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                    Darwin.accept(listenFd, saPtr, &len)
                }
            }
            if clientFd < 0 { break }

            var yes: Int32 = 1
            setsockopt(clientFd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

            var ipBuf = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
            var sinAddr = addr.sin_addr
            inet_ntop(AF_INET, &sinAddr, &ipBuf, socklen_t(INET_ADDRSTRLEN))
            let remoteIp = String(cString: ipBuf)

            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                self?.handleHttpConnection(fd: clientFd, remoteIp: remoteIp)
            }
        }
    }

    private func handleHttpConnection(fd: Int32, remoteIp: String) {
        var keepOpen = false
        defer {
            if !keepOpen {
                Darwin.close(fd)
            }
        }

        var buffer = Data()
        var chunk = [UInt8](repeating: 0, count: 8192)
        let headerSep = Data("\r\n\r\n".utf8)
        var headerEndRange: Range<Data.Index>?

        while buffer.count < 131072 {
            if let r = buffer.range(of: headerSep) {
                headerEndRange = r
                break
            }
            let n = Darwin.recv(fd, &chunk, chunk.count, 0)
            if n <= 0 { return }
            buffer.append(contentsOf: chunk[0..<n])
        }

        guard let hdrRange = headerEndRange else { return }
        let headerData = buffer.subdata(in: 0..<hdrRange.lowerBound)
        let preBodyData = buffer.subdata(in: hdrRange.upperBound..<buffer.count)

        guard let headerString = String(data: headerData, encoding: .utf8) else { return }
        let lines = headerString.components(separatedBy: "\r\n")
        guard let requestLine = lines.first else { return }
        let reqParts = requestLine.split(separator: " ")
        guard reqParts.count >= 2 else { return }

        let method = String(reqParts[0]).uppercased()
        let rawTarget = String(reqParts[1])

        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            if let idx = line.firstIndex(of: ":") {
                let k = line[..<idx].trimmingCharacters(in: .whitespaces).lowercased()
                let v = line[line.index(after: idx)...].trimmingCharacters(in: .whitespaces)
                headers[k] = v
            }
        }

        if method == "OPTIONS" {
            sendResponse(fd: fd, status: 204, reason: "No Content", mime: "text/plain", body: Data())
            return
        }

        let comps = URLComponents(string: "http://localhost\(rawTarget)")
        let pathname = comps?.path ?? "/"
        var params: [String: String] = [:]
        comps?.queryItems?.forEach { params[$0.name] = $0.value ?? "" }

        let contentLen = Int64(headers["content-length"] ?? "0") ?? 0

        func readFullBody() -> Data {
            var body = Data(preBodyData)
            var remaining = Int(contentLen) - body.count
            var b = [UInt8](repeating: 0, count: 16384)
            while remaining > 0 {
                let n = Darwin.recv(fd, &b, min(b.count, remaining), 0)
                if n <= 0 { break }
                body.append(contentsOf: b[0..<n])
                remaining -= n
            }
            return body
        }

        func readJsonBody() -> [String: Any] {
            let data = readFullBody()
            return (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
        }

        if pathname == "/api/login" && method == "POST" {
            let body = readJsonBody()
            let u = (body["user"] as? String ?? "").trimmingCharacters(in: .whitespaces)
            let pw = body["password"] as? String ?? ""
            if u.caseInsensitiveCompare(ftpServer.username.trimmingCharacters(in: .whitespaces)) == .orderedSame && pw == ftpServer.password {
                let token = authToken()
                sendJson(fd: fd, status: 200, json: ["success": true, "token": token], extraHeaders: [
                    "Set-Cookie: matrix_token=\(token); Path=/; SameSite=Lax"
                ])
            } else {
                sendJson(fd: fd, status: 401, json: ["success": false, "error": "Invalid username or password"])
            }
            return
        }

        if pathname == "/api/logout" && method == "POST" {
            sendJson(fd: fd, status: 200, json: ["success": true], extraHeaders: [
                "Set-Cookie: matrix_token=; Path=/; Max-Age=0; SameSite=Lax"
            ])
            return
        }

        if pathname == "/api/status" && method == "GET" {
            sendJson(fd: fd, status: 200, json: buildStatusJson(remoteIp: remoteIp, headers: headers, params: params))
            return
        }

        if pathname.hasPrefix("/api/") && !isAuthorized(remoteIp: remoteIp, headers: headers, params: params) {
            sendJson(fd: fd, status: 401, json: ["error": "Authentication required", "authRequired": true])
            return
        }

        if pathname == "/api/events" {
            let hdr = (
                "HTTP/1.1 200 OK\r\n" +
                "Content-Type: text/event-stream\r\n" +
                "Cache-Control: no-cache\r\n" +
                "Connection: keep-alive\r\n" +
                "Access-Control-Allow-Origin: *\r\n\r\n: connected\n\n"
            )
            if sendAll(fd: fd, data: Data(hdr.utf8)) {
                stateLock.lock()
                sseFds.append(fd)
                stateLock.unlock()
                keepOpen = true
            }
            return
        }

        if pathname == "/api/logs" && method == "GET" {
            stateLock.lock()
            let logs = recentLogs
            stateLock.unlock()
            sendJson(fd: fd, status: 200, json: ["logs": logs])
            return
        }

        if pathname == "/api/shared-queue" {
            let inbox = NetworkUtils.sharedInboxDir()
            if method == "DELETE" {
                let items = (try? FileManager.default.contentsOfDirectory(at: inbox, includingPropertiesForKeys: nil)) ?? []
                for u in items { try? FileManager.default.removeItem(at: u) }
                sendJson(fd: fd, status: 200, json: ["success": true])
            } else {
                let items = fileEntries(in: inbox.path)
                sendJson(fd: fd, status: 200, json: [
                    "dir": inbox.path,
                    "count": items.count,
                    "files": items
                ])
            }
            return
        }

        if pathname == "/api/peers" && method == "GET" {
            stateLock.lock()
            let peers = discoveredPeers
            stateLock.unlock()
            let list = peers.map { p -> [String: Any] in
                [
                    "name": p.name,
                    "host": p.host,
                    "port": p.port,
                    "webUrl": "http://\(p.host):8080",
                    "ftpUrl": "ftp://\(p.host):\(p.port)"
                ]
            }
            sendJson(fd: fd, status: 200, json: ["peers": list])
            return
        }

        if pathname == "/api/clipboard" {
            if method == "GET" {
                stateLock.lock()
                let items = clipboardItems
                stateLock.unlock()
                var resp: [String: Any] = ["items": items]
                if let latest = items.first { resp["latest"] = latest }
                sendJson(fd: fd, status: 200, json: resp)
            } else if method == "POST" {
                let body = readJsonBody()
                let text = (body["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if text.isEmpty {
                    sendJson(fd: fd, status: 400, json: ["error": "Text cannot be empty"])
                    return
                }
                let safeText = String(text.prefix(65536))
                let isLocal = (remoteIp == "127.0.0.1" || remoteIp == "::1" || remoteIp.hasSuffix("127.0.0.1"))
                let senderRaw = (body["sender"] as? String) ?? (isLocal ? "Host" : remoteIp)
                let fmt = DateFormatter()
                fmt.dateFormat = "HH:mm"
                let item: [String: Any] = [
                    "id": String(UUID().uuidString.prefix(12)),
                    "text": safeText,
                    "sender": String(senderRaw.prefix(48)),
                    "timestamp": fmt.string(from: Date())
                ]
                stateLock.lock()
                var next: [[String: Any]] = [item]
                for existing in clipboardItems {
                    if (existing["text"] as? String) != safeText && next.count < 15 {
                        next.append(existing)
                    }
                }
                clipboardItems = next
                let itemsSnapshot = clipboardItems
                stateLock.unlock()
                broadcastSse(event: "clipboard", payload: ["item": item, "items": itemsSnapshot])
                sendJson(fd: fd, status: 200, json: ["success": true, "item": item, "items": itemsSnapshot])
            } else if method == "DELETE" {
                stateLock.lock()
                clipboardItems = []
                stateLock.unlock()
                broadcastSse(event: "clipboard", payload: ["items": [[String: Any]]()])
                sendJson(fd: fd, status: 200, json: ["success": true, "items": [[String: Any]]()])
            }
            return
        }

        if pathname == "/api/diagnose" && method == "GET" {
            sendJson(fd: fd, status: 200, json: buildDiagnosticsJson())
            return
        }

        if pathname == "/api/qr.svg" && method == "GET" {
            let text = params["text"] ?? "http://\(NetworkUtils.getPrimaryIp()):\(port)"
            let svg = generateQrSvg(text: text)
            sendResponse(fd: fd, status: 200, reason: "OK", mime: "image/svg+xml", body: Data(svg.utf8))
            return
        }

        if pathname == "/api/start" && method == "POST" {
            do {
                try ftpServer.start()
                sendJson(fd: fd, status: 200, json: ["success": true, "status": buildStatusJson(remoteIp: remoteIp, headers: headers, params: params)])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }
            return
        }

        if pathname == "/api/stop" && method == "POST" {
            ftpServer.stop()
            sendJson(fd: fd, status: 200, json: ["success": true, "status": buildStatusJson(remoteIp: remoteIp, headers: headers, params: params)])
            return
        }

        if pathname == "/api/config" && method == "POST" {
            let cfg = readJsonBody()
            let newPort = (cfg["port"] as? Int) ?? ftpServer.port
            let portChanged = newPort != ftpServer.port
            let wasRunning = ftpServer.isRunning()
            if portChanged && wasRunning { ftpServer.stop() }
            if cfg["port"] != nil { ftpServer.port = newPort }
            if let r = cfg["rootDir"] as? String, !r.isEmpty { ftpServer.rootDir = r }
            if let u = cfg["user"] as? String { ftpServer.username = u }
            if let pw = cfg["password"] as? String, !pw.isEmpty, pw != "••••••••" { ftpServer.password = pw }
            if let anon = cfg["anonymous"] as? Bool { ftpServer.allowAnonymous = anon }
            if let ro = cfg["readOnly"] as? Bool { ftpServer.readOnly = ro }
            if portChanged && wasRunning { try? ftpServer.start() }
            sendJson(fd: fd, status: 200, json: ["success": true, "status": buildStatusJson(remoteIp: remoteIp, headers: headers, params: params)])
            return
        }

        if pathname == "/api/set-ftp-root" && method == "POST" {
            let body = readJsonBody()
            let dir = body["rootDir"] as? String ?? ""
            var isDir: ObjCBool = false
            if !dir.isEmpty && FileManager.default.fileExists(atPath: dir, isDirectory: &isDir) && isDir.boolValue {
                ftpServer.rootDir = dir
                sendJson(fd: fd, status: 200, json: ["success": true, "rootDir": dir])
            } else {
                sendJson(fd: fd, status: 400, json: ["error": "Folder does not exist"])
            }
            return
        }

        if pathname == "/api/drives" && method == "GET" {
            sendJson(fd: fd, status: 200, json: [
                "drives": drivesJson(),
                "shortcuts": shortcutsJson(),
                "ftpRoot": ftpServer.rootDir
            ])
            return
        }

        if pathname == "/api/files" && method == "GET" {
            let target = params["path"] ?? ""
            let vols = NetworkUtils.getStorageVolumes()
            let shortcuts = shortcutsJson()

            if target.isEmpty || target == "DRIVES" || target == "/" {
                let items = vols.map { v -> [String: Any] in
                    [
                        "name": v.name,
                        "isDirectory": true,
                        "isDrive": true,
                        "size": 0,
                        "mtime": Int64(Date().timeIntervalSince1970 * 1000),
                        "path": v.path
                    ]
                }
                sendJson(fd: fd, status: 200, json: [
                    "currentDir": "DRIVES",
                    "parentDir": NSNull(),
                    "isDrivesView": true,
                    "files": items,
                    "drives": drivesJson(),
                    "shortcuts": shortcuts,
                    "ftpRoot": ftpServer.rootDir
                ])
            } else {
                var isDir: ObjCBool = false
                guard FileManager.default.fileExists(atPath: target, isDirectory: &isDir), isDir.boolValue else {
                    sendJson(fd: fd, status: 404, json: ["error": "Directory not accessible"])
                    return
                }
                let isVolRoot = vols.contains { $0.path == target }
                let parentDir: String = isVolRoot ? "DRIVES" : ((target as NSString).deletingLastPathComponent)
                sendJson(fd: fd, status: 200, json: [
                    "currentDir": target,
                    "parentDir": parentDir,
                    "isDrivesView": false,
                    "files": fileEntries(in: target),
                    "drives": drivesJson(),
                    "shortcuts": shortcuts,
                    "ftpRoot": ftpServer.rootDir
                ])
            }
            return
        }

        if pathname == "/api/upload" && method == "POST" {
            if ftpServer.readOnly {
                sendJson(fd: fd, status: 403, json: ["error": "Server is read-only"])
                return
            }
            let fileName = ((params["name"] ?? "upload_\(Int(Date().timeIntervalSince1970)).bin") as NSString).lastPathComponent
            let reqDir = params["dir"] ?? ""
            let targetDir = (!reqDir.isEmpty && reqDir != "DRIVES")
                ? reqDir
                : NetworkUtils.documentsDir().appendingPathComponent("Downloads").path
            try? FileManager.default.createDirectory(atPath: targetDir, withIntermediateDirectories: true)
            let destPath = (targetDir as NSString).appendingPathComponent(fileName)
            FileManager.default.createFile(atPath: destPath, contents: nil)
            guard let fh = FileHandle(forWritingAtPath: destPath) else {
                sendJson(fd: fd, status: 500, json: ["error": "Cannot create file"])
                return
            }

            var written: Int64 = 0
            if !preBodyData.isEmpty {
                fh.write(preBodyData)
                written += Int64(preBodyData.count)
                ftpServer.addUploaded(Int64(preBodyData.count))
            }
            var remaining = Int(contentLen) - preBodyData.count
            var buf = [UInt8](repeating: 0, count: 65536)
            while remaining > 0 {
                let n = Darwin.recv(fd, &buf, min(buf.count, remaining), 0)
                if n <= 0 { break }
                fh.write(Data(buf[0..<n]))
                remaining -= n
                written += Int64(n)
                ftpServer.addUploaded(Int64(n))
            }
            try? fh.close()
            sendJson(fd: fd, status: 200, json: ["success": true, "name": fileName, "size": written, "dir": targetDir])
            return
        }

        if pathname == "/api/download" && method == "GET" {
            let filePath = params["file"] ?? ""
            guard let fh = FileHandle(forReadingAtPath: filePath) else {
                sendResponse(fd: fd, status: 404, reason: "Not Found", mime: "text/plain", body: Data("File not found".utf8))
                return
            }
            let attrs = try? FileManager.default.attributesOfItem(atPath: filePath)
            let size = (attrs?[.size] as? Int64) ?? 0
            let name = (filePath as NSString).lastPathComponent
            let mime = mimeType(for: name)
            let hdr = (
                "HTTP/1.1 200 OK\r\n" +
                "Content-Type: \(mime)\r\n" +
                "Content-Length: \(size)\r\n" +
                "Content-Disposition: attachment; filename=\"\(name)\"\r\n" +
                "Access-Control-Allow-Origin: *\r\n" +
                "Connection: close\r\n\r\n"
            )
            if sendAll(fd: fd, data: Data(hdr.utf8)) {
                while true {
                    let data = fh.readData(ofLength: 65536)
                    if data.isEmpty { break }
                    if !sendAll(fd: fd, data: data) { break }
                    ftpServer.addDownloaded(Int64(data.count))
                }
            }
            try? fh.close()
            return
        }

        if pathname == "/api/thumb" && method == "GET" {
            let filePath = params["file"] ?? ""
            if let jpeg = generateThumbJpeg(filePath: filePath) {
                sendResponse(fd: fd, status: 200, reason: "OK", mime: "image/jpeg", body: jpeg)
            } else {
                sendResponse(fd: fd, status: 404, reason: "Not Found", mime: "text/plain", body: Data())
            }
            return
        }

        if pathname == "/api/mkdir" && method == "POST" {
            if ftpServer.readOnly {
                sendJson(fd: fd, status: 403, json: ["error": "Server is read-only"])
                return
            }
            let body = readJsonBody()
            let dir = body["dir"] as? String ?? NetworkUtils.documentsDir().path
            let name = body["name"] as? String ?? ""
            let cleanName = (name as NSString).lastPathComponent
            guard !cleanName.isEmpty && dir != "DRIVES" else {
                sendJson(fd: fd, status: 400, json: ["error": "Invalid folder name"])
                return
            }
            let target = (dir as NSString).appendingPathComponent(cleanName)
            do {
                try FileManager.default.createDirectory(atPath: target, withIntermediateDirectories: true)
                sendJson(fd: fd, status: 200, json: ["success": true, "path": target])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }
            return
        }

        if pathname == "/api/download-zip" && (method == "GET" || method == "POST") {
            var paths: [String] = []
            if method == "GET" {
                let raw = params["paths"] ?? "[]"
                if let d = raw.data(using: .utf8),
                   let arr = try? JSONSerialization.jsonObject(with: d) as? [String] {
                    paths = arr
                }
            } else {
                let rawData = readFullBody()
                let ct = (headers["content-type"] ?? "").lowercased()
                if ct.contains("application/x-www-form-urlencoded"),
                   let formStr = String(data: rawData, encoding: .utf8) {
                    var comps = URLComponents()
                    comps.query = formStr
                    let payloadStr = comps.queryItems?.first(where: { $0.name == "payload" || $0.name == "paths" })?.value ?? "[]"
                    if let d = payloadStr.data(using: .utf8),
                       let arr = try? JSONSerialization.jsonObject(with: d) as? [String] {
                        paths = arr
                    }
                } else if let obj = try? JSONSerialization.jsonObject(with: rawData) as? [String: Any],
                          let arr = obj["paths"] as? [String] {
                    paths = arr
                }
            }
            streamZipArchive(fd: fd, paths: paths)
            return
        }

        if pathname == "/api/delete-batch" && method == "POST" {
            if ftpServer.readOnly {
                sendJson(fd: fd, status: 403, json: ["error": "Server is read-only"])
                return
            }
            let body = readJsonBody()
            let paths = body["paths"] as? [String] ?? []
            var removed = 0
            for p in paths where !p.isEmpty {
                do {
                    try FileManager.default.removeItem(atPath: p)
                    removed += 1
                } catch {}
            }
            sendJson(fd: fd, status: 200, json: ["success": true, "count": removed])
            return
        }

        if pathname == "/api/delete" && method == "DELETE" {
            if ftpServer.readOnly {
                sendJson(fd: fd, status: 403, json: ["error": "Server is read-only"])
                return
            }
            let filePath = params["file"] ?? ""
            do {
                try FileManager.default.removeItem(atPath: filePath)
                sendJson(fd: fd, status: 200, json: ["success": true])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }
            return
        }

        if pathname.hasPrefix("/api/client/") {
            handleClientRoute(fd: fd, pathname: pathname, method: method, params: params, readJsonBody: readJsonBody)
            return
        }

        // Static UI assets from app bundle (public/)
        let cleanPath = pathname == "/" ? "index.html" : pathname.trimStart("/")
        if let assetData = loadPublicAsset(relativePath: cleanPath) {
            sendResponse(fd: fd, status: 200, reason: "OK", mime: mimeType(for: cleanPath), body: assetData)
        } else if let idxData = loadPublicAsset(relativePath: "index.html") {
            sendResponse(fd: fd, status: 200, reason: "OK", mime: "text/html; charset=utf-8", body: idxData)
        } else {
            sendResponse(fd: fd, status: 404, reason: "Not Found", mime: "text/plain", body: Data("Not found".utf8))
        }
    }

    private func handleClientRoute(fd: Int32, pathname: String, method: String, params: [String: String], readJsonBody: () -> [String: Any]) {
        switch (pathname, method) {
        case ("/api/client/status", "GET"):
            sendJson(fd: fd, status: 200, json: ftpClient.getStatus())

        case ("/api/client/profiles", "GET"):
            sendJson(fd: fd, status: 200, json: ["profiles": ftpClient.loadProfiles()])

        case ("/api/client/profiles", "POST"):
            let profiles = ftpClient.saveProfile(readJsonBody())
            sendJson(fd: fd, status: 200, json: ["success": true, "profiles": profiles])

        case ("/api/client/profiles", "DELETE"):
            let id = params["id"] ?? ""
            let profiles = ftpClient.deleteProfile(id: id)
            sendJson(fd: fd, status: 200, json: ["success": true, "profiles": profiles])

        case ("/api/client/connect", "POST"):
            let body = readJsonBody()
            let host = body["host"] as? String ?? ""
            let port = (body["port"] as? Int) ?? Int("\(body["port"] ?? "2121")") ?? 2121
            let proto = body["protocol"] as? String ?? "ftp"
            let user = body["user"] as? String ?? "anonymous"
            let pw = body["password"] as? String ?? ""
            do {
                try ftpClient.connect(host: host, port: port, proto: proto, user: user, password: pw)
                sendJson(fd: fd, status: 200, json: ["success": true, "status": ftpClient.getStatus()])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/disconnect", "POST"):
            ftpClient.disconnect()
            sendJson(fd: fd, status: 200, json: ["success": true, "status": ftpClient.getStatus()])

        case ("/api/client/list", "GET"):
            do {
                let res = try ftpClient.list(path: params["path"])
                sendJson(fd: fd, status: 200, json: [
                    "success": true,
                    "currentDir": res.currentDir,
                    "parentDir": res.parentDir ?? NSNull(),
                    "files": res.files
                ])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/mkdir", "POST"):
            let body = readJsonBody()
            do {
                if let fullPath = body["path"] as? String, !fullPath.isEmpty {
                    ftpClient.mkdirRecursive(remoteDirPath: fullPath)
                } else {
                    try ftpClient.mkdir(dir: body["dir"] as? String ?? "/", name: body["name"] as? String ?? "")
                }
                sendJson(fd: fd, status: 200, json: ["success": true])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/rename", "POST"):
            let body = readJsonBody()
            do {
                let from = (body["oldPath"] as? String) ?? (body["fromPath"] as? String) ?? ""
                let to = (body["newPath"] as? String) ?? (body["toPath"] as? String) ?? ""
                try ftpClient.rename(fromPath: from, toPath: to)
                sendJson(fd: fd, status: 200, json: ["success": true])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/delete", "POST"):
            let body = readJsonBody()
            do {
                try ftpClient.deleteItem(path: body["path"] as? String ?? "", isDirectory: (body["isDirectory"] as? Bool) ?? false)
                sendJson(fd: fd, status: 200, json: ["success": true])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/delete-batch", "POST"):
            let body = readJsonBody()
            let items = body["items"] as? [[String: Any]] ?? []
            do {
                let count = try ftpClient.deleteBatch(items: items)
                sendJson(fd: fd, status: 200, json: ["success": true, "count": count])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/transfer", "POST"):
            let body = readJsonBody()
            let direction = body["direction"] as? String ?? "download"
            let items = body["items"] as? [Any] ?? []
            let targetDir = body["targetDir"] as? String ?? ""
            do {
                let count = try ftpClient.transfer(direction: direction, items: items, targetDir: targetDir) { bytes, isDownload in
                    if isDownload { self.ftpServer.addDownloaded(bytes) } else { self.ftpServer.addUploaded(bytes) }
                }
                sendJson(fd: fd, status: 200, json: ["success": true, "count": count])
            } catch {
                sendJson(fd: fd, status: 500, json: ["error": error.localizedDescription])
            }

        case ("/api/client/preview", "GET"):
            let file = params["file"] ?? ""
            do {
                let data = try ftpClient.downloadBytes(remotePath: file)
                sendResponse(fd: fd, status: 200, reason: "OK", mime: mimeType(for: file), body: data)
            } catch {
                sendResponse(fd: fd, status: 500, reason: "Error", mime: "text/plain", body: Data(error.localizedDescription.utf8))
            }

        default:
            sendJson(fd: fd, status: 404, json: ["error": "Unknown endpoint"])
        }
    }

    // MARK: - Diagnostics & Streaming ZIP

    private func isPortReachable(host: String, port: Int) -> Bool {
        guard port > 0 else { return false }
        let sock = Darwin.socket(AF_INET, SOCK_STREAM, 0)
        guard sock >= 0 else { return false }
        defer { Darwin.close(sock) }

        let flags = fcntl(sock, F_GETFL, 0)
        _ = fcntl(sock, F_SETFL, flags | O_NONBLOCK)

        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = in_port_t(port).bigEndian
        guard inet_pton(AF_INET, host, &addr.sin_addr) == 1 else { return false }

        let res = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                Darwin.connect(sock, saPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        if res == 0 { return true }
        if errno != EINPROGRESS { return false }

        var writeSet = fd_set()
        let word = Int(sock / 32)
        let bit = Int32(1) << (sock % 32)
        withUnsafeMutableBytes(of: &writeSet) { ptr in
            let ints = ptr.bindMemory(to: Int32.self)
            if word < ints.count { ints[word] |= bit }
        }
        var tv = timeval(tv_sec: 0, tv_usec: 350_000)
        let sel = Darwin.select(sock + 1, nil, &writeSet, nil, &tv)
        guard sel > 0 else { return false }
        var soErr: Int32 = 0
        var len = socklen_t(MemoryLayout<Int32>.size)
        getsockopt(sock, SOL_SOCKET, SO_ERROR, &soErr, &len)
        return soErr == 0
    }

    private func buildDiagnosticsJson() -> [String: Any] {
        let ips = NetworkUtils.getNetworkIps().map { $0.address }
        let activeIp = ips.first(where: { !$0.hasPrefix("169.254.") }) ?? ips.first
        let webLocalOk = isPortReachable(host: "127.0.0.1", port: port)
        let webLanOk = activeIp.map { isPortReachable(host: $0, port: port) } ?? false
        let ftpRunning = ftpServer.isRunning()
        let ftpPort = ftpServer.port
        let ftpLocalOk = ftpRunning ? isPortReachable(host: "127.0.0.1", port: ftpPort) : false
        let ftpLanOk = (ftpRunning && activeIp != nil) ? isPortReachable(host: activeIp!, port: ftpPort) : false

        let checks: [[String: Any]] = [
            [
                "id": "wifi",
                "title": "Local Wi-Fi / Hotspot Adapter",
                "status": activeIp != nil ? "pass" : "fail",
                "detail": activeIp != nil ? "Active IPv4 detected: \(activeIp!)" : "No active Wi-Fi or Personal Hotspot IPv4 address found.",
                "tip": activeIp != nil ? "Keep both devices on the same Wi-Fi network or hotspot." : "Connect to Wi-Fi or enable Personal Hotspot, then run Diagnose again."
            ],
            [
                "id": "web",
                "title": "Web Dashboard HTTP (Port \(port))",
                "status": (webLocalOk && (activeIp == nil || webLanOk)) ? "pass" : "warn",
                "detail": webLocalOk ? "HTTP server active\(webLanOk && activeIp != nil ? " at http://\(activeIp!):\(port)" : "")" : "Port \(port) did not respond locally.",
                "tip": "If remote browsers cannot open http://\(activeIp ?? "<IP>"):\(port), grant Local Network permission in iOS Settings."
            ],
            [
                "id": "ftp",
                "title": "FTP Transceiver (Port \(ftpPort))",
                "status": !ftpRunning ? "warn" : ((ftpLocalOk && (activeIp == nil || ftpLanOk)) ? "pass" : "fail"),
                "detail": !ftpRunning ? "Server is currently in Standby mode (not started yet)." : (ftpLocalOk ? "FTP active at ftp://\(activeIp ?? "127.0.0.1"):\(ftpPort) (PASV ready)" : "FTP port \(ftpPort) did not respond."),
                "tip": !ftpRunning ? "Tap Start server on Server Hub before connecting from another device." : "Keep the app open in foreground during large iOS transfers."
            ]
        ]

        let hasFail = checks.contains { ($0["status"] as? String) == "fail" }
        let hasWarn = checks.contains { ($0["status"] as? String) == "warn" }
        return [
            "overall": hasFail ? "issue" : (hasWarn ? "warning" : "ok"),
            "platform": "ios",
            "activeIp": activeIp ?? NSNull(),
            "interfaces": ips,
            "webPort": port,
            "ftpPort": ftpPort,
            "ftpRunning": ftpRunning,
            "checks": checks
        ]
    }

    private static let crc32Table: [UInt32] = (0..<256).map { i -> UInt32 in
        var c = UInt32(i)
        for _ in 0..<8 {
            c = (c & 1) != 0 ? (0xedb88320 ^ (c >> 1)) : (c >> 1)
        }
        return c
    }

    private func crc32(forFileAt path: String) -> UInt32? {
        guard let fh = FileHandle(forReadingAtPath: path) else { return nil }
        defer { try? fh.close() }
        var crc: UInt32 = 0xffffffff
        while true {
            let chunk = fh.readData(ofLength: 65536)
            if chunk.isEmpty { break }
            chunk.withUnsafeBytes { ptr in
                for b in ptr.bindMemory(to: UInt8.self) {
                    crc = Self.crc32Table[Int((crc ^ UInt32(b)) & 0xff)] ^ (crc >> 8)
                }
            }
        }
        return crc ^ 0xffffffff
    }

    private func appendLE16(_ data: inout Data, _ v: UInt16) {
        var le = v.littleEndian
        withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
    }

    private func appendLE32(_ data: inout Data, _ v: UInt32) {
        var le = v.littleEndian
        withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
    }

    private func streamZipArchive(fd: Int32, paths: [String]) {
        var files: [(archiveName: String, diskPath: String, size: UInt32)] = []
        var seen = Set<String>()
        let fm = FileManager.default

        func uniqueName(_ raw: String) -> String {
            let clean = raw.replacingOccurrences(of: "\\", with: "/").trimStart("/")
            if seen.insert(clean).inserted { return clean }
            let ext = (clean as NSString).pathExtension
            let base = ext.isEmpty ? clean : (clean as NSString).deletingPathExtension
            let dotExt = ext.isEmpty ? "" : ".\(ext)"
            var i = 1
            while !seen.insert("\(base) (\(i))\(dotExt)").inserted { i += 1 }
            return "\(base) (\(i))\(dotExt)"
        }

        func walk(_ diskPath: String, _ relPrefix: String) {
            var isDir: ObjCBool = false
            guard fm.fileExists(atPath: diskPath, isDirectory: &isDir) else { return }
            if isDir.boolValue {
                let children = (try? fm.contentsOfDirectory(atPath: diskPath)) ?? []
                for child in children {
                    walk((diskPath as NSString).appendingPathComponent(child), "\(relPrefix)/\(child)")
                }
            } else {
                let attrs = try? fm.attributesOfItem(atPath: diskPath)
                let sz = UInt32(min(UInt64(UInt32.max), (attrs?[.size] as? UInt64) ?? 0))
                files.append((uniqueName(relPrefix), diskPath, sz))
            }
        }

        for p in paths where !p.isEmpty {
            let rootName = ((p as NSString).lastPathComponent.isEmpty ? "Files" : (p as NSString).lastPathComponent)
            walk(p, rootName)
        }

        guard !files.isEmpty else {
            sendJson(fd: fd, status: 404, json: ["error": "No readable files found to archive"])
            return
        }

        let hdr = (
            "HTTP/1.1 200 OK\r\n" +
            "Content-Type: application/zip\r\n" +
            "Content-Disposition: attachment; filename=\"MatrixWifi-Bundle.zip\"\r\n" +
            "Cache-Control: no-cache\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n"
        )
        guard sendAll(fd: fd, data: Data(hdr.utf8)) else { return }

        var offset: UInt32 = 0
        var records: [(nameData: Data, crc: UInt32, size: UInt32, offset: UInt32)] = []

        for entry in files {
            guard let fileCrc = crc32(forFileAt: entry.diskPath),
                  let fh = FileHandle(forReadingAtPath: entry.diskPath) else { continue }
            let nameData = Data(entry.archiveName.utf8)
            var lfh = Data()
            appendLE32(&lfh, 0x04034b50)
            appendLE16(&lfh, 20)
            appendLE16(&lfh, 0x0800)
            appendLE16(&lfh, 0)
            appendLE16(&lfh, 0)
            appendLE16(&lfh, 0x5421)
            appendLE32(&lfh, fileCrc)
            appendLE32(&lfh, entry.size)
            appendLE32(&lfh, entry.size)
            appendLE16(&lfh, UInt16(nameData.count))
            appendLE16(&lfh, 0)

            let entryOffset = offset
            if !sendAll(fd: fd, data: lfh) || !sendAll(fd: fd, data: nameData) {
                try? fh.close()
                return
            }
            offset &+= UInt32(lfh.count + nameData.count)

            while true {
                let chunk = fh.readData(ofLength: 65536)
                if chunk.isEmpty { break }
                if !sendAll(fd: fd, data: chunk) {
                    try? fh.close()
                    return
                }
                offset &+= UInt32(chunk.count)
            }
            try? fh.close()
            records.append((nameData, fileCrc, entry.size, entryOffset))
        }

        let cdStart = offset
        var cdData = Data()
        for rec in records {
            appendLE32(&cdData, 0x02014b50)
            appendLE16(&cdData, 20)
            appendLE16(&cdData, 20)
            appendLE16(&cdData, 0x0800)
            appendLE16(&cdData, 0)
            appendLE16(&cdData, 0)
            appendLE16(&cdData, 0x5421)
            appendLE32(&cdData, rec.crc)
            appendLE32(&cdData, rec.size)
            appendLE32(&cdData, rec.size)
            appendLE16(&cdData, UInt16(rec.nameData.count))
            appendLE16(&cdData, 0)
            appendLE16(&cdData, 0)
            appendLE16(&cdData, 0)
            appendLE16(&cdData, 0)
            appendLE32(&cdData, 0)
            appendLE32(&cdData, rec.offset)
            cdData.append(rec.nameData)
        }
        var eocd = Data()
        appendLE32(&eocd, 0x06054b50)
        appendLE16(&eocd, 0)
        appendLE16(&eocd, 0)
        appendLE16(&eocd, UInt16(records.count))
        appendLE16(&eocd, UInt16(records.count))
        appendLE32(&eocd, UInt32(cdData.count))
        appendLE32(&eocd, cdStart)
        appendLE16(&eocd, 0)
        _ = sendAll(fd: fd, data: cdData)
        _ = sendAll(fd: fd, data: eocd)
    }

    // MARK: - Helpers

    private func authToken() -> String {
        let seed = "\(ftpServer.username):\(ftpServer.password):matrixwifi"
        let digest = SHA256.hash(data: Data(seed.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    private func isAuthorized(remoteIp: String, headers: [String: String], params: [String: String]) -> Bool {
        if remoteIp == "127.0.0.1" || remoteIp == "::1" || remoteIp.hasSuffix("127.0.0.1") { return true }
        if ftpServer.allowAnonymous || ftpServer.password.isEmpty { return true }
        let expected = authToken()
        if params["token"] == expected { return true }
        if headers["x-matrix-token"] == expected { return true }
        if let cookie = headers["cookie"] {
            for part in cookie.split(separator: ";") {
                let kv = part.trimmingCharacters(in: .whitespaces)
                if kv == "matrix_token=\(expected)" { return true }
            }
        }
        return false
    }

    private func buildStatusJson(remoteIp: String, headers: [String: String], params: [String: String]) -> [String: Any] {
        let authorized = isAuthorized(remoteIp: remoteIp, headers: headers, params: params)
        let isLocal = (remoteIp == "127.0.0.1" || remoteIp == "::1")
        let ips = NetworkUtils.getNetworkIps().map { ["name": $0.name, "address": $0.address] }
        let clients = authorized ? ftpServer.activeClientsSnapshot().map {
            [
                "id": $0.id,
                "remoteAddress": $0.remoteAddress,
                "user": $0.user,
                "currentDir": $0.currentDir,
                "connectedAt": $0.connectedAt
            ] as [String: Any]
        } : []

        return [
            "isRunning": ftpServer.isRunning(),
            "port": ftpServer.port,
            "rootDir": authorized ? ftpServer.rootDir : "",
            "multiDrive": true,
            "drives": NetworkUtils.getStorageVolumes().map { $0.key },
            "user": ftpServer.username,
            "anonymous": ftpServer.allowAnonymous,
            "readOnly": ftpServer.readOnly,
            "bytesUploaded": ftpServer.bytesUploaded,
            "bytesDownloaded": ftpServer.bytesDownloaded,
            "uptimeSeconds": ftpServer.uptimeSeconds(),
            "activeClients": clients,
            "ips": ips,
            "webPort": port,
            "hasPassword": !ftpServer.password.isEmpty,
            "authRequired": !authorized,
            "isLocal": isLocal
        ]
    }

    private func drivesJson() -> [[String: Any]] {
        return NetworkUtils.getStorageVolumes().map { ["name": $0.name, "path": $0.path] }
    }

    private func shortcutsJson() -> [[String: Any]] {
        return NetworkUtils.getShortcuts().map { ["name": $0.name, "path": $0.path, "icon": $0.icon] }
    }

    private func fileEntries(in dirPath: String) -> [[String: Any]] {
        let fm = FileManager.default
        let names = (try? fm.contentsOfDirectory(atPath: dirPath)) ?? []
        var list: [[String: Any]] = []
        for name in names {
            if name.hasPrefix(".") { continue }
            let full = (dirPath as NSString).appendingPathComponent(name)
            var isDir: ObjCBool = false
            _ = fm.fileExists(atPath: full, isDirectory: &isDir)
            let attrs = try? fm.attributesOfItem(atPath: full)
            let sz = isDir.boolValue ? Int64(0) : ((attrs?[.size] as? Int64) ?? 0)
            let mtime = ((attrs?[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0) * 1000
            list.append([
                "name": name,
                "isDirectory": isDir.boolValue,
                "size": sz,
                "mtime": Int64(mtime),
                "path": full
            ])
        }
        list.sort { a, b in
            let ad = (a["isDirectory"] as? Bool) ?? false
            let bd = (b["isDirectory"] as? Bool) ?? false
            if ad != bd { return ad && !bd }
            return ((a["name"] as? String) ?? "").lowercased() < ((b["name"] as? String) ?? "").lowercased()
        }
        return list
    }

    private func generateThumbJpeg(filePath: String) -> Data? {
        let lower = filePath.lowercased()
        if lower.hasSuffix(".mp4") || lower.hasSuffix(".mov") || lower.hasSuffix(".m4v") {
            let asset = AVURLAsset(url: URL(fileURLWithPath: filePath))
            let gen = AVAssetImageGenerator(asset: asset)
            gen.appliesPreferredTrackTransform = true
            gen.maximumSize = CGSize(width: 360, height: 360)
            if let cgImg = try? gen.copyCGImage(at: CMTime(seconds: 0.5, preferredTimescale: 600), actualTime: nil) {
                return UIImage(cgImage: cgImg).jpegData(compressionQuality: 0.72)
            }
            return nil
        }
        guard let img = UIImage(contentsOfFile: filePath) else { return nil }
        let maxSide: CGFloat = 360
        let scale = min(maxSide / max(img.size.width, 1), maxSide / max(img.size.height, 1), 1.0)
        let targetSize = CGSize(width: max(1, img.size.width * scale), height: max(1, img.size.height * scale))
        let renderer = UIGraphicsImageRenderer(size: targetSize)
        let scaled = renderer.image { _ in
            img.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        return scaled.jpegData(compressionQuality: 0.72)
    }

    private func generateQrSvg(text: String) -> String {
        guard let filter = CIFilter(name: "CIQRCodeGenerator") else {
            return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1 1\"></svg>"
        }
        filter.setValue(Data(text.utf8), forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let ciImg = filter.outputImage else {
            return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1 1\"></svg>"
        }
        let ctx = CIContext()
        guard let cgImg = ctx.createCGImage(ciImg, from: ciImg.extent) else {
            return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1 1\"></svg>"
        }
        let w = cgImg.width
        let h = cgImg.height
        var pixels = [UInt8](repeating: 255, count: w * h * 4)
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        guard let cgCtx = CGContext(
            data: &pixels,
            width: w,
            height: h,
            bitsPerComponent: 8,
            bytesPerRow: w * 4,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1 1\"></svg>"
        }
        cgCtx.draw(cgImg, in: CGRect(x: 0, y: 0, width: w, height: h))

        let pad = 2
        let vw = w + pad * 2
        let vh = h + pad * 2
        var svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \(vw) \(vh)\" shape-rendering=\"crispEdges\">"
        svg += "<rect width=\"\(vw)\" height=\"\(vh)\" fill=\"#ffffff\"/>"
        for y in 0..<h {
            var x = 0
            while x < w {
                let offset = (y * w + x) * 4
                let isDark = pixels[offset] < 128
                if isDark {
                    let startX = x
                    while x < w && pixels[(y * w + x) * 4] < 128 { x += 1 }
                    svg += "<rect x=\"\(startX + pad)\" y=\"\(y + pad)\" width=\"\(x - startX)\" height=\"1\" fill=\"#090A0D\"/>"
                } else {
                    x += 1
                }
            }
        }
        svg += "</svg>"
        return svg
    }

    private func loadPublicAsset(relativePath: String) -> Data? {
        let sanitized = relativePath.replacingOccurrences(of: "..", with: "")
        guard let baseUrl = Bundle.main.resourceURL?.appendingPathComponent("public") else { return nil }
        let fileUrl = baseUrl.appendingPathComponent(sanitized)
        return try? Data(contentsOf: fileUrl)
    }

    private func mimeType(for filename: String) -> String {
        let ext = (filename as NSString).pathExtension.lowercased()
        switch ext {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "mp4": return "video/mp4"
        case "mov": return "video/quicktime"
        case "mp3": return "audio/mpeg"
        case "pdf": return "application/pdf"
        default: return "application/octet-stream"
        }
    }

    private func sendJson(fd: Int32, status: Int, json: [String: Any], extraHeaders: [String] = []) {
        let data = (try? JSONSerialization.data(withJSONObject: json)) ?? Data("{}".utf8)
        sendResponse(fd: fd, status: status, reason: status == 200 ? "OK" : "Error", mime: "application/json; charset=utf-8", body: data, extraHeaders: extraHeaders)
    }

    private func sendResponse(fd: Int32, status: Int, reason: String, mime: String, body: Data, extraHeaders: [String] = []) {
        var hdr = "HTTP/1.1 \(status) \(reason)\r\n" +
            "Content-Type: \(mime)\r\n" +
            "Content-Length: \(body.count)\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n"
        for eh in extraHeaders {
            hdr += "\(eh)\r\n"
        }
        hdr += "\r\n"
        _ = sendAll(fd: fd, data: Data(hdr.utf8))
        if !body.isEmpty {
            _ = sendAll(fd: fd, data: body)
        }
    }

    @discardableResult
    private func sendAll(fd: Int32, data: Data) -> Bool {
        return data.withUnsafeBytes { ptr in
            guard let base = ptr.baseAddress else { return true }
            var totalSent = 0
            while totalSent < data.count {
                let n = Darwin.send(fd, base.advanced(by: totalSent), data.count - totalSent, 0)
                if n <= 0 { return false }
                totalSent += n
            }
            return true
        }
    }
}

private extension String {
    func trimStart(_ chars: String) -> String {
        var s = self
        while s.hasPrefix(chars) {
            s.removeFirst(chars.count)
        }
        return s
    }
}
