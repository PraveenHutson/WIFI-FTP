package com.matrixwifi.server

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.io.OutputStreamWriter
import java.io.PrintWriter
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.Locale
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

data class FtpReply(val code: Int, val message: String)

data class RemoteEntry(
    val name: String,
    val path: String,
    val isDirectory: Boolean,
    val size: Long,
    val dateStr: String,
    val permissions: String
)

class KotlinFtpClient(private val context: Context) {

    @Volatile private var controlSocket: Socket? = null
    @Volatile private var reader: BufferedReader? = null
    @Volatile private var writer: PrintWriter? = null
    @Volatile private var useTls: Boolean = false
    @Volatile private var host: String = ""
    @Volatile private var port: Int = 2121
    @Volatile private var user: String = "anonymous"
    @Volatile private var protocol: String = "ftp"
    @Volatile private var currentDir: String = "/"
    @Volatile var transferJson: JSONObject? = null

    private fun prefs() = context.getSharedPreferences("matrixwifi_client_profiles", Context.MODE_PRIVATE)

    fun loadProfiles(): JSONArray {
        val raw = prefs().getString("profiles", "[]") ?: "[]"
        return try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
    }

    fun saveProfile(profile: JSONObject): JSONArray {
        val list = loadProfiles()
        val id = profile.optString("id", "").ifBlank { "prof_${System.currentTimeMillis()}" }
        val pHost = profile.optString("host", "").trim()
        val pPort = profile.optInt("port", 2121)
        val pUser = profile.optString("user", "anonymous").trim()
        val pPass = profile.optString("password", "")
        val pProto = if (profile.optString("protocol", "ftp") == "ftps") "ftps" else "ftp"
        val pName = profile.optString("name", pHost).trim().ifBlank { pHost }
        val rawIcon = profile.optString("icon", "laptop")
        val pIcon = if (rawIcon in listOf("phone", "laptop", "server")) rawIcon else "laptop"

        val entry = JSONObject().apply {
            put("id", id)
            put("name", pName)
            put("protocol", pProto)
            put("host", pHost)
            put("port", pPort)
            put("user", pUser)
            put("password", pPass)
            put("icon", pIcon)
        }

        val updated = JSONArray()
        updated.put(entry)
        for (i in 0 until list.length()) {
            val item = list.optJSONObject(i) ?: continue
            val same = item.optString("id") == id ||
                (item.optString("host") == pHost && item.optInt("port") == pPort && item.optString("user") == pUser)
            if (!same) updated.put(item)
        }
        prefs().edit().putString("profiles", updated.toString()).apply()
        return updated
    }

    fun deleteProfile(id: String): JSONArray {
        val list = loadProfiles()
        val updated = JSONArray()
        for (i in 0 until list.length()) {
            val item = list.optJSONObject(i) ?: continue
            if (item.optString("id") != id) updated.put(item)
        }
        prefs().edit().putString("profiles", updated.toString()).apply()
        return updated
    }

    fun getStatus(): JSONObject {
        val connected = controlSocket != null && controlSocket?.isClosed == false && controlSocket?.isConnected == true
        return JSONObject().apply {
            put("connected", connected)
            put("host", if (connected) host else JSONObject.NULL)
            put("port", if (connected) port else JSONObject.NULL)
            put("protocol", protocol)
            put("user", if (connected) user else JSONObject.NULL)
            put("currentDir", currentDir)
            put("transfer", transferJson ?: JSONObject.NULL)
        }
    }

    private fun permissiveSslFactory(): SSLSocketFactory {
        val tm = arrayOf<TrustManager>(object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
            override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
        })
        val ctx = SSLContext.getInstance("TLS")
        ctx.init(null, tm, SecureRandom())
        return ctx.socketFactory
    }

    @Synchronized
    fun disconnect() {
        try {
            writer?.print("QUIT\r\n")
            writer?.flush()
        } catch (_: Exception) {
        }
        try { controlSocket?.close() } catch (_: Exception) {}
        controlSocket = null
        reader = null
        writer = null
        useTls = false
        transferJson = null
    }

    @Synchronized
    fun connect(cfg: JSONObject): JSONObject {
        disconnect()
        val targetHost = cfg.optString("host", "").trim()
        val targetPort = cfg.optInt("port", 2121)
        val targetProto = if (cfg.optString("protocol", "ftp") == "ftps") "ftps" else "ftp"
        val targetUser = cfg.optString("user", "anonymous").trim().ifBlank { "anonymous" }
        val targetPass = cfg.optString("password", "")

        if (targetHost.isEmpty()) throw IllegalArgumentException("Host address is required")

        val rawSock = Socket()
        rawSock.connect(InetSocketAddress(targetHost, targetPort), 12000)
        rawSock.soTimeout = 15000

        controlSocket = rawSock
        host = targetHost
        port = targetPort
        protocol = targetProto
        user = targetUser
        currentDir = "/"
        useTls = false

        reader = BufferedReader(InputStreamReader(rawSock.getInputStream(), StandardCharsets.UTF_8))
        writer = PrintWriter(OutputStreamWriter(rawSock.getOutputStream(), StandardCharsets.UTF_8), true)

        val welcome = readReply()
        if (welcome.code >= 400) {
            disconnect()
            throw IllegalStateException(welcome.message)
        }

        if (targetProto == "ftps") {
            val auth = sendCommand("AUTH TLS")
            if (auth.code >= 400) {
                disconnect()
                throw IllegalStateException("FTPS not supported: ${auth.message}")
            }
            val sslSock = permissiveSslFactory().createSocket(rawSock, targetHost, targetPort, true) as SSLSocket
            sslSock.startHandshake()
            controlSocket = sslSock
            useTls = true
            reader = BufferedReader(InputStreamReader(sslSock.getInputStream(), StandardCharsets.UTF_8))
            writer = PrintWriter(OutputStreamWriter(sslSock.getOutputStream(), StandardCharsets.UTF_8), true)
            try { sendCommand("PBSZ 0") } catch (_: Exception) {}
            try { sendCommand("PROT P") } catch (_: Exception) {}
        }

        val userRes = sendCommand("USER $targetUser")
        if (userRes.code == 331) {
            val effectivePass = if (targetPass.isEmpty() && (targetUser.equals("anonymous", true) || targetUser.equals("guest", true))) {
                "anonymous@"
            } else targetPass
            val passRes = sendCommand("PASS $effectivePass")
            if (passRes.code >= 400) {
                disconnect()
                throw IllegalStateException("Login rejected (530): verify Username & Password on $targetHost")
            }
        } else if (userRes.code >= 400) {
            disconnect()
            throw IllegalStateException(userRes.message)
        }

        try { sendCommand("OPTS UTF8 ON") } catch (_: Exception) {}
        try { sendCommand("TYPE I") } catch (_: Exception) {}
        try {
            val pwd = sendCommand("PWD")
            if (pwd.code == 257) {
                val m = Regex("\"([^\"]+)\"").find(pwd.message)
                if (m != null) currentDir = m.groupValues[1]
            }
        } catch (_: Exception) {
        }

        return getStatus()
    }

    private fun readReply(): FtpReply {
        val r = reader ?: throw IllegalStateException("Not connected")
        val firstLine = r.readLine() ?: throw IllegalStateException("Connection closed by server")
        if (firstLine.length < 4) return FtpReply(0, firstLine)
        val codeStr = firstLine.substring(0, 3)
        val code = codeStr.toIntOrNull() ?: 0
        if (firstLine[3] == '-') {
            val sb = StringBuilder(firstLine.substring(4))
            while (true) {
                val next = r.readLine() ?: break
                sb.append('\n').append(next)
                if (next.startsWith("$codeStr ")) break
            }
            return FtpReply(code, sb.toString())
        }
        return FtpReply(code, firstLine.substring(4).trim())
    }

    private fun sendCommand(cmd: String): FtpReply {
        val w = writer ?: throw IllegalStateException("Not connected")
        w.print("$cmd\r\n")
        w.flush()
        return readReply()
    }

    private fun openDataSocket(): Socket {
        val pasv = sendCommand("PASV")
        if (pasv.code != 227) throw IllegalStateException("PASV failed: ${pasv.message}")
        val m = Regex("\\((\\d+),(\\d+),(\\d+),(\\d+),(\\d+),(\\d+)\\)").find(pasv.message)
            ?: throw IllegalStateException("Invalid PASV reply: ${pasv.message}")
        val p1 = m.groupValues[5].toInt()
        val p2 = m.groupValues[6].toInt()
        val dataPort = p1 * 256 + p2

        return if (useTls) {
            val s = permissiveSslFactory().createSocket(host, dataPort) as SSLSocket
            s.soTimeout = 20000
            s.startHandshake()
            s
        } else {
            val s = Socket()
            s.connect(InetSocketAddress(host, dataPort), 15000)
            s.soTimeout = 20000
            s
        }
    }

    private fun normalizeRemote(target: String?): String {
        if (target.isNullOrBlank() || target == "/") return "/"
        val clean = target.replace("\\", "/").trim()
        val abs = if (clean.startsWith("/")) clean else "/$clean"
        val stack = ArrayDeque<String>()
        for (part in abs.split("/")) {
            if (part.isEmpty() || part == ".") continue
            if (part == "..") {
                if (stack.isNotEmpty()) stack.removeLast()
            } else {
                stack.addLast(part)
            }
        }
        return "/" + stack.joinToString("/")
    }

    @Synchronized
    fun list(targetDir: String?): JSONObject {
        val dir = normalizeRemote(targetDir ?: currentDir)
        val cwd = sendCommand("CWD $dir")
        if (cwd.code >= 400) throw IllegalStateException(cwd.message)
        currentDir = dir

        val dataSock = openDataSocket()
        val listRes = sendCommand("LIST")
        if (listRes.code >= 400) {
            try { dataSock.close() } catch (_: Exception) {}
            throw IllegalStateException(listRes.message)
        }

        val baos = ByteArrayOutputStream()
        dataSock.getInputStream().use { input ->
            val buf = ByteArray(16384)
            var r: Int
            while (input.read(buf).also { r = it } != -1) {
                baos.write(buf, 0, r)
            }
        }
        try { dataSock.close() } catch (_: Exception) {}
        readReply()

        val raw = String(baos.toByteArray(), StandardCharsets.UTF_8)
        val parsed = parseList(raw, dir)
        val arr = JSONArray()
        for (item in parsed) {
            arr.put(JSONObject().apply {
                put("name", item.name)
                put("path", item.path)
                put("isDirectory", item.isDirectory)
                put("size", item.size)
                put("dateStr", item.dateStr)
                put("permissions", item.permissions)
            })
        }

        val parts = dir.split("/").filter { it.isNotEmpty() }
        val parentDir: Any = if (parts.isEmpty()) JSONObject.NULL else ("/" + parts.dropLast(1).joinToString("/"))

        return JSONObject().apply {
            put("success", true)
            put("currentDir", dir)
            put("parentDir", parentDir)
            put("files", arr)
        }
    }

    private fun parseList(raw: String, dir: String): List<RemoteEntry> {
        val unixRegex = Regex("^([dl\\-][rwxstST\\-]{9})\\s+\\d+\\s+\\S+\\s+\\S+\\s+(\\d+)\\s+([A-Za-z]{3}\\s+\\d+\\s+[\\d:]+)\\s+(.+)$")
        val dosRegex = Regex("^(\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}[AP]M)\\s+(<DIR>|\\d+)\\s+(.+)$", RegexOption.IGNORE_CASE)
        val list = mutableListOf<RemoteEntry>()

        for (rawLine in raw.split("\n")) {
            val line = rawLine.trim()
            if (line.isEmpty()) continue
            val u = unixRegex.find(line)
            if (u != null) {
                val perms = u.groupValues[1]
                val name = u.groupValues[4].trim()
                if (name == "." || name == "..") continue
                val isDir = perms.startsWith("d") || perms.startsWith("l")
                val full = if (dir == "/") "/$name" else "$dir/$name"
                list.add(RemoteEntry(name, full, isDir, u.groupValues[2].toLongOrNull() ?: 0L, u.groupValues[3].trim(), perms))
                continue
            }
            val d = dosRegex.find(line)
            if (d != null) {
                val name = d.groupValues[3].trim()
                if (name == "." || name == "..") continue
                val isDir = d.groupValues[2].equals("<DIR>", ignoreCase = true)
                val full = if (dir == "/") "/$name" else "$dir/$name"
                list.add(RemoteEntry(name, full, isDir, if (isDir) 0L else (d.groupValues[2].toLongOrNull() ?: 0L), d.groupValues[1], if (isDir) "drwxr-xr-x" else "-rw-r--r--"))
            }
        }
        return list.sortedWith(compareBy<RemoteEntry>({ !it.isDirectory }, { it.name.lowercase(Locale.US) }))
    }

    @Synchronized
    fun mkdir(path: String) {
        val res = sendCommand("MKD ${normalizeRemote(path)}")
        if (res.code >= 400) throw IllegalStateException(res.message)
    }

    @Synchronized
    fun rename(oldPath: String, newPath: String) {
        val r1 = sendCommand("RNFR ${normalizeRemote(oldPath)}")
        if (r1.code >= 400) throw IllegalStateException(r1.message)
        val r2 = sendCommand("RNTO ${normalizeRemote(newPath)}")
        if (r2.code >= 400) throw IllegalStateException(r2.message)
    }

    @Synchronized
    fun mkdirRecursive(remoteDirPath: String) {
        val norm = normalizeRemote(remoteDirPath)
        if (norm == "/") return
        var cur = ""
        for (part in norm.split("/").filter { it.isNotEmpty() }) {
            cur += "/$part"
            try { sendCommand("MKD $cur") } catch (_: Exception) {}
        }
    }

    @Synchronized
    fun delete(path: String, isDir: Boolean) {
        val norm = normalizeRemote(path)
        if (!isDir) {
            val res = sendCommand("DELE $norm")
            if (res.code < 400) return
        }
        val rmd = try { sendCommand("RMD $norm") } catch (_: Exception) { null }
        if (rmd != null && rmd.code < 400) return

        // Non-empty directory: list children and delete recursively
        val prevDir = currentDir
        val listed = try { list(norm).optJSONArray("files") ?: JSONArray() } catch (_: Exception) { JSONArray() }
        for (i in 0 until listed.length()) {
            val child = listed.optJSONObject(i) ?: continue
            delete(child.optString("path", ""), child.optBoolean("isDirectory", false))
        }
        if (prevDir.isNotEmpty() && prevDir != norm) {
            try {
                sendCommand("CWD $prevDir")
                currentDir = prevDir
            } catch (_: Exception) {}
        }
        val finalRes = sendCommand("RMD $norm")
        if (finalRes.code >= 400) throw IllegalStateException(finalRes.message)
    }

    @Synchronized
    fun deleteBatch(items: JSONArray): Int {
        var count = 0
        for (i in 0 until items.length()) {
            val obj = items.optJSONObject(i)
            val path = obj?.optString("path", "") ?: items.optString(i, "")
            val isDir = obj?.optBoolean("isDirectory", false) ?: false
            if (path.isBlank()) continue
            delete(path, isDir)
            count++
        }
        return count
    }

    @Synchronized
    fun transferBatch(direction: String, items: JSONArray, targetDir: String): JSONObject {
        val batchStartTime = System.currentTimeMillis()
        val results = JSONArray()

        if (direction == "download") {
            data class DownloadPlanItem(val remotePath: String, val destPath: String, val name: String, val size: Long)
            val plan = mutableListOf<DownloadPlanItem>()
            val origDir = currentDir

            fun walkRemote(rPath: String, isDirHint: Boolean?, curLocalDir: String) {
                val norm = normalizeRemote(rPath)
                val name = norm.substringAfterLast('/')
                var isDir = isDirHint ?: false
                if (isDirHint == null) {
                    val cwdCheck = try { sendCommand("CWD $norm") } catch (_: Exception) { null }
                    isDir = cwdCheck != null && cwdCheck.code < 400
                }
                if (isDir) {
                    val subLocal = File(curLocalDir, name).absolutePath
                    File(subLocal).mkdirs()
                    val children = try { list(norm).optJSONArray("files") ?: JSONArray() } catch (_: Exception) { JSONArray() }
                    for (i in 0 until children.length()) {
                        val c = children.optJSONObject(i) ?: continue
                        walkRemote(c.optString("path", ""), c.optBoolean("isDirectory", false), subLocal)
                    }
                } else {
                    var sz = 0L
                    try {
                        val sr = sendCommand("SIZE $norm")
                        if (sr.code == 213) sz = sr.message.trim().toLongOrNull() ?: 0L
                    } catch (_: Exception) {}
                    plan.add(DownloadPlanItem(norm, File(curLocalDir, name).absolutePath, name, sz))
                }
            }

            File(targetDir).mkdirs()
            for (i in 0 until items.length()) {
                val obj = items.optJSONObject(i)
                val p = obj?.optString("path", "") ?: items.optString(i, "")
                val hint: Boolean? = if (obj != null && obj.has("isDirectory")) obj.optBoolean("isDirectory", false) else null
                if (p.isNotBlank()) walkRemote(p, hint, targetDir)
            }
            if (origDir.isNotEmpty()) {
                try {
                    sendCommand("CWD $origDir")
                    currentDir = origDir
                } catch (_: Exception) {}
            }

            val totalFiles = plan.size
            val batchTotal = plan.sumOf { it.size }
            var completedBatch = 0L

            for ((idx, entry) in plan.withIndex()) {
                val r = downloadOne(entry.remotePath, entry.destPath, entry.name, entry.size, idx + 1, totalFiles, completedBatch, batchTotal, batchStartTime)
                completedBatch += r.optLong("size", 0L)
                results.put(r)
            }
            return JSONObject().put("success", true).put("count", maxOf(results.length(), items.length())).put("filesTransferred", results.length()).put("results", results)
        } else {
            data class UploadPlanItem(val localFile: File, val remotePath: String, val size: Long)
            val plan = mutableListOf<UploadPlanItem>()
            val dirsToEnsure = linkedSetOf<String>()
            val baseRemote = normalizeRemote(targetDir)

            fun walkLocal(f: File, curRemote: String) {
                if (!f.exists()) return
                if (f.isDirectory) {
                    val subRemote = if (curRemote == "/") "/${f.name}" else "$curRemote/${f.name}"
                    dirsToEnsure.add(subRemote)
                    f.listFiles()?.forEach { child -> walkLocal(child, subRemote) }
                } else if (f.isFile) {
                    if (curRemote != baseRemote) dirsToEnsure.add(curRemote)
                    val rp = if (curRemote == "/") "/${f.name}" else "$curRemote/${f.name}"
                    plan.add(UploadPlanItem(f, rp, f.length()))
                }
            }

            for (i in 0 until items.length()) {
                val obj = items.optJSONObject(i)
                val p = obj?.optString("path", "") ?: items.optString(i, "")
                if (p.isNotBlank()) walkLocal(File(p), baseRemote)
            }

            for (d in dirsToEnsure) mkdirRecursive(d)
            val totalFiles = plan.size
            val batchTotal = plan.sumOf { it.size }
            var completedBatch = 0L

            for ((idx, entry) in plan.withIndex()) {
                val r = uploadOne(entry.localFile, entry.remotePath, idx + 1, totalFiles, completedBatch, batchTotal, batchStartTime)
                completedBatch += r.optLong("size", 0L)
                results.put(r)
            }
            return JSONObject().put("success", true).put("count", maxOf(results.length(), dirsToEnsure.size)).put("filesTransferred", results.length()).put("results", results)
        }
    }

    private fun downloadOne(
        remotePath: String,
        destPath: String,
        fileName: String,
        knownSize: Long,
        fileIndex: Int,
        totalFiles: Int,
        completedBatch: Long,
        batchTotal: Long,
        batchStartTime: Long
    ): JSONObject {
        val target = normalizeRemote(remotePath)
        val destFile = File(destPath)
        destFile.parentFile?.mkdirs()

        var totalSize = knownSize
        if (totalSize <= 0L) {
            try {
                val sizeRes = sendCommand("SIZE $target")
                if (sizeRes.code == 213) totalSize = sizeRes.message.trim().toLongOrNull() ?: 0L
            } catch (_: Exception) {}
        }

        val dataSock = openDataSocket()
        val retr = sendCommand("RETR $target")
        if (retr.code >= 400) {
            try { dataSock.close() } catch (_: Exception) {}
            throw IllegalStateException(retr.message)
        }

        var loaded = 0L
        val effectiveBatchTotal = maxOf(batchTotal, completedBatch + totalSize)
        try {
            BufferedInputStream(dataSock.getInputStream()).use { input ->
                BufferedOutputStream(FileOutputStream(destFile)).use { output ->
                    val buf = ByteArray(65536)
                    var r: Int
                    while (input.read(buf).also { r = it } != -1) {
                        output.write(buf, 0, r)
                        loaded += r
                        val batchLoaded = completedBatch + loaded
                        val effTotal = maxOf(effectiveBatchTotal, batchLoaded)
                        val elapsed = maxOf(0.05, (System.currentTimeMillis() - batchStartTime) / 1000.0)
                        transferJson = JSONObject().apply {
                            put("direction", "download")
                            put("fileName", fileName)
                            put("fileIndex", fileIndex)
                            put("totalFiles", totalFiles)
                            put("loaded", loaded)
                            put("total", if (totalSize > 0) totalSize else loaded)
                            put("batchLoaded", batchLoaded)
                            put("batchTotal", effTotal)
                            put("remainingBytes", maxOf(0L, effTotal - batchLoaded))
                            put("speedBps", (batchLoaded / elapsed).toLong())
                        }
                    }
                    output.flush()
                }
            }
            try { dataSock.close() } catch (_: Exception) {}
            readReply()
        } finally {
            transferJson = null
        }
        return JSONObject().put("success", true).put("fileName", fileName).put("size", loaded)
    }

    private fun uploadOne(
        src: File,
        remoteTarget: String,
        fileIndex: Int,
        totalFiles: Int,
        completedBatch: Long,
        batchTotal: Long,
        batchStartTime: Long
    ): JSONObject {
        val totalSize = src.length()
        val dataSock = openDataSocket()
        val stor = sendCommand("STOR $remoteTarget")
        if (stor.code >= 400) {
            try { dataSock.close() } catch (_: Exception) {}
            throw IllegalStateException(stor.message)
        }

        var loaded = 0L
        val effectiveBatchTotal = maxOf(batchTotal, completedBatch + totalSize)
        try {
            BufferedInputStream(FileInputStream(src)).use { input ->
                BufferedOutputStream(dataSock.getOutputStream()).use { output ->
                    val buf = ByteArray(65536)
                    var r: Int
                    while (input.read(buf).also { r = it } != -1) {
                        output.write(buf, 0, r)
                        loaded += r
                        val batchLoaded = completedBatch + loaded
                        val effTotal = maxOf(effectiveBatchTotal, batchLoaded)
                        val elapsed = maxOf(0.05, (System.currentTimeMillis() - batchStartTime) / 1000.0)
                        transferJson = JSONObject().apply {
                            put("direction", "upload")
                            put("fileName", src.name)
                            put("fileIndex", fileIndex)
                            put("totalFiles", totalFiles)
                            put("loaded", loaded)
                            put("total", totalSize)
                            put("batchLoaded", batchLoaded)
                            put("batchTotal", effTotal)
                            put("remainingBytes", maxOf(0L, effTotal - batchLoaded))
                            put("speedBps", (batchLoaded / elapsed).toLong())
                        }
                    }
                    output.flush()
                }
            }
            try { dataSock.close() } catch (_: Exception) {}
            readReply()
        } finally {
            transferJson = null
        }
        return JSONObject().put("success", true).put("fileName", src.name).put("size", loaded)
    }

    @Synchronized
    fun downloadToLocal(remotePath: String, localDir: String): JSONObject {
        val target = normalizeRemote(remotePath)
        val fileName = target.substringAfterLast('/')
        return downloadOne(target, File(localDir, fileName).absolutePath, fileName, 0L, 1, 1, 0L, 0L, System.currentTimeMillis())
    }

    @Synchronized
    fun uploadFromLocal(localPath: String, remoteDir: String): JSONObject {
        val src = File(localPath)
        val normDir = normalizeRemote(remoteDir)
        val remoteTarget = if (normDir == "/") "/${src.name}" else "$normDir/${src.name}"
        return uploadOne(src, remoteTarget, 1, 1, 0L, src.length(), System.currentTimeMillis())
    }

    @Synchronized
    fun streamRemotePreview(remotePath: String, out: OutputStream, mime: String) {
        val target = normalizeRemote(remotePath)
        var totalSize = 0L
        try {
            val sizeRes = sendCommand("SIZE $target")
            if (sizeRes.code == 213) totalSize = sizeRes.message.trim().toLongOrNull() ?: 0L
        } catch (_: Exception) {
        }

        val dataSock = openDataSocket()
        val retr = sendCommand("RETR $target")
        if (retr.code >= 400) {
            try { dataSock.close() } catch (_: Exception) {}
            throw IllegalStateException(retr.message)
        }

        val lenHdr = if (totalSize > 0) "Content-Length: $totalSize\r\n" else ""
        val hdr = (
            "HTTP/1.1 200 OK\r\n" +
            "Content-Type: $mime\r\n" +
            lenHdr +
            "Content-Disposition: inline\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n"
        ).toByteArray(StandardCharsets.UTF_8)
        out.write(hdr)
        dataSock.getInputStream().use { input ->
            val buf = ByteArray(65536)
            var r: Int
            while (input.read(buf).also { r = it } != -1) {
                out.write(buf, 0, r)
            }
        }
        out.flush()
        try { dataSock.close() } catch (_: Exception) {}
        try { readReply() } catch (_: Exception) {}
    }
}
