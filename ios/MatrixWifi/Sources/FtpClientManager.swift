import Foundation
import Darwin

final class FtpClientManager {
    private let defaults = UserDefaults.standard
    private let lock = NSLock()
    private let profilesKey = "matrixwifi_client_profiles_json"

    private var controlFd: Int32 = -1
    private var readBuf = Data()
    private var connectedHost: String?
    private var connectedPort: Int?
    private var connectedProtocol: String = "ftp"
    private var connectedUser: String?
    private var currentRemoteDir: String = "/"

    private var transferInfo: [String: Any]?

    func getStatus() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        var dict: [String: Any] = [
            "connected": controlFd >= 0 && connectedHost != nil,
            "host": connectedHost ?? NSNull(),
            "port": connectedPort ?? NSNull(),
            "protocol": connectedProtocol,
            "user": connectedUser ?? NSNull(),
            "currentDir": currentRemoteDir
        ]
        if let tr = transferInfo {
            dict["transfer"] = tr
        } else {
            dict["transfer"] = NSNull()
        }
        return dict
    }

    func loadProfiles() -> [[String: Any]] {
        guard let raw = defaults.string(forKey: profilesKey),
              let data = raw.data(using: .utf8),
              let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            return []
        }
        return arr
    }

    func saveProfile(_ profile: [String: Any]) -> [[String: Any]] {
        var list = loadProfiles()
        let host = (profile["host"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let port = (profile["port"] as? Int) ?? Int("\(profile["port"] ?? "2121")") ?? 2121
        let user = (profile["user"] as? String ?? "anonymous").trimmingCharacters(in: .whitespacesAndNewlines)
        let proto = (profile["protocol"] as? String == "ftps") ? "ftps" : "ftp"
        let id = (profile["id"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "prof_\(Int(Date().timeIntervalSince1970 * 1000))"
        let name = ((profile["name"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 } ?? (host.isEmpty ? "Remote Server" : host)
        let password = profile["password"] as? String ?? ""
        let rawIcon = profile["icon"] as? String ?? "laptop"
        let icon = ["phone", "laptop", "server"].contains(rawIcon) ? rawIcon : "laptop"

        let entry: [String: Any] = [
            "id": id,
            "name": name,
            "protocol": proto,
            "host": host,
            "port": port,
            "user": user,
            "password": password,
            "icon": icon
        ]

        if let idx = list.firstIndex(where: {
            ($0["id"] as? String) == id ||
            (($0["host"] as? String) == host && ($0["port"] as? Int) == port && ($0["user"] as? String) == user)
        }) {
            list[idx] = entry
        } else {
            list.insert(entry, at: 0)
        }

        if let encoded = try? JSONSerialization.data(withJSONObject: list),
           let str = String(data: encoded, encoding: .utf8) {
            defaults.set(str, forKey: profilesKey)
        }
        return list
    }

    func deleteProfile(id: String) -> [[String: Any]] {
        let list = loadProfiles().filter { ($0["id"] as? String) != id }
        if let encoded = try? JSONSerialization.data(withJSONObject: list),
           let str = String(data: encoded, encoding: .utf8) {
            defaults.set(str, forKey: profilesKey)
        }
        return list
    }

    func connect(host: String, port: Int, proto: String, user: String, password: String) throws {
        disconnect()
        let cleanHost = host.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanHost.isEmpty else {
            throw NSError(domain: "FtpClient", code: 1, userInfo: [NSLocalizedDescriptionKey: "Host IP is required"])
        }

        let fd = try openTcpConnection(host: cleanHost, port: port, timeoutSec: 8)
        lock.lock()
        controlFd = fd
        readBuf = Data()
        connectedHost = cleanHost
        connectedPort = port
        connectedProtocol = proto == "ftps" ? "ftps" : "ftp"
        connectedUser = user.isEmpty ? "anonymous" : user
        currentRemoteDir = "/"
        lock.unlock()

        do {
            let banner = try readResponse(fd: fd)
            guard banner.code < 400 else {
                throw NSError(domain: "FtpClient", code: banner.code, userInfo: [NSLocalizedDescriptionKey: banner.message])
            }
            let effectiveUser = user.isEmpty ? "anonymous" : user
            let uResp = try sendCommand(fd: fd, "USER \(effectiveUser)")
            if uResp.code == 331 {
                let pResp = try sendCommand(fd: fd, "PASS \(password)")
                guard pResp.code < 400 else {
                    throw NSError(domain: "FtpClient", code: pResp.code, userInfo: [NSLocalizedDescriptionKey: "Login failed: \(pResp.message)"])
                }
            } else if uResp.code >= 400 {
                throw NSError(domain: "FtpClient", code: uResp.code, userInfo: [NSLocalizedDescriptionKey: uResp.message])
            }
            _ = try? sendCommand(fd: fd, "TYPE I")
            _ = try? sendCommand(fd: fd, "OPTS UTF8 ON")
            let pwd = try sendCommand(fd: fd, "PWD")
            if let dir = parsePwd(pwd.message) {
                lock.lock()
                currentRemoteDir = dir
                lock.unlock()
            }
        } catch {
            disconnect()
            throw error
        }
    }

    func disconnect() {
        lock.lock()
        let fd = controlFd
        controlFd = -1
        connectedHost = nil
        connectedPort = nil
        connectedUser = nil
        currentRemoteDir = "/"
        transferInfo = nil
        readBuf = Data()
        lock.unlock()

        if fd >= 0 {
            _ = writeLine(fd: fd, "QUIT\r\n")
            Darwin.shutdown(fd, SHUT_RDWR)
            Darwin.close(fd)
        }
    }

    func list(path: String?) throws -> (currentDir: String, parentDir: String?, files: [[String: Any]]) {
        guard controlFd >= 0 else {
            throw NSError(domain: "FtpClient", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not connected"])
        }
        let target = (path ?? currentRemoteDir).isEmpty ? "/" : (path ?? currentRemoteDir)
        let cwdResp = try sendCommand(fd: controlFd, "CWD \(target)")
        guard cwdResp.code < 400 else {
            throw NSError(domain: "FtpClient", code: cwdResp.code, userInfo: [NSLocalizedDescriptionKey: "Cannot open folder: \(cwdResp.message)"])
        }
        var resolvedDir = target
        if let pwdResp = try? sendCommand(fd: controlFd, "PWD"), let parsed = parsePwd(pwdResp.message) {
            resolvedDir = parsed
        }

        let dataFd = try openPassiveDataConnection(fd: controlFd)
        defer { Darwin.close(dataFd) }

        let listResp = try sendCommand(fd: controlFd, "LIST")
        guard listResp.code < 400 else {
            throw NSError(domain: "FtpClient", code: listResp.code, userInfo: [NSLocalizedDescriptionKey: listResp.message])
        }

        var rawData = Data()
        var buf = [UInt8](repeating: 0, count: 16384)
        while true {
            let n = Darwin.recv(dataFd, &buf, buf.count, 0)
            if n <= 0 { break }
            rawData.append(contentsOf: buf[0..<n])
        }
        _ = try? readResponse(fd: controlFd)

        let text = String(data: rawData, encoding: .utf8) ?? String(data: rawData, encoding: .isoLatin1) ?? ""
        var items: [[String: Any]] = []
        for line in text.components(separatedBy: CharacterSet.newlines) {
            let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty { continue }
            if let parsed = parseListLine(trimmed, parentDir: resolvedDir) {
                items.append(parsed)
            }
        }

        items.sort { a, b in
            let ad = (a["isDirectory"] as? Bool) ?? false
            let bd = (b["isDirectory"] as? Bool) ?? false
            if ad != bd { return ad && !bd }
            return ((a["name"] as? String) ?? "").lowercased() < ((b["name"] as? String) ?? "").lowercased()
        }

        lock.lock()
        currentRemoteDir = resolvedDir
        lock.unlock()

        let parent: String? = resolvedDir == "/" ? nil : ((resolvedDir as NSString).deletingLastPathComponent.isEmpty ? "/" : (resolvedDir as NSString).deletingLastPathComponent)
        return (resolvedDir, parent, items)
    }

    func mkdir(dir: String, name: String) throws {
        guard controlFd >= 0 else { throw NSError(domain: "FtpClient", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not connected"]) }
        let full = joinRemote(dir: dir, name: name)
        let resp = try sendCommand(fd: controlFd, "MKD \(full)")
        guard resp.code < 400 else {
            throw NSError(domain: "FtpClient", code: resp.code, userInfo: [NSLocalizedDescriptionKey: resp.message])
        }
    }

    func rename(fromPath: String, toPath: String) throws {
        guard controlFd >= 0 else { throw NSError(domain: "FtpClient", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not connected"]) }
        let r1 = try sendCommand(fd: controlFd, "RNFR \(fromPath)")
        guard r1.code < 400 else { throw NSError(domain: "FtpClient", code: r1.code, userInfo: [NSLocalizedDescriptionKey: r1.message]) }
        let r2 = try sendCommand(fd: controlFd, "RNTO \(toPath)")
        guard r2.code < 400 else { throw NSError(domain: "FtpClient", code: r2.code, userInfo: [NSLocalizedDescriptionKey: r2.message]) }
    }

    func mkdirRecursive(remoteDirPath: String) {
        guard controlFd >= 0 else { return }
        let parts = remoteDirPath.split(separator: "/").map(String.init)
        var cur = ""
        for p in parts where !p.isEmpty {
            cur += "/\(p)"
            _ = try? sendCommand(fd: controlFd, "MKD \(cur)")
        }
    }

    func deleteItem(path: String, isDirectory: Bool) throws {
        guard controlFd >= 0 else { throw NSError(domain: "FtpClient", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not connected"]) }
        if !isDirectory {
            let resp = try sendCommand(fd: controlFd, "DELE \(path)")
            if resp.code < 400 { return }
        }
        if let rmd = try? sendCommand(fd: controlFd, "RMD \(path)"), rmd.code < 400 {
            return
        }
        // Recursive delete for non-empty remote directories
        let prevDir = currentRemoteDir
        let listed = (try? list(path: path).files) ?? []
        for child in listed {
            let cp = (child["path"] as? String) ?? ""
            let cDir = (child["isDirectory"] as? Bool) ?? false
            if !cp.isEmpty {
                try deleteItem(path: cp, isDirectory: cDir)
            }
        }
        if !prevDir.isEmpty && prevDir != path {
            _ = try? sendCommand(fd: controlFd, "CWD \(prevDir)")
            lock.lock()
            currentRemoteDir = prevDir
            lock.unlock()
        }
        let finalResp = try sendCommand(fd: controlFd, "RMD \(path)")
        guard finalResp.code < 400 else {
            throw NSError(domain: "FtpClient", code: finalResp.code, userInfo: [NSLocalizedDescriptionKey: finalResp.message])
        }
    }

    func deleteBatch(items: [[String: Any]]) throws -> Int {
        var count = 0
        for item in items {
            let path = (item["path"] as? String) ?? ""
            let isDir = (item["isDirectory"] as? Bool) ?? false
            if path.isEmpty { continue }
            try deleteItem(path: path, isDirectory: isDir)
            count += 1
        }
        return count
    }

    func downloadBytes(remotePath: String) throws -> Data {
        guard controlFd >= 0 else { throw NSError(domain: "FtpClient", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not connected"]) }
        let dataFd = try openPassiveDataConnection(fd: controlFd)
        defer { Darwin.close(dataFd) }
        let r = try sendCommand(fd: controlFd, "RETR \(remotePath)")
        guard r.code < 400 else {
            throw NSError(domain: "FtpClient", code: r.code, userInfo: [NSLocalizedDescriptionKey: r.message])
        }
        var data = Data()
        var buf = [UInt8](repeating: 0, count: 65536)
        while true {
            let n = Darwin.recv(dataFd, &buf, buf.count, 0)
            if n <= 0 { break }
            data.append(contentsOf: buf[0..<n])
        }
        _ = try? readResponse(fd: controlFd)
        return data
    }

    func transfer(direction: String, items: [Any], targetDir: String, onProgressBytes: ((Int64, Bool) -> Void)? = nil) throws -> Int {
        guard controlFd >= 0 else { throw NSError(domain: "FtpClient", code: 2, userInfo: [NSLocalizedDescriptionKey: "Not connected"]) }
        let batchStart = Date()
        let fm = FileManager.default
        defer {
            lock.lock()
            transferInfo = nil
            lock.unlock()
        }

        if direction == "download" {
            struct DownloadEntry { let remotePath: String; let destPath: String; let name: String; let size: Int64 }
            var plan: [DownloadEntry] = []
            let origDir = currentRemoteDir

            func walkRemote(rPath: String, isDirHint: Bool?, curLocalDir: String) {
                let name = (rPath as NSString).lastPathComponent
                var isDir = isDirHint ?? false
                if isDirHint == nil {
                    if let check = try? sendCommand(fd: controlFd, "CWD \(rPath)"), check.code < 400 {
                        isDir = true
                    }
                }
                if isDir {
                    let subLocal = (curLocalDir as NSString).appendingPathComponent(name)
                    try? fm.createDirectory(atPath: subLocal, withIntermediateDirectories: true)
                    let children = (try? list(path: rPath).files) ?? []
                    for c in children {
                        let cp = (c["path"] as? String) ?? ""
                        let cd = (c["isDirectory"] as? Bool) ?? false
                        if !cp.isEmpty { walkRemote(rPath: cp, isDirHint: cd, curLocalDir: subLocal) }
                    }
                } else {
                    var sz: Int64 = 0
                    if let sr = try? sendCommand(fd: controlFd, "SIZE \(rPath)"), sr.code == 213 {
                        sz = Int64(sr.message.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0
                    }
                    plan.append(DownloadEntry(remotePath: rPath, destPath: (curLocalDir as NSString).appendingPathComponent(name), name: name, size: sz))
                }
            }

            try? fm.createDirectory(atPath: targetDir, withIntermediateDirectories: true)
            for item in items {
                if let s = item as? String, !s.isEmpty {
                    walkRemote(rPath: s, isDirHint: nil, curLocalDir: targetDir)
                } else if let dict = item as? [String: Any], let p = dict["path"] as? String, !p.isEmpty {
                    let hint = dict["isDirectory"] as? Bool
                    walkRemote(rPath: p, isDirHint: hint, curLocalDir: targetDir)
                }
            }
            if !origDir.isEmpty {
                _ = try? sendCommand(fd: controlFd, "CWD \(origDir)")
                lock.lock()
                currentRemoteDir = origDir
                lock.unlock()
            }

            let totalFiles = plan.count
            let batchTotal = plan.reduce(Int64(0)) { $0 + $1.size }
            var completedBatch: Int64 = 0
            var count = 0

            for (idx, entry) in plan.enumerated() {
                let dataFd = try openPassiveDataConnection(fd: controlFd)
                let resp = try sendCommand(fd: controlFd, "RETR \(entry.remotePath)")
                guard resp.code < 400 else {
                    Darwin.close(dataFd)
                    throw NSError(domain: "FtpClient", code: resp.code, userInfo: [NSLocalizedDescriptionKey: resp.message])
                }
                fm.createFile(atPath: entry.destPath, contents: nil)
                guard let fh = FileHandle(forWritingAtPath: entry.destPath) else {
                    Darwin.close(dataFd)
                    throw NSError(domain: "FtpClient", code: 3, userInfo: [NSLocalizedDescriptionKey: "Cannot write local file \(entry.name)"])
                }
                var loaded: Int64 = 0
                var buf = [UInt8](repeating: 0, count: 65536)
                while true {
                    let n = Darwin.recv(dataFd, &buf, buf.count, 0)
                    if n <= 0 { break }
                    fh.write(Data(buf[0..<n]))
                    loaded += Int64(n)
                    onProgressBytes?(Int64(n), true)
                    let batchLoaded = completedBatch + loaded
                    let effTotal = max(batchTotal, batchLoaded)
                    let elapsed = max(0.05, Date().timeIntervalSince(batchStart))
                    lock.lock()
                    transferInfo = [
                        "direction": "download",
                        "fileName": entry.name,
                        "fileIndex": idx + 1,
                        "totalFiles": totalFiles,
                        "loaded": loaded,
                        "total": entry.size > 0 ? entry.size : loaded,
                        "batchLoaded": batchLoaded,
                        "batchTotal": effTotal,
                        "remainingBytes": max(Int64(0), effTotal - batchLoaded),
                        "speedBps": Int64(Double(batchLoaded) / elapsed)
                    ]
                    lock.unlock()
                }
                try? fh.close()
                Darwin.close(dataFd)
                _ = try? readResponse(fd: controlFd)
                completedBatch += loaded
                count += 1
            }
            return max(count, items.count)
        } else {
            struct UploadEntry { let localPath: String; let remotePath: String; let name: String; let size: Int64 }
            var plan: [UploadEntry] = []
            var dirsToEnsure: [String] = []

            func walkLocal(localPath: String, curRemote: String) {
                var isDir: ObjCBool = false
                guard fm.fileExists(atPath: localPath, isDirectory: &isDir) else { return }
                let name = (localPath as NSString).lastPathComponent
                if isDir.boolValue {
                    let subRemote = joinRemote(dir: curRemote, name: name)
                    if !dirsToEnsure.contains(subRemote) { dirsToEnsure.append(subRemote) }
                    let children = (try? fm.contentsOfDirectory(atPath: localPath)) ?? []
                    for child in children {
                        walkLocal(localPath: (localPath as NSString).appendingPathComponent(child), curRemote: subRemote)
                    }
                } else {
                    if curRemote != targetDir && !dirsToEnsure.contains(curRemote) {
                        dirsToEnsure.append(curRemote)
                    }
                    let attrs = try? fm.attributesOfItem(atPath: localPath)
                    let sz = (attrs?[.size] as? Int64) ?? 0
                    plan.append(UploadEntry(localPath: localPath, remotePath: joinRemote(dir: curRemote, name: name), name: name, size: sz))
                }
            }

            for item in items {
                if let s = item as? String, !s.isEmpty {
                    walkLocal(localPath: s, curRemote: targetDir)
                } else if let dict = item as? [String: Any], let p = dict["path"] as? String, !p.isEmpty {
                    walkLocal(localPath: p, curRemote: targetDir)
                }
            }

            for d in dirsToEnsure {
                mkdirRecursive(remoteDirPath: d)
            }

            let totalFiles = plan.count
            let batchTotal = plan.reduce(Int64(0)) { $0 + $1.size }
            var completedBatch: Int64 = 0
            var count = 0

            for (idx, entry) in plan.enumerated() {
                guard let fh = FileHandle(forReadingAtPath: entry.localPath) else { continue }
                let dataFd = try openPassiveDataConnection(fd: controlFd)
                let resp = try sendCommand(fd: controlFd, "STOR \(entry.remotePath)")
                guard resp.code < 400 else {
                    try? fh.close()
                    Darwin.close(dataFd)
                    throw NSError(domain: "FtpClient", code: resp.code, userInfo: [NSLocalizedDescriptionKey: resp.message])
                }
                var loaded: Int64 = 0
                while true {
                    let chunk = fh.readData(ofLength: 65536)
                    if chunk.isEmpty { break }
                    chunk.withUnsafeBytes { ptr in
                        if let base = ptr.baseAddress {
                            _ = Darwin.send(dataFd, base, chunk.count, 0)
                        }
                    }
                    loaded += Int64(chunk.count)
                    onProgressBytes?(Int64(chunk.count), false)
                    let batchLoaded = completedBatch + loaded
                    let effTotal = max(batchTotal, batchLoaded)
                    let elapsed = max(0.05, Date().timeIntervalSince(batchStart))
                    lock.lock()
                    transferInfo = [
                        "direction": "upload",
                        "fileName": entry.name,
                        "fileIndex": idx + 1,
                        "totalFiles": totalFiles,
                        "loaded": loaded,
                        "total": entry.size,
                        "batchLoaded": batchLoaded,
                        "batchTotal": effTotal,
                        "remainingBytes": max(Int64(0), effTotal - batchLoaded),
                        "speedBps": Int64(Double(batchLoaded) / elapsed)
                    ]
                    lock.unlock()
                }
                try? fh.close()
                Darwin.close(dataFd)
                _ = try? readResponse(fd: controlFd)
                completedBatch += loaded
                count += 1
            }
            return max(count, dirsToEnsure.count)
        }
    }

    private func openTcpConnection(host: String, port: Int, timeoutSec: Int) throws -> Int32 {
        var hints = addrinfo()
        hints.ai_family = AF_INET
        hints.ai_socktype = SOCK_STREAM
        var res: UnsafeMutablePointer<addrinfo>?
        let status = getaddrinfo(host, "\(port)", &hints, &res)
        guard status == 0, let first = res else {
            throw NSError(domain: "FtpClient", code: Int(status), userInfo: [NSLocalizedDescriptionKey: "Cannot resolve host \(host)"])
        }
        defer { freeaddrinfo(res) }

        let fd = Darwin.socket(first.pointee.ai_family, first.pointee.ai_socktype, first.pointee.ai_protocol)
        guard fd >= 0 else {
            throw NSError(domain: "FtpClient", code: Int(errno), userInfo: [NSLocalizedDescriptionKey: "Socket allocation failed"])
        }
        var yes: Int32 = 1
        setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, socklen_t(MemoryLayout<Int32>.size))
        var tv = timeval(tv_sec: timeoutSec, tv_usec: 0)
        setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))
        setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, socklen_t(MemoryLayout<timeval>.size))

        let connRes = Darwin.connect(fd, first.pointee.ai_addr, first.pointee.ai_addrlen)
        guard connRes == 0 else {
            let errCode = errno
            Darwin.close(fd)
            throw NSError(domain: "FtpClient", code: Int(errCode), userInfo: [NSLocalizedDescriptionKey: "Connection failed to \(host):\(port)"])
        }
        return fd
    }

    private func openPassiveDataConnection(fd: Int32) throws -> Int32 {
        let pasv = try sendCommand(fd: fd, "PASV")
        guard pasv.code == 227 else {
            throw NSError(domain: "FtpClient", code: pasv.code, userInfo: [NSLocalizedDescriptionKey: "PASV failed: \(pasv.message)"])
        }
        guard let openP = pasv.message.firstIndex(of: "("),
              let closeP = pasv.message.lastIndex(of: ")"),
              openP < closeP else {
            throw NSError(domain: "FtpClient", code: 4, userInfo: [NSLocalizedDescriptionKey: "Invalid PASV response"])
        }
        let tuple = pasv.message[pasv.message.index(after: openP)..<closeP]
        let nums = tuple.split(separator: ",").compactMap { Int($0.trimmingCharacters(in: .whitespaces)) }
        guard nums.count >= 6 else {
            throw NSError(domain: "FtpClient", code: 4, userInfo: [NSLocalizedDescriptionKey: "Malformed PASV address"])
        }
        var ip = "\(nums[0]).\(nums[1]).\(nums[2]).\(nums[3])"
        if ip == "0.0.0.0" || ip.hasPrefix("127.") {
            if let ch = connectedHost, ch != "127.0.0.1" { ip = ch }
        }
        let dPort = nums[4] * 256 + nums[5]
        return try openTcpConnection(host: ip, port: dPort, timeoutSec: 15)
    }

    private func writeLine(fd: Int32, _ text: String) -> Bool {
        let bytes = Array(text.utf8)
        let sent = bytes.withUnsafeBytes { Darwin.send(fd, $0.baseAddress, $0.count, 0) }
        return sent == bytes.count
    }

    private func sendCommand(fd: Int32, _ cmd: String) throws -> (code: Int, message: String) {
        guard writeLine(fd: fd, "\(cmd)\r\n") else {
            throw NSError(domain: "FtpClient", code: 5, userInfo: [NSLocalizedDescriptionKey: "Write error on control socket"])
        }
        return try readResponse(fd: fd)
    }

    private func readLineFromFd(_ fd: Int32) throws -> String {
        var tmp = [UInt8](repeating: 0, count: 4096)
        while true {
            if let nl = readBuf.range(of: Data([0x0A])) {
                let lineData = readBuf.subdata(in: 0..<nl.lowerBound)
                readBuf.removeSubrange(0..<nl.upperBound)
                return (String(data: lineData, encoding: .utf8) ?? "").trimmingCharacters(in: CharacterSet.newlines)
            }
            let n = Darwin.recv(fd, &tmp, tmp.count, 0)
            if n <= 0 {
                throw NSError(domain: "FtpClient", code: 6, userInfo: [NSLocalizedDescriptionKey: "FTP connection closed"])
            }
            readBuf.append(contentsOf: tmp[0..<n])
        }
    }

    private func readResponse(fd: Int32) throws -> (code: Int, message: String) {
        let first = try readLineFromFd(fd)
        guard first.count >= 3, let code = Int(first.prefix(3)) else {
            return (500, first)
        }
        var lines = [first]
        if first.count >= 4 && first[first.index(first.startIndex, offsetBy: 3)] == "-" {
            let prefix = "\(code) "
            while true {
                let next = try readLineFromFd(fd)
                lines.append(next)
                if next.hasPrefix(prefix) { break }
            }
        }
        return (code, lines.joined(separator: "\n"))
    }

    private func parsePwd(_ msg: String) -> String? {
        guard let q1 = msg.firstIndex(of: "\""),
              let q2 = msg[msg.index(after: q1)...].firstIndex(of: "\"") else { return nil }
        return String(msg[msg.index(after: q1)..<q2])
    }

    private func joinRemote(dir: String, name: String) -> String {
        if dir == "/" || dir.isEmpty { return "/\(name)" }
        return dir.hasSuffix("/") ? "\(dir)\(name)" : "\(dir)/\(name)"
    }

    private func parseListLine(_ line: String, parentDir: String) -> [String: Any]? {
        let tokens = line.split(separator: " ", maxSplits: 8, omittingEmptySubsequences: true)
        if tokens.count >= 9 && (tokens[0].hasPrefix("d") || tokens[0].hasPrefix("-") || tokens[0].hasPrefix("l")) {
            let isDir = tokens[0].hasPrefix("d")
            let size = Int64(tokens[4]) ?? 0
            let name = String(tokens[8])
            if name == "." || name == ".." { return nil }
            return [
                "name": name,
                "isDirectory": isDir,
                "size": isDir ? 0 : size,
                "mtime": Int64(Date().timeIntervalSince1970 * 1000),
                "path": joinRemote(dir: parentDir, name: name)
            ]
        }
        return nil
    }
}
