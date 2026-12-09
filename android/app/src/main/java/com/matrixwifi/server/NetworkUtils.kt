package com.matrixwifi.server

import android.content.Context
import android.os.Environment
import java.io.File
import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.Collections

data class NetworkIpInfo(val name: String, val address: String)
data class StorageVolumeInfo(val key: String, val name: String, val path: String)
data class FolderShortcut(val name: String, val path: String, val icon: String)
data class DiscoveredPeer(val name: String, val host: String, val port: Int)

object NetworkUtils {

    fun getNetworkIps(): List<NetworkIpInfo> {
        val result = mutableListOf<NetworkIpInfo>()
        try {
            val interfaces = Collections.list(NetworkInterface.getNetworkInterfaces())
            for (intf in interfaces) {
                if (!intf.isUp || intf.isLoopback) continue
                val lower = intf.name.lowercase()
                if (
                    lower.contains("rmnet") || lower.contains("ccmni") || lower.contains("pdp") ||
                    lower.contains("tun") || lower.contains("ppp") || lower.contains("dummy")
                ) continue
                val addrs = Collections.list(intf.inetAddresses)
                for (addr in addrs) {
                    if (!addr.isLoopbackAddress && addr is Inet4Address) {
                        val ip = addr.hostAddress ?: continue
                        if (ip.startsWith("169.254.")) continue
                        val label = when {
                            lower.contains("ap") || lower.contains("softap") || lower.contains("swlan") || ip.startsWith("192.168.43.") -> "Hotspot"
                            lower.contains("wlan") -> "Wi-Fi"
                            lower.contains("eth") -> "Ethernet"
                            lower.contains("rndis") || lower.contains("usb") -> "USB"
                            else -> intf.name
                        }
                        result.add(NetworkIpInfo(label, ip))
                    }
                }
            }
        } catch (_: Exception) {
        }

        // Prioritize Hotspot and Wi-Fi at the top
        return result.sortedWith(compareBy {
            when (it.name) {
                "Hotspot" -> 0
                "Wi-Fi" -> 1
                "Ethernet" -> 2
                else -> 3
            }
        })
    }

    fun getPrimaryIp(): String {
        return getNetworkIps().firstOrNull()?.address ?: "127.0.0.1"
    }

    fun getStorageVolumes(context: Context): List<StorageVolumeInfo> {
        val volumes = mutableListOf<StorageVolumeInfo>()
        val internalRoot = Environment.getExternalStorageDirectory()
        if (internalRoot != null && internalRoot.exists()) {
            volumes.add(StorageVolumeInfo("Internal", "Internal", internalRoot.absolutePath))
        }

        try {
            val dirs = context.getExternalFilesDirs(null)
            var sdIndex = 1
            for (dir in dirs) {
                if (dir == null) continue
                val abs = dir.absolutePath
                val marker = "/Android/data/"
                val idx = abs.indexOf(marker)
                val rootPath = if (idx > 0) abs.substring(0, idx) else continue
                if (internalRoot != null && rootPath == internalRoot.absolutePath) continue
                val f = File(rootPath)
                if (f.exists() && f.canRead()) {
                    val key = if (sdIndex == 1) "SDCard" else "SDCard$sdIndex"
                    volumes.add(StorageVolumeInfo(key, key, f.absolutePath))
                    sdIndex++
                }
            }
        } catch (_: Exception) {
        }

        if (volumes.isEmpty()) {
            volumes.add(StorageVolumeInfo("Files", "Files", context.filesDir.absolutePath))
        }
        return volumes
    }

    fun getShortcuts(context: Context): List<FolderShortcut> {
        val internal = Environment.getExternalStorageDirectory() ?: context.filesDir
        val candidates = listOf(
            FolderShortcut("Downloads", File(internal, "Download").absolutePath, "download"),
            FolderShortcut("Camera", File(internal, "DCIM").absolutePath, "image"),
            FolderShortcut("Pictures", File(internal, "Pictures").absolutePath, "image"),
            FolderShortcut("Documents", File(internal, "Documents").absolutePath, "document"),
            FolderShortcut("Internal Root", internal.absolutePath, "home")
        )
        return candidates.filter { File(it.path).exists() }
    }
}
