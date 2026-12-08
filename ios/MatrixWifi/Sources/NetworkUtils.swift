import Foundation
import Darwin

struct NetworkIpInfo {
    let name: String
    let address: String
}

struct StorageVolumeInfo {
    let key: String
    let name: String
    let path: String
}

struct FolderShortcut {
    let name: String
    let path: String
    let icon: String
}

struct DiscoveredPeer {
    let name: String
    let host: String
    let port: Int
}

enum NetworkUtils {
    static let appGroupId = "group.com.matrixwifi.serverclient"

    static func getNetworkIps() -> [NetworkIpInfo] {
        var result: [NetworkIpInfo] = []
        var ifaddrPtr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddrPtr) == 0, let firstAddr = ifaddrPtr else {
            return []
        }
        defer { freeifaddrs(ifaddrPtr) }

        var ptr: UnsafeMutablePointer<ifaddrs>? = firstAddr
        while let current = ptr {
            let flags = Int32(current.pointee.ifa_flags)
            let isUp = (flags & IFF_UP) != 0
            let isLoopback = (flags & IFF_LOOPBACK) != 0

            if isUp && !isLoopback, let addr = current.pointee.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET) {
                var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                let res = getnameinfo(
                    addr,
                    socklen_t(addr.pointee.sa_len),
                    &hostname,
                    socklen_t(hostname.count),
                    nil,
                    0,
                    NI_NUMERICHOST
                )
                if res == 0 {
                    let ip = String(cString: hostname)
                    let ifName = String(cString: current.pointee.ifa_name).lowercased()
                    if !ip.hasPrefix("169.254.") && !ifName.hasPrefix("pdp_ip") && !ifName.hasPrefix("utun") {
                        let label: String
                        if ifName.hasPrefix("bridge") || ifName.hasPrefix("ap") {
                            label = "Hotspot"
                        } else if ifName.hasPrefix("en") {
                            label = "Wi-Fi"
                        } else {
                            label = ifName
                        }
                        result.append(NetworkIpInfo(name: label, address: ip))
                    }
                }
            }
            ptr = current.pointee.ifa_next
        }

        return result.sorted { a, b in
            func rank(_ n: String) -> Int {
                switch n {
                case "Hotspot": return 0
                case "Wi-Fi": return 1
                default: return 2
                }
            }
            return rank(a.name) < rank(b.name)
        }
    }

    static func getPrimaryIp() -> String {
        return getNetworkIps().first?.address ?? "127.0.0.1"
    }

    static func documentsDir() -> URL {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
        let fm = FileManager.default
        let downloads = docs.appendingPathComponent("Downloads")
        let media = docs.appendingPathComponent("Media")
        try? fm.createDirectory(at: downloads, withIntermediateDirectories: true)
        try? fm.createDirectory(at: media, withIntermediateDirectories: true)
        return docs
    }

    static func sharedInboxDir() -> URL {
        let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId)
            ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let inbox = base.appendingPathComponent("shared_inbox")
        try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
        return inbox
    }

    static func getStorageVolumes() -> [StorageVolumeInfo] {
        let docs = documentsDir()
        let inbox = sharedInboxDir()
        return [
            StorageVolumeInfo(key: "iPhoneFiles", name: "iPhone Files", path: docs.path),
            StorageVolumeInfo(key: "SharedInbox", name: "Gallery Share", path: inbox.path)
        ]
    }

    static func getShortcuts() -> [FolderShortcut] {
        let docs = documentsDir()
        let downloads = docs.appendingPathComponent("Downloads")
        let media = docs.appendingPathComponent("Media")
        let inbox = sharedInboxDir()
        let items = [
            FolderShortcut(name: "Downloads", path: downloads.path, icon: "download"),
            FolderShortcut(name: "Media", path: media.path, icon: "image"),
            FolderShortcut(name: "Gallery Share", path: inbox.path, icon: "image"),
            FolderShortcut(name: "iPhone Root", path: docs.path, icon: "home")
        ]
        return items.filter { FileManager.default.fileExists(atPath: $0.path) }
    }
}
