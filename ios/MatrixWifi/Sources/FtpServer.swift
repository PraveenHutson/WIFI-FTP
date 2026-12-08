import Foundation
import Darwin

struct ActiveFtpClient {
    let id: Int
    let remoteAddress: String
    var user: String
    var currentDir: String
    let connectedAt: Int64
}

protocol FtpServerDelegate: AnyObject {
    func ftpServerDidStart(port: Int)
    func ftpServerDidStop()
    func ftpServerDidLog(direction: String, clientId: Int, code: String, message: String)
    func ftpServerClientsDidChange()
    func ftpServerStatsDidChange(uploaded: Int64, downloaded: Int64)
}

final class FtpServer {
    weak var delegate: FtpServerDelegate?

    private let defaults = UserDefaults.standard
    private let serverQueue = DispatchQueue(label: "com.matrixwifi.ftpserver", qos: .userInitiated)
    private let stateLock = NSLock()

    var port: Int {
        get {
            let p = defaults.integer(forKey: "ftp_port")
            return p > 0 ? p : 2121
        }
        set { defaults.set(newValue, forKey: "ftp_port") }
    }

    var username: String {
        get { defaults.string(forKey: "ftp_user") ?? "admin" }
        set { defaults.set(newValue, forKey: "ftp_user") }
    }

    var password: String {
        get { defaults.string(forKey: "ftp_password") ?? "password123" }
        set { defaults.set(newValue, forKey: "ftp_password") }
    }

    var allowAnonymous: Bool {
        get { defaults.object(forKey: "ftp_anonymous") as? Bool ?? true }
        set { defaults.set(newValue, forKey: "ftp_anonymous") }
    }

    var readOnly: Bool {
        get { defaults.object(forKey: "ftp_readonly") as? Bool ?? false }
        set { defaults.set(newValue, forKey: "ftp_readonly") }
    }

    var rootDir: String {
        get {
            let saved = defaults.string(forKey: "ftp_root")
            if let s = saved, FileManager.default.fileExists(atPath: s) {
                return s
            }
            return NetworkUtils.documentsDir().path
        }
        set { defaults.set(newValue, forKey: "ftp_root") }
    }

    private var _isRunning = false
    private var listenFd: Int32 = -1
    private var nextClientId = 1
    private var clients: [Int: ActiveFtpClient] = [:]
    private var startTimestamp: Date?

    private var _bytesUploaded: Int64 = 0
    private var _bytesDownloaded: Int64 = 0

    var bytesUploaded: Int64 {
        stateLock.lock()
        defer { stateLock.unlock() }
        return _bytesUploaded
    }

    var bytesDownloaded: Int64 {
        stateLock.lock()
        defer { stateLock.unlock() }
        return _bytesDownloaded
    }

    func isRunning() -> Bool {
        stateLock.lock()
        defer { stateLock.unlock() }
        return _isRunning
    }

    func uptimeSeconds() -> Int {
        stateLock.lock()
        defer { stateLock.unlock() }
        guard _isRunning, let start = startTimestamp else { return 0 }
        return Int(Date().timeIntervalSince(start))
    }

    func activeClientsSnapshot() -> [ActiveFtpClient] {
        stateLock.lock()
        defer { stateLock.unlock() }
        return Array(clients.values).sorted { $0.id < $1.id }
    }

    func addUploaded(_ delta: Int64) {
        stateLock.lock()
        _bytesUploaded += delta
        let up = _bytesUploaded
        let down = _bytesDownloaded
        stateLock.unlock()
        delegate?.ftpServerStatsDidChange(uploaded: up, downloaded: down)
    }

    func addDownloaded(_ delta: Int64) {
        stateLock.lock()
        _bytesDownloaded += delta
        let up = _bytesUploaded
        let down = _bytesDownloaded
        stateLock.unlock()
        delegate?.ftpServerStatsDidChange(uploaded: up, downloaded: down)
    }

    func start() throws {
        if isRunning() { return }

        let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
        guard fd >= 0 else {
            throw NSError(domain: "FtpServer", code: Int(errno), userInfo: [NSLocalizedDescriptionKey: "Socket creation failed"])
        }

        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = in_port_t(port).bigEndian
        addr.sin_addr = in_addr(s_addr: UInt32(0))

        let bindRes = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                Darwin.bind(fd, saPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        guard bindRes == 0 else {
            let errCode = errno
            Darwin.close(fd)
            throw NSError(domain: "FtpServer", code: Int(errCode), userInfo: [NSLocalizedDescriptionKey: "Failed to bind FTP port \(port)"])
        }

        guard Darwin.listen(fd, 16) == 0 else {
            let errCode = errno
            Darwin.close(fd)
            throw NSError(domain: "FtpServer", code: Int(errCode), userInfo: [NSLocalizedDescriptionKey: "Failed to listen on FTP port \(port)"])
        }

        stateLock.lock()
        listenFd = fd
        _isRunning = true
        startTimestamp = Date()
        stateLock.unlock()

        delegate?.ftpServerDidStart(port: port)
        delegate?.ftpServerDidLog(direction: "INFO", clientId: 0, code: "START", message: "FTP Server listening on port \(port)")

        serverQueue.async { [weak self] in
            self?.acceptLoop(listenFd: fd)
        }
    }

    func stop() {
        stateLock.lock()
        let wasRunning = _isRunning
        _isRunning = false
        let fd = listenFd
        listenFd = -1
        clients.removeAll()
        startTimestamp = nil
        stateLock.unlock()

        if fd >= 0 {
            Darwin.shutdown(fd, SHUT_RDWR)
            Darwin.close(fd)
        }
        if wasRunning {
            delegate?.ftpServerDidStop()
            delegate?.ftpServerClientsDidChange()
            delegate?.ftpServerDidLog(direction: "INFO", clientId: 0, code: "STOP", message: "FTP Server stopped")
        }
    }

    private func acceptLoop(listenFd: Int32) {
        while isRunning() {
            var clientAddr = sockaddr_in()
            var len = socklen_t(MemoryLayout<sockaddr_in>.size)
            let clientFd = withUnsafeMutablePointer(to: &clientAddr) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                    Darwin.accept(listenFd, saPtr, &len)
                }
            }
            if clientFd < 0 {
                break
            }

            var yes: Int32 = 1
            setsockopt(clientFd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))

            var ipBuf = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
            var sinAddr = clientAddr.sin_addr
            inet_ntop(AF_INET, &sinAddr, &ipBuf, socklen_t(INET_ADDRSTRLEN))
            let remoteIp = String(cString: ipBuf)

            stateLock.lock()
            let cid = nextClientId
            nextClientId += 1
            clients[cid] = ActiveFtpClient(
                id: cid,
                remoteAddress: remoteIp,
                user: "guest",
                currentDir: "/",
                connectedAt: Int64(Date().timeIntervalSince1970 * 1000)
            )
            stateLock.unlock()
            delegate?.ftpServerClientsDidChange()

            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                self?.handleClient(fd: clientFd, clientId: cid, remoteIp: remoteIp)
            }
        }
    }

    private func handleClient(fd: Int32, clientId: Int, remoteIp: String) {
        var pasvListenFd: Int32 = -1
        var currentVirtualDir = "/"
        var authenticated = false
        var pendingUser: String?
        var renameFromReal: String?

        func closePasv() {
            if pasvListenFd >= 0 {
                Darwin.close(pasvListenFd)
                pasvListenFd = -1
            }
        }

        defer {
            closePasv()
            Darwin.close(fd)
            stateLock.lock()
            clients.removeValue(forKey: clientId)
            stateLock.unlock()
            delegate?.ftpServerClientsDidChange()
        }

        func sendLine(_ code: Int, _ msg: String) {
            let line = "\(code) \(msg)\r\n"
            let bytes = Array(line.utf8)
            _ = bytes.withUnsafeBytes { Darwin.send(fd, $0.baseAddress, $0.count, 0) }
            delegate?.ftpServerDidLog(direction: "OUT", clientId: clientId, code: "\(code)", message: msg)
        }

        func sendRaw(_ raw: String) {
            let bytes = Array(raw.utf8)
            _ = bytes.withUnsafeBytes { Darwin.send(fd, $0.baseAddress, $0.count, 0) }
        }

        func acceptDataConnection() -> Int32 {
            guard pasvListenFd >= 0 else { return -1 }
            var addr = sockaddr_in()
            var len = socklen_t(MemoryLayout<sockaddr_in>.size)
            let dataFd = withUnsafeMutablePointer(to: &addr) {
                $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                    Darwin.accept(pasvListenFd, saPtr, &len)
                }
            }
            closePasv()
            if dataFd >= 0 {
                var yes: Int32 = 1
                setsockopt(dataFd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))
            }
            return dataFd
        }

        sendLine(220, "MatrixWifi-Server&Client iOS Ready. Files accessible over Wi-Fi.")

        var readBuffer = Data()
        var chunk = [UInt8](repeating: 0, count: 4096)

        while isRunning() {
            let r = Darwin.recv(fd, &chunk, chunk.count, 0)
            if r <= 0 { break }
            readBuffer.append(contentsOf: chunk[0..<r])

            while let range = readBuffer.range(of: Data([0x0A])) {
                let lineData = readBuffer.subdata(in: 0..<range.lowerBound)
                readBuffer.removeSubrange(0..<range.upperBound)
                let rawLine = String(data: lineData, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                if rawLine.isEmpty { continue }

                let parts = rawLine.split(separator: " ", maxSplits: 1, omittingEmptySubsequences: true)
                let cmd = String(parts.first ?? "").uppercased()
                let arg = parts.count > 1 ? String(parts[1]) : ""

                delegate?.ftpServerDidLog(direction: "IN", clientId: clientId, code: cmd, message: cmd == "PASS" ? "****" : arg)

                switch cmd {
                case "USER":
                    pendingUser = arg
                    if allowAnonymous && (arg.caseInsensitiveCompare("anonymous") == .orderedSame || arg.caseInsensitiveCompare("ftp") == .orderedSame) {
                        authenticated = true
                        updateClient(clientId: clientId, user: arg, dir: currentVirtualDir)
                        sendLine(230, "Anonymous access granted.")
                    } else {
                        sendLine(331, "Username okay, password required.")
                    }

                case "PASS":
                    let u = (pendingUser ?? "").trimmingCharacters(in: .whitespaces)
                    if allowAnonymous && (u.caseInsensitiveCompare("anonymous") == .orderedSame || u.caseInsensitiveCompare("ftp") == .orderedSame) {
                        authenticated = true
                        updateClient(clientId: clientId, user: u, dir: currentVirtualDir)
                        sendLine(230, "Anonymous access granted.")
                    } else if u.caseInsensitiveCompare(username.trimmingCharacters(in: .whitespaces)) == .orderedSame && arg == password {
                        authenticated = true
                        updateClient(clientId: clientId, user: u, dir: currentVirtualDir)
                        sendLine(230, "User logged in, proceed.")
                    } else {
                        sendLine(530, "Login incorrect.")
                    }

                case "SYST":
                    sendLine(215, "UNIX Type: L8")

                case "FEAT":
                    sendRaw("211-Features:\r\n PASV\r\n UTF8\r\n SIZE\r\n MDTM\r\n211 End\r\n")

                case "OPTS":
                    sendLine(200, "UTF8 enabled.")

                case "TYPE":
                    sendLine(200, "Type set to \(arg.uppercased()).")

                case "NOOP":
                    sendLine(200, "NOOP OK.")

                case "QUIT":
                    sendLine(221, "Goodbye from MatrixWifi-Server&Client.")
                    return

                default:
                    if !authenticated {
                        sendLine(530, "Please login with USER and PASS.")
                        continue
                    }

                    switch cmd {
                    case "PWD", "XPWD":
                        sendLine(257, "\"\(currentVirtualDir)\" is current directory.")

                    case "CWD":
                        let nextV = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let real = virtualToReal(nextV)
                        var isDir: ObjCBool = false
                        if FileManager.default.fileExists(atPath: real, isDirectory: &isDir) && isDir.boolValue {
                            currentVirtualDir = nextV
                            updateClient(clientId: clientId, user: nil, dir: nextV)
                            sendLine(250, "Directory changed to \(nextV)")
                        } else {
                            sendLine(550, "Directory not found.")
                        }

                    case "CDUP":
                        let nextV = resolveVirtual(currentDir: currentVirtualDir, target: "..")
                        currentVirtualDir = nextV
                        updateClient(clientId: clientId, user: nil, dir: nextV)
                        sendLine(250, "Directory changed to \(nextV)")

                    case "PASV":
                        closePasv()
                        let pFd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
                        guard pFd >= 0 else {
                            sendLine(425, "Cannot open passive socket.")
                            continue
                        }
                        var yes: Int32 = 1
                        setsockopt(pFd, SOL_SOCKET, SO_REUSEADDR, &yes, socklen_t(MemoryLayout<Int32>.size))
                        var pAddr = sockaddr_in()
                        pAddr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
                        pAddr.sin_family = sa_family_t(AF_INET)
                        pAddr.sin_port = 0
                        pAddr.sin_addr = in_addr(s_addr: UInt32(0))
                        let bound = withUnsafePointer(to: &pAddr) {
                            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                                Darwin.bind(pFd, saPtr, socklen_t(MemoryLayout<sockaddr_in>.size))
                            }
                        }
                        guard bound == 0, Darwin.listen(pFd, 4) == 0 else {
                            Darwin.close(pFd)
                            sendLine(425, "Failed to bind passive socket.")
                            continue
                        }
                        var outAddr = sockaddr_in()
                        var outLen = socklen_t(MemoryLayout<sockaddr_in>.size)
                        _ = withUnsafeMutablePointer(to: &outAddr) {
                            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { saPtr in
                                Darwin.getsockname(pFd, saPtr, &outLen)
                            }
                        }
                        let pasvPort = Int(UInt16(bigEndian: outAddr.sin_port))
                        pasvListenFd = pFd
                        let hostIp = NetworkUtils.getPrimaryIp().split(separator: ".").map(String.init)
                        let ipTuple = hostIp.count == 4 ? hostIp.joined(separator: ",") : "127,0,0,1"
                        let p1 = pasvPort / 256
                        let p2 = pasvPort % 256
                        sendLine(227, "Entering Passive Mode (\(ipTuple),\(p1),\(p2)).")

                    case "SIZE":
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let real = virtualToReal(v)
                        if let attrs = try? FileManager.default.attributesOfItem(atPath: real),
                           let sz = attrs[.size] as? Int64 {
                            sendLine(213, "\(sz)")
                        } else {
                            sendLine(550, "File not found.")
                        }

                    case "LIST", "NLST":
                        sendLine(150, "Opening data connection for directory listing.")
                        let dFd = acceptDataConnection()
                        guard dFd >= 0 else {
                            sendLine(425, "Use PASV first.")
                            continue
                        }
                        defer { Darwin.close(dFd) }
                        let vTarget = arg.isEmpty || arg.hasPrefix("-") ? currentVirtualDir : resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let realDir = virtualToReal(vTarget)
                        let fm = FileManager.default
                        let items = (try? fm.contentsOfDirectory(atPath: realDir)) ?? []
                        var outText = ""
                        let df = DateFormatter()
                        df.locale = Locale(identifier: "en_US_POSIX")
                        df.dateFormat = "MMM dd HH:mm"

                        for name in items.sorted() {
                            if cmd == "NLST" {
                                outText += "\(name)\r\n"
                            } else {
                                let full = (realDir as NSString).appendingPathComponent(name)
                                var isDir: ObjCBool = false
                                _ = fm.fileExists(atPath: full, isDirectory: &isDir)
                                let attrs = try? fm.attributesOfItem(atPath: full)
                                let sz = (attrs?[.size] as? Int64) ?? 0
                                let mtime = (attrs?[.modificationDate] as? Date) ?? Date()
                                let perm = isDir.boolValue ? "drwxr-xr-x" : "-rw-r--r--"
                                let szStr = String(sz).padding(toLength: 12, withPad: " ", startingAt: 0)
                                outText += "\(perm)   1 mobile   mobile   \(szStr) \(df.string(from: mtime)) \(name)\r\n"
                            }
                        }
                        let bytes = Array(outText.utf8)
                        if !bytes.isEmpty {
                            _ = bytes.withUnsafeBytes { Darwin.send(dFd, $0.baseAddress, $0.count, 0) }
                        }
                        sendLine(226, "Directory transfer complete.")

                    case "RETR":
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let real = virtualToReal(v)
                        guard let handle = FileHandle(forReadingAtPath: real) else {
                            sendLine(550, "File not found.")
                            continue
                        }
                        sendLine(150, "Opening binary connection for \(arg).")
                        let dFd = acceptDataConnection()
                        guard dFd >= 0 else {
                            try? handle.close()
                            sendLine(425, "Use PASV first.")
                            continue
                        }
                        while true {
                            let data = handle.readData(ofLength: 65536)
                            if data.isEmpty { break }
                            data.withUnsafeBytes { ptr in
                                if let base = ptr.baseAddress {
                                    _ = Darwin.send(dFd, base, data.count, 0)
                                }
                            }
                            addDownloaded(Int64(data.count))
                        }
                        try? handle.close()
                        Darwin.close(dFd)
                        sendLine(226, "Transfer complete.")

                    case "STOR":
                        if readOnly {
                            sendLine(550, "Server is read-only.")
                            continue
                        }
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let real = virtualToReal(v)
                        FileManager.default.createFile(atPath: real, contents: nil)
                        guard let handle = FileHandle(forWritingAtPath: real) else {
                            sendLine(550, "Cannot create file.")
                            continue
                        }
                        sendLine(150, "Opening binary connection for upload.")
                        let dFd = acceptDataConnection()
                        guard dFd >= 0 else {
                            try? handle.close()
                            sendLine(425, "Use PASV first.")
                            continue
                        }
                        var buf = [UInt8](repeating: 0, count: 65536)
                        while true {
                            let n = Darwin.recv(dFd, &buf, buf.count, 0)
                            if n <= 0 { break }
                            handle.write(Data(buf[0..<n]))
                            addUploaded(Int64(n))
                        }
                        try? handle.close()
                        Darwin.close(dFd)
                        sendLine(226, "Upload complete.")

                    case "DELE", "RMD":
                        if readOnly {
                            sendLine(550, "Server is read-only.")
                            continue
                        }
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let real = virtualToReal(v)
                        do {
                            try FileManager.default.removeItem(atPath: real)
                            sendLine(250, "Deleted.")
                        } catch {
                            sendLine(550, "Delete failed.")
                        }

                    case "MKD":
                        if readOnly {
                            sendLine(550, "Server is read-only.")
                            continue
                        }
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let real = virtualToReal(v)
                        do {
                            try FileManager.default.createDirectory(atPath: real, withIntermediateDirectories: true)
                            sendLine(257, "\"\(v)\" directory created.")
                        } catch {
                            sendLine(550, "Create directory failed.")
                        }

                    case "RNFR":
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        renameFromReal = virtualToReal(v)
                        sendLine(350, "Ready for RNTO.")

                    case "RNTO":
                        if readOnly || renameFromReal == nil {
                            sendLine(550, "Rename not allowed.")
                            continue
                        }
                        let v = resolveVirtual(currentDir: currentVirtualDir, target: arg)
                        let toReal = virtualToReal(v)
                        do {
                            try FileManager.default.moveItem(atPath: renameFromReal!, toPath: toReal)
                            renameFromReal = nil
                            sendLine(250, "Renamed.")
                        } catch {
                            renameFromReal = nil
                            sendLine(550, "Rename failed.")
                        }

                    default:
                        sendLine(502, "Command '\(cmd)' not implemented.")
                    }
                }
            }
        }
    }

    private func updateClient(clientId: Int, user: String?, dir: String?) {
        stateLock.lock()
        if var c = clients[clientId] {
            if let u = user { c.user = u }
            if let d = dir { c.currentDir = d }
            clients[clientId] = c
        }
        stateLock.unlock()
        delegate?.ftpServerClientsDidChange()
    }

    private func resolveVirtual(currentDir: String, target: String) -> String {
        if target.isEmpty || target == "." { return currentDir }
        let raw = target.hasPrefix("/") ? target : (currentDir == "/" ? "/\(target)" : "\(currentDir)/\(target)")
        var stack: [String] = []
        for comp in raw.split(separator: "/") {
            let p = String(comp)
            if p == "." || p.isEmpty { continue }
            if p == ".." {
                if !stack.isEmpty { stack.removeLast() }
            } else {
                stack.append(p)
            }
        }
        return "/" + stack.joined(separator: "/")
    }

    private func virtualToReal(_ vPath: String) -> String {
        let trimmed = vPath.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if trimmed.isEmpty { return rootDir }
        return (rootDir as NSString).appendingPathComponent(trimmed)
    }
}
