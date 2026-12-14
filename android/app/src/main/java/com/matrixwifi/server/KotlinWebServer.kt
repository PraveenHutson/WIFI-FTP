package com.matrixwifi.server

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class KotlinWebServer(
    private val context: Context,
    private val ftpServer: KotlinFtpServer,
    private val port: Int = 8080,
    private val peersProvider: () -> List<DiscoveredPeer>
) {
    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private val executor = Executors.newCachedThreadPool()
    private val sseStreams = CopyOnWriteArrayList<OutputStream>()
    private val clipboardItems = CopyOnWriteArrayList<JSONObject>()
    private val ftpClient = KotlinFtpClient(context)

    @Synchronized
    fun start() {
        if (running.get()) return
        val ss = ServerSocket(port, 50, InetAddress.getByName("0.0.0.0"))
        serverSocket = ss
        running.set(true)

        executor.execute {
            while (running.get() && !ss.isClosed) {
                try {
                    val client = ss.accept()
                    executor.execute { handleHttp(client) }
                } catch (_: Exception) {
                    if (!running.get()) break
                }
            }
        }
    }

    @Synchronized
    fun stop() {
        if (!running.getAndSet(false)) return
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
        for (out in sseStreams) {
            try { out.close() } catch (_: Exception) {}
        }
        sseStreams.clear()
    }

    fun broadcastSse(event: String, data: JSONObject) {
        if (sseStreams.isEmpty()) return
        val payload = "event: $event\ndata: ${data}\n\n".toByteArray(StandardCharsets.UTF_8)
        for (out in sseStreams) {
            try {
                synchronized(out) {
                    out.write(payload)
                    out.flush()
                }
            } catch (_: Exception) {
                sseStreams.remove(out)
                try { out.close() } catch (_: Exception) {}
            }
        }
    }

    private fun handleHttp(socket: Socket) {
        try {
            val rawIn = BufferedInputStream(socket.getInputStream())
            val out = BufferedOutputStream(socket.getOutputStream())

            val requestLine = readAsciiLine(rawIn) ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            val fullTarget = parts[1]

            val headers = mutableMapOf<String, String>()
            while (true) {
                val h = readAsciiLine(rawIn) ?: break
                if (h.isEmpty()) break
                val colon = h.indexOf(':')
                if (colon > 0) {
                    val key = h.substring(0, colon).trim().lowercase()
                    val value = h.substring(colon + 1).trim()
                    headers[key] = value
                }
            }

            if (method == "OPTIONS") {
                sendHeaders(out, 204, "No Content", "text/plain", 0)
                return
            }

            val qIdx = fullTarget.indexOf('?')
            val pathname = if (qIdx >= 0) fullTarget.substring(0, qIdx) else fullTarget
            val queryString = if (qIdx >= 0) fullTarget.substring(qIdx + 1) else ""
            val params = parseQuery(queryString)

            if (pathname == "/api/login" && method == "POST") {
                val bodyStr = String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8)
                val body = JSONObject(bodyStr.ifBlank { "{}" })
                val u = body.optString("user", "")
                val pw = body.optString("password", "")
                if (u.trim().equals(ftpServer.username.trim(), ignoreCase = true) && pw == ftpServer.password) {
                    val token = getAuthToken()
                    val jsonBytes = JSONObject().put("success", true).put("token", token).toString().toByteArray(StandardCharsets.UTF_8)
                    val hdr = (
                        "HTTP/1.1 200 OK\r\n" +
                        "Content-Type: application/json; charset=utf-8\r\n" +
                        "Content-Length: ${jsonBytes.size}\r\n" +
                        "Set-Cookie: matrix_token=$token; Path=/; SameSite=Lax\r\n" +
                        "Access-Control-Allow-Origin: *\r\n" +
                        "Connection: close\r\n\r\n"
                    ).toByteArray(StandardCharsets.UTF_8)
                    out.write(hdr)
                    out.write(jsonBytes)
                    out.flush()
                } else {
                    sendJson(out, 401, JSONObject().put("success", false).put("error", "Invalid username or password"))
                }
                return
            }

            if (pathname == "/api/logout" && method == "POST") {
                val jsonBytes = JSONObject().put("success", true).toString().toByteArray(StandardCharsets.UTF_8)
                val hdr = (
                    "HTTP/1.1 200 OK\r\n" +
                    "Content-Type: application/json; charset=utf-8\r\n" +
                    "Content-Length: ${jsonBytes.size}\r\n" +
                    "Set-Cookie: matrix_token=; Path=/; Max-Age=0; SameSite=Lax\r\n" +
                    "Access-Control-Allow-Origin: *\r\n" +
                    "Connection: close\r\n\r\n"
                ).toByteArray(StandardCharsets.UTF_8)
                out.write(hdr)
                out.write(jsonBytes)
                out.flush()
                return
            }

            if (pathname == "/api/status" && method == "GET") {
                sendJson(out, 200, buildStatusJson(socket, headers, params))
                return
            }

            if (pathname.startsWith("/api/") && !isAuthorized(socket, headers, params)) {
                sendJson(out, 401, JSONObject().put("error", "Authentication required").put("authRequired", true))
                return
            }

            if (pathname == "/api/events") {
                val hdr = (
                    "HTTP/1.1 200 OK\r\n" +
                    "Content-Type: text/event-stream\r\n" +
                    "Cache-Control: no-cache\r\n" +
                    "Connection: keep-alive\r\n" +
                    "Access-Control-Allow-Origin: *\r\n\r\n: connected\n\n"
                ).toByteArray(StandardCharsets.UTF_8)
                out.write(hdr)
                out.flush()
                sseStreams.add(out)
                // Keep thread blocked while SSE client stays open
                while (running.get() && !socket.isClosed) {
                    Thread.sleep(15000)
                    try {
                        synchronized(out) {
                            out.write(": ping\n\n".toByteArray(StandardCharsets.UTF_8))
                            out.flush()
                        }
                    } catch (_: Exception) {
                        break
                    }
                }
                sseStreams.remove(out)
                return
            }

            when {
                pathname.startsWith("/api/client/") -> {
                    handleClientRoute(pathname, method, rawIn, headers, params, out)
                }

                pathname == "/api/peers" && method == "GET" -> {
                    val arr = JSONArray()
                    for (peer in peersProvider()) {
                        arr.put(JSONObject().apply {
                            put("name", peer.name)
                            put("host", peer.host)
                            put("port", peer.port)
                            put("webUrl", "http://${peer.host}:8080")
                            put("ftpUrl", "ftp://${peer.host}:${peer.port}")
                        })
                    }
                    sendJson(out, 200, JSONObject().put("peers", arr))
                }

                pathname == "/api/clipboard" && method == "GET" -> {
                    val arr = JSONArray()
                    for (it in clipboardItems) arr.put(it)
                    val resJson = JSONObject().put("items", arr)
                    if (clipboardItems.isNotEmpty()) resJson.put("latest", clipboardItems[0])
                    sendJson(out, 200, resJson)
                }

                pathname == "/api/clipboard" && method == "POST" -> {
                    val bodyStr = String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8)
                    val parsed = JSONObject(bodyStr.ifBlank { "{}" })
                    val text = parsed.optString("text", "").trim()
                    if (text.isEmpty()) {
                        sendJson(out, 400, JSONObject().put("error", "Text cannot be empty"))
                    } else {
                        val safeText = if (text.length > 65536) text.substring(0, 65536) else text
                        val senderDefault = if (isLocalRequest(socket)) "Host" else (socket.inetAddress?.hostAddress ?: "Peer")
                        val sender = parsed.optString("sender", senderDefault).take(48)
                        val timeFmt = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())
                        val item = JSONObject().apply {
                            put("id", UUID.randomUUID().toString().take(12))
                            put("text", safeText)
                            put("sender", sender)
                            put("timestamp", timeFmt)
                        }
                        val next = mutableListOf<JSONObject>()
                        next.add(item)
                        for (existing in clipboardItems) {
                            if (existing.optString("text") != safeText && next.size < 15) {
                                next.add(existing)
                            }
                        }
                        clipboardItems.clear()
                        clipboardItems.addAll(next)
                        val arr = JSONArray()
                        for (it in clipboardItems) arr.put(it)
                        broadcastSse("clipboard", JSONObject().put("item", item).put("items", arr))
                        sendJson(out, 200, JSONObject().put("success", true).put("item", item).put("items", arr))
                    }
                }

                pathname == "/api/clipboard" && method == "DELETE" -> {
                    clipboardItems.clear()
                    broadcastSse("clipboard", JSONObject().put("items", JSONArray()))
                    sendJson(out, 200, JSONObject().put("success", true).put("items", JSONArray()))
                }

                pathname == "/api/diagnose" && method == "GET" -> {
                    sendJson(out, 200, buildDiagnosticsJson())
                }

                pathname == "/api/qr.svg" && method == "GET" -> {
                    val text = params["text"] ?: "http://${NetworkUtils.getPrimaryIp()}:$port"
                    val svg = generateQrSvg(text)
                    val bytes = svg.toByteArray(StandardCharsets.UTF_8)
                    sendHeaders(out, 200, "OK", "image/svg+xml", bytes.size.toLong())
                    out.write(bytes)
                    out.flush()
                }

                pathname == "/api/start" && method == "POST" -> {
                    ftpServer.start()
                    sendJson(out, 200, JSONObject().put("success", true).put("status", buildStatusJson(socket, headers, params)))
                }

                pathname == "/api/stop" && method == "POST" -> {
                    ftpServer.stop()
                    sendJson(out, 200, JSONObject().put("success", true).put("status", buildStatusJson(socket, headers, params)))
                }

                pathname == "/api/config" && method == "POST" -> {
                    val bodyStr = String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8)
                    val cfg = JSONObject(bodyStr)
                    val newPort = if (cfg.has("port")) cfg.optInt("port", ftpServer.port) else ftpServer.port
                    val portChanged = newPort != ftpServer.port
                    val wasRunning = ftpServer.isRunning()
                    if (portChanged && wasRunning) ftpServer.stop()
                    if (cfg.has("port")) ftpServer.port = newPort
                    if (cfg.has("rootDir")) ftpServer.rootDir = cfg.optString("rootDir", ftpServer.rootDir)
                    if (cfg.has("user")) ftpServer.username = cfg.optString("user", ftpServer.username)
                    if (cfg.has("password")) {
                        val pw = cfg.optString("password", "")
                        if (pw.isNotEmpty() && pw != "••••••••") ftpServer.password = pw
                    }
                    if (cfg.has("anonymous")) ftpServer.allowAnonymous = cfg.optBoolean("anonymous", ftpServer.allowAnonymous)
                    if (cfg.has("readOnly")) ftpServer.readOnly = cfg.optBoolean("readOnly", ftpServer.readOnly)
                    ftpServer.savePrefs()
                    if (portChanged && wasRunning) ftpServer.start()
                    sendJson(out, 200, JSONObject().put("success", true).put("status", buildStatusJson(socket, headers, params)))
                }

                pathname == "/api/set-ftp-root" && method == "POST" -> {
                    val bodyStr = String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8)
                    val json = JSONObject(bodyStr)
                    val newRoot = json.optString("rootDir", "")
                    val dirFile = File(newRoot)
                    if (newRoot.isNotEmpty() && dirFile.exists()) {
                        ftpServer.rootDir = dirFile.absolutePath
                        ftpServer.savePrefs()
                        sendJson(out, 200, JSONObject().put("success", true).put("rootDir", ftpServer.rootDir))
                    } else {
                        sendJson(out, 400, JSONObject().put("error", "Folder does not exist"))
                    }
                }

                pathname == "/api/shared-queue" && method == "GET" -> {
                    val inboxDir = File(context.cacheDir, "shared_inbox")
                    val rawEntries = if (inboxDir.exists() && inboxDir.isDirectory) {
                        inboxDir.listFiles()?.filter { it.isFile }?.sortedBy { it.name.lowercase() } ?: emptyList()
                    } else {
                        emptyList()
                    }
                    val fileItems = JSONArray()
                    for (item in rawEntries) {
                        fileItems.put(JSONObject().apply {
                            put("name", item.name)
                            put("isDirectory", false)
                            put("size", item.length())
                            put("mtime", item.lastModified())
                            put("path", item.absolutePath)
                        })
                    }
                    sendJson(out, 200, JSONObject().apply {
                        put("dir", inboxDir.absolutePath)
                        put("count", rawEntries.size)
                        put("files", fileItems)
                    })
                }

                pathname == "/api/shared-queue" && method == "DELETE" -> {
                    val inboxDir = File(context.cacheDir, "shared_inbox")
                    if (inboxDir.exists() && inboxDir.isDirectory) {
                        inboxDir.listFiles()?.forEach { it.delete() }
                    }
                    sendJson(out, 200, JSONObject().put("success", true))
                }

                pathname == "/api/drives" && method == "GET" -> {
                    val json = JSONObject().apply {
                        put("drives", drivesToJson(NetworkUtils.getStorageVolumes(context)))
                        put("shortcuts", shortcutsToJson(NetworkUtils.getShortcuts(context)))
                        put("ftpRoot", ftpServer.rootDir)
                    }
                    sendJson(out, 200, json)
                }

                pathname == "/api/files" && method == "GET" -> {
                    val targetPath = params["path"]
                    val volumes = NetworkUtils.getStorageVolumes(context)
                    val shortcuts = NetworkUtils.getShortcuts(context)

                    if (targetPath.isNullOrBlank() || targetPath == "DRIVES" || targetPath == "/") {
                        val fileItems = JSONArray()
                        for (v in volumes) {
                            fileItems.put(JSONObject().apply {
                                put("name", "${v.name} Storage")
                                put("isDirectory", true)
                                put("isDrive", true)
                                put("size", 0)
                                put("mtime", System.currentTimeMillis())
                                put("path", v.path)
                            })
                        }
                        sendJson(out, 200, JSONObject().apply {
                            put("currentDir", "DRIVES")
                            put("parentDir", JSONObject.NULL)
                            put("isDrivesView", true)
                            put("files", fileItems)
                            put("drives", drivesToJson(volumes))
                            put("shortcuts", shortcutsToJson(shortcuts))
                            put("ftpRoot", ftpServer.rootDir)
                        })
                    } else {
                        val sharedInboxDir = File(context.cacheDir, "shared_inbox")
                        val dir = File(targetPath)
                        if (!dir.exists() || !dir.isDirectory) {
                            sendJson(out, 404, JSONObject().put("error", "Directory not accessible"))
                            return
                        }

                        val isVolumeRoot = volumes.any { it.path == dir.absolutePath } || dir.absolutePath == sharedInboxDir.absolutePath
                        val parentDir: Any = if (isVolumeRoot) "DRIVES" else (dir.parentFile?.absolutePath ?: "DRIVES")

                        val rawEntries = dir.listFiles()?.toList() ?: emptyList()
                        val sorted = rawEntries.sortedWith(compareBy<File>({ !it.isDirectory }, { it.name.lowercase() }))

                        val fileItems = JSONArray()
                        for (item in sorted) {
                            fileItems.put(JSONObject().apply {
                                put("name", item.name)
                                put("isDirectory", item.isDirectory)
                                put("size", if (item.isDirectory) 0 else item.length())
                                put("mtime", item.lastModified())
                                put("path", item.absolutePath)
                            })
                        }

                        sendJson(out, 200, JSONObject().apply {
                            put("currentDir", dir.absolutePath)
                            put("parentDir", parentDir)
                            put("isDrivesView", false)
                            put("files", fileItems)
                            put("drives", drivesToJson(volumes))
                            put("shortcuts", shortcutsToJson(shortcuts))
                            put("ftpRoot", ftpServer.rootDir)
                        })
                    }
                }

                pathname == "/api/upload" && method == "POST" -> {
                    if (ftpServer.readOnly) {
                        sendJson(out, 403, JSONObject().put("error", "Server is read-only"))
                        return
                    }
                    val fileName = File(params["name"] ?: "upload_${System.currentTimeMillis()}.bin").name
                    val targetDir = params["dir"]?.takeIf { it.isNotBlank() && it != "DRIVES" }
                        ?: NetworkUtils.getShortcuts(context).firstOrNull()?.path
                        ?: NetworkUtils.getStorageVolumes(context).first().path
                    val destFile = File(targetDir, fileName)
                    destFile.parentFile?.mkdirs()

                    val written = streamUploadToFile(rawIn, headers, destFile)
                    sendJson(out, 200, JSONObject().apply {
                        put("success", true)
                        put("name", fileName)
                        put("size", written)
                        put("dir", targetDir)
                    })
                }

                pathname == "/api/thumb" && method == "GET" -> {
                    val targetFile = File(params["file"] ?: "")
                    val thumbBytes = if (targetFile.exists() && targetFile.isFile) generateMediaThumbnail(targetFile) else null
                    if (thumbBytes != null) {
                        val hdr = (
                            "HTTP/1.1 200 OK\r\n" +
                            "Content-Type: image/jpeg\r\n" +
                            "Content-Length: ${thumbBytes.size}\r\n" +
                            "Cache-Control: public, max-age=3600\r\n" +
                            "Access-Control-Allow-Origin: *\r\n" +
                            "Connection: close\r\n\r\n"
                        ).toByteArray(StandardCharsets.UTF_8)
                        out.write(hdr)
                        out.write(thumbBytes)
                        out.flush()
                    } else {
                        sendHeaders(out, 404, "Not Found", "text/plain", 0)
                    }
                }

                pathname == "/api/preview" && method == "GET" -> {
                    val targetFile = File(params["file"] ?: "")
                    if (targetFile.exists() && targetFile.isFile) {
                        streamInlineWithRange(out, targetFile, headers["range"])
                    } else {
                        sendJson(out, 404, JSONObject().put("error", "File not found"))
                    }
                }

                pathname == "/api/download" && method == "GET" -> {
                    val fileParam = params["file"] ?: ""
                    val targetFile = File(fileParam)
                    if (targetFile.exists() && targetFile.isFile) {
                        val encoded = URLEncoder.encode(targetFile.name, "UTF-8").replace("+", "%20")
                        val hdr = (
                            "HTTP/1.1 200 OK\r\n" +
                            "Content-Type: application/octet-stream\r\n" +
                            "Content-Disposition: attachment; filename=\"$encoded\"\r\n" +
                            "Content-Length: ${targetFile.length()}\r\n" +
                            "Access-Control-Allow-Origin: *\r\n\r\n"
                        ).toByteArray(StandardCharsets.UTF_8)
                        out.write(hdr)
                        FileInputStream(targetFile).use { fis ->
                            val buf = ByteArray(65536)
                            var r: Int
                            while (fis.read(buf).also { r = it } != -1) {
                                out.write(buf, 0, r)
                                val down = ftpServer.bytesDownloaded.addAndGet(r.toLong())
                                broadcastSse("stats", JSONObject().put("downloaded", down).put("uploaded", ftpServer.bytesUploaded.get()))
                            }
                        }
                        out.flush()
                    } else {
                        sendJson(out, 404, JSONObject().put("error", "File not found"))
                    }
                }

                pathname == "/api/download-zip" && (method == "GET" || method == "POST") -> {
                    val pathsJson = if (method == "GET") {
                        JSONArray(params["paths"] ?: "[]")
                    } else {
                        val rawBody = String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8)
                        val ct = (headers["content-type"] ?: "").lowercase(Locale.ROOT)
                        if (ct.contains("application/x-www-form-urlencoded")) {
                            val form = parseQuery(rawBody)
                            JSONArray(form["payload"] ?: form["paths"] ?: "[]")
                        } else {
                            JSONObject(rawBody.ifBlank { "{}" }).optJSONArray("paths") ?: JSONArray()
                        }
                    }
                    val entries = collectZipEntries(pathsJson)
                    if (entries.isEmpty()) {
                        sendJson(out, 404, JSONObject().put("error", "No readable files found to archive"))
                    } else {
                        val hdr = (
                            "HTTP/1.1 200 OK\r\n" +
                            "Content-Type: application/zip\r\n" +
                            "Content-Disposition: attachment; filename=\"MatrixWifi-Bundle.zip\"\r\n" +
                            "Cache-Control: no-cache\r\n" +
                            "Access-Control-Allow-Origin: *\r\n" +
                            "Connection: close\r\n\r\n"
                        ).toByteArray(StandardCharsets.UTF_8)
                        out.write(hdr)
                        val zipOut = ZipOutputStream(out)
                        zipOut.setLevel(0)
                        val buf = ByteArray(65536)
                        for ((archiveName, file) in entries) {
                            val entry = ZipEntry(archiveName)
                            zipOut.putNextEntry(entry)
                            FileInputStream(file).use { fis ->
                                var n: Int
                                while (fis.read(buf).also { n = it } != -1) {
                                    zipOut.write(buf, 0, n)
                                }
                            }
                            zipOut.closeEntry()
                        }
                        zipOut.finish()
                        out.flush()
                    }
                }

                pathname == "/api/delete-batch" && method == "POST" -> {
                    if (ftpServer.readOnly) {
                        sendJson(out, 403, JSONObject().put("error", "Server is read-only"))
                        return
                    }
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    val paths = body.optJSONArray("paths") ?: JSONArray()
                    var removed = 0
                    for (i in 0 until paths.length()) {
                        val target = File(paths.optString(i, ""))
                        val deleted = if (target.exists()) {
                            if (target.isDirectory) target.deleteRecursively() else target.delete()
                        } else false
                        if (deleted) removed++
                    }
                    sendJson(out, 200, JSONObject().put("success", true).put("count", removed))
                }

                pathname == "/api/delete" && method == "DELETE" -> {
                    if (ftpServer.readOnly) {
                        sendJson(out, 403, JSONObject().put("error", "Server is read-only"))
                        return
                    }
                    val target = File(params["file"] ?: "")
                    val deleted = if (target.exists()) {
                        if (target.isDirectory) target.deleteRecursively() else target.delete()
                    } else false
                    if (deleted) {
                        sendJson(out, 200, JSONObject().put("success", true))
                    } else {
                        sendJson(out, 404, JSONObject().put("error", "Could not delete target"))
                    }
                }

                else -> {
                    val assetName = if (pathname == "/" || pathname.isEmpty()) "index.html" else pathname.trimStart('/')
                    serveAsset(out, assetName)
                }
            }
        } catch (_: Exception) {
        } finally {
            try { socket.close() } catch (_: Exception) {}
        }
    }

    private fun isLocalRequest(socket: Socket): Boolean {
        return try {
            socket.inetAddress?.isLoopbackAddress == true
        } catch (_: Exception) {
            false
        }
    }

    private fun getAuthToken(): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("${ftpServer.username}:${ftpServer.password}:matrixwifi".toByteArray(StandardCharsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    private fun isAuthorized(socket: Socket, headers: Map<String, String>, params: Map<String, String>): Boolean {
        if (ftpServer.allowAnonymous || isLocalRequest(socket)) return true
        val expected = getAuthToken()
        val cookie = headers["cookie"] ?: ""
        val match = Regex("(?:^|;\\s*)matrix_token=([a-f0-9]+)", RegexOption.IGNORE_CASE).find(cookie)
        if (match != null && match.groupValues[1] == expected) return true
        if (params["token"] == expected) return true
        return false
    }

    private fun buildStatusJson(socket: Socket, headers: Map<String, String>, params: Map<String, String>): JSONObject {
        val authorized = isAuthorized(socket, headers, params)
        val isLocal = isLocalRequest(socket)
        val ipsArr = JSONArray()
        for (ip in NetworkUtils.getNetworkIps()) {
            ipsArr.put(JSONObject().put("name", ip.name).put("address", ip.address))
        }
        val clientsArr = JSONArray()
        if (authorized) {
            for (c in ftpServer.getActiveClients()) {
                clientsArr.put(JSONObject().apply {
                    put("id", c.id)
                    put("remoteAddress", c.remoteAddress)
                    put("remotePort", c.remotePort)
                    put("connectedAt", c.connectedAt)
                    put("authenticated", c.authenticated)
                    put("user", c.user)
                    put("currentDir", c.currentDir)
                })
            }
        }
        val drivesKeys = JSONArray()
        for (v in NetworkUtils.getStorageVolumes(context)) {
            drivesKeys.put(v.key)
        }
        val uptime = if (ftpServer.startTime > 0 && ftpServer.isRunning()) {
            (System.currentTimeMillis() - ftpServer.startTime) / 1000
        } else 0L

        return JSONObject().apply {
            put("isRunning", ftpServer.isRunning())
            put("port", ftpServer.port)
            put("webPort", port)
            put("rootDir", if (authorized) ftpServer.rootDir else "")
            put("multiDrive", true)
            put("platform", "android")
            put("drives", drivesKeys)
            put("user", ftpServer.username)
            put("hasPassword", ftpServer.password.isNotEmpty())
            put("anonymous", ftpServer.allowAnonymous)
            put("authRequired", !authorized)
            put("isLocal", isLocal)
            put("readOnly", ftpServer.readOnly)
            put("bytesUploaded", ftpServer.bytesUploaded.get())
            put("bytesDownloaded", ftpServer.bytesDownloaded.get())
            put("uptimeSeconds", uptime)
            put("activeClients", clientsArr)
            put("ips", ipsArr)
        }
    }

    private fun drivesToJson(list: List<StorageVolumeInfo>): JSONArray {
        val arr = JSONArray()
        for (d in list) {
            arr.put(JSONObject().put("name", d.name).put("path", d.path))
        }
        return arr
    }

    private fun shortcutsToJson(list: List<FolderShortcut>): JSONArray {
        val arr = JSONArray()
        for (s in list) {
            arr.put(JSONObject().put("name", s.name).put("path", s.path).put("icon", s.icon))
        }
        return arr
    }

    private fun generateQrSvg(text: String): String {
        val hints = mapOf(EncodeHintType.MARGIN to 1)
        val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 256, 256, hints)
        val w = matrix.width
        val h = matrix.height
        val sb = StringBuilder()
        sb.append("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 $w $h\" shape-rendering=\"crispEdges\">")
        sb.append("<rect width=\"$w\" height=\"$h\" fill=\"#ffffff\"/>")
        for (y in 0 until h) {
            var x = 0
            while (x < w) {
                if (matrix.get(x, y)) {
                    val startX = x
                    while (x < w && matrix.get(x, y)) x++
                    sb.append("<rect x=\"$startX\" y=\"$y\" width=\"${x - startX}\" height=\"1\" fill=\"#090A0D\"/>")
                } else {
                    x++
                }
            }
        }
        sb.append("</svg>")
        return sb.toString()
    }

    private fun serveAsset(out: OutputStream, name: String) {
        val cleanName = name.replace("..", "").trimStart('/')
        val candidates = listOf(cleanName, "index.html")
        for (candidate in candidates) {
            try {
                context.assets.open(candidate).use { input ->
                    val bytes = input.readBytes()
                    val mime = when {
                        candidate.endsWith(".html") -> "text/html; charset=utf-8"
                        candidate.endsWith(".json") -> "application/json; charset=utf-8"
                        candidate.endsWith(".js") -> "text/javascript; charset=utf-8"
                        candidate.endsWith(".css") -> "text/css; charset=utf-8"
                        candidate.endsWith(".svg") -> "image/svg+xml"
                        else -> "application/octet-stream"
                    }
                    sendHeaders(out, 200, "OK", mime, bytes.size.toLong())
                    out.write(bytes)
                    out.flush()
                    return
                }
            } catch (_: Exception) {
            }
        }
        val msg = "Not found".toByteArray(StandardCharsets.UTF_8)
        sendHeaders(out, 404, "Not Found", "text/plain", msg.size.toLong())
        out.write(msg)
        out.flush()
    }

    private fun streamUploadToFile(input: InputStream, headers: Map<String, String>, destFile: File): Long {
        val contentLength = headers["content-length"]?.toLongOrNull() ?: -1L
        val isChunked = headers["transfer-encoding"]?.lowercase()?.contains("chunked") == true
        var totalWritten = 0L

        BufferedOutputStream(FileOutputStream(destFile)).use { fos ->
            val buf = ByteArray(65536)
            if (isChunked) {
                while (true) {
                    val sizeLine = readAsciiLine(input) ?: break
                    val chunkSize = sizeLine.substringBefore(';').trim().toIntOrNull(16) ?: break
                    if (chunkSize == 0) {
                        readAsciiLine(input)
                        break
                    }
                    var remaining = chunkSize
                    while (remaining > 0) {
                        val toRead = minOf(buf.size, remaining)
                        val r = input.read(buf, 0, toRead)
                        if (r <= 0) break
                        fos.write(buf, 0, r)
                        remaining -= r
                        totalWritten += r
                        val totalUp = ftpServer.bytesUploaded.addAndGet(r.toLong())
                        broadcastSse("stats", JSONObject().put("downloaded", ftpServer.bytesDownloaded.get()).put("uploaded", totalUp))
                    }
                    readAsciiLine(input)
                }
            } else if (contentLength >= 0) {
                var remaining = contentLength
                while (remaining > 0) {
                    val toRead = minOf(buf.size.toLong(), remaining).toInt()
                    val r = input.read(buf, 0, toRead)
                    if (r <= 0) break
                    fos.write(buf, 0, r)
                    remaining -= r
                    totalWritten += r
                    val totalUp = ftpServer.bytesUploaded.addAndGet(r.toLong())
                    broadcastSse("stats", JSONObject().put("downloaded", ftpServer.bytesDownloaded.get()).put("uploaded", totalUp))
                }
            }
            fos.flush()
        }
        return totalWritten
    }

    private fun readRequestBody(input: InputStream, headers: Map<String, String>): ByteArray {
        val len = headers["content-length"]?.toIntOrNull() ?: 0
        if (len <= 0) return ByteArray(0)
        val out = ByteArrayOutputStream(len)
        val buf = ByteArray(4096)
        var rem = len
        while (rem > 0) {
            val r = input.read(buf, 0, minOf(buf.size, rem))
            if (r <= 0) break
            out.write(buf, 0, r)
            rem -= r
        }
        return out.toByteArray()
    }

    private fun sendJson(out: OutputStream, status: Int, json: JSONObject) {
        val bytes = json.toString().toByteArray(StandardCharsets.UTF_8)
        sendHeaders(out, status, if (status == 200) "OK" else "Error", "application/json; charset=utf-8", bytes.size.toLong())
        out.write(bytes)
        out.flush()
    }

    private fun sendHeaders(out: OutputStream, code: Int, reason: String, contentType: String, contentLength: Long) {
        val hdr = (
            "HTTP/1.1 $code $reason\r\n" +
            "Content-Type: $contentType\r\n" +
            "Content-Length: $contentLength\r\n" +
            "Cache-Control: no-cache\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n" +
            "Access-Control-Allow-Headers: Content-Type, Authorization\r\n" +
            "Connection: close\r\n\r\n"
        ).toByteArray(StandardCharsets.UTF_8)
        out.write(hdr)
    }

    private fun readAsciiLine(input: InputStream): String? {
        val sb = StringBuilder()
        var c = input.read()
        if (c == -1) return null
        while (c != -1) {
            if (c == '\n'.code) break
            if (c != '\r'.code) sb.append(c.toChar())
            c = input.read()
        }
        return sb.toString()
    }

    private fun mimeForFile(name: String): String {
        val ext = name.substringAfterLast('.', "").lowercase(Locale.US)
        return when (ext) {
            "jpg", "jpeg" -> "image/jpeg"
            "png" -> "image/png"
            "gif" -> "image/gif"
            "webp" -> "image/webp"
            "bmp" -> "image/bmp"
            "svg" -> "image/svg+xml"
            "mp4", "m4v" -> "video/mp4"
            "webm" -> "video/webm"
            "mov" -> "video/quicktime"
            "mkv" -> "video/x-matroska"
            "3gp" -> "video/3gpp"
            "mp3" -> "audio/mpeg"
            "wav" -> "audio/wav"
            "m4a" -> "audio/mp4"
            "ogg" -> "audio/ogg"
            "pdf" -> "application/pdf"
            "txt", "log", "md", "json" -> "text/plain; charset=utf-8"
            else -> "application/octet-stream"
        }
    }

    private fun generateMediaThumbnail(file: File): ByteArray? {
        val ext = file.name.substringAfterLast('.', "").lowercase(Locale.US)
        val isImage = ext in listOf("jpg", "jpeg", "png", "webp", "bmp", "gif")
        val isVideo = ext in listOf("mp4", "m4v", "mkv", "mov", "webm", "3gp")
        if (!isImage && !isVideo) return null

        var bitmap: Bitmap? = null
        try {
            if (isImage) {
                val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeFile(file.absolutePath, opts)
                var sample = 1
                val maxDim = 320
                while (opts.outWidth / sample > maxDim || opts.outHeight / sample > maxDim) {
                    sample *= 2
                }
                val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
                bitmap = BitmapFactory.decodeFile(file.absolutePath, decodeOpts)
            } else {
                val retriever = MediaMetadataRetriever()
                try {
                    retriever.setDataSource(file.absolutePath)
                    bitmap = retriever.getFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                        ?: retriever.getFrameAtTime(0L)
                } finally {
                    try { retriever.release() } catch (_: Exception) {}
                }
            }

            val bmp = bitmap ?: return null
            val maxSide = maxOf(bmp.width, bmp.height)
            val finalBmp = if (maxSide > 320) {
                val scale = 320f / maxSide.toFloat()
                Bitmap.createScaledBitmap(bmp, maxOf(1, (bmp.width * scale).toInt()), maxOf(1, (bmp.height * scale).toInt()), true)
            } else bmp

            val baos = ByteArrayOutputStream()
            finalBmp.compress(Bitmap.CompressFormat.JPEG, 76, baos)
            if (finalBmp !== bmp) finalBmp.recycle()
            bmp.recycle()
            return baos.toByteArray()
        } catch (_: Exception) {
            try { bitmap?.recycle() } catch (_: Exception) {}
            return null
        }
    }

    private fun streamInlineWithRange(out: OutputStream, file: File, rangeHeader: String?) {
        val total = file.length()
        val mime = mimeForFile(file.name)
        var start = 0L
        var end = if (total > 0) total - 1 else 0L
        var isPartial = false

        if (!rangeHeader.isNullOrBlank() && rangeHeader.startsWith("bytes=") && total > 0) {
            val spec = rangeHeader.removePrefix("bytes=").substringBefore(',').trim()
            val dash = spec.indexOf('-')
            if (dash >= 0) {
                val startPart = spec.substring(0, dash).trim()
                val endPart = spec.substring(dash + 1).trim()
                if (startPart.isNotEmpty()) {
                    start = startPart.toLongOrNull() ?: 0L
                    end = if (endPart.isNotEmpty()) minOf(endPart.toLongOrNull() ?: (total - 1), total - 1) else (total - 1)
                } else if (endPart.isNotEmpty()) {
                    val suffix = endPart.toLongOrNull() ?: 0L
                    start = maxOf(0L, total - suffix)
                    end = total - 1
                }
                isPartial = true
            }
        }

        if (total > 0 && (start >= total || start > end)) {
            val hdr = "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */$total\r\nConnection: close\r\n\r\n"
            out.write(hdr.toByteArray(StandardCharsets.UTF_8))
            out.flush()
            return
        }

        val length = if (total == 0L) 0L else (end - start) + 1L
        val statusLine = if (isPartial) "HTTP/1.1 206 Partial Content" else "HTTP/1.1 200 OK"
        val rangeLine = if (isPartial) "Content-Range: bytes $start-$end/$total\r\n" else ""

        val hdr = (
            "$statusLine\r\n" +
            "Content-Type: $mime\r\n" +
            "Content-Length: $length\r\n" +
            rangeLine +
            "Accept-Ranges: bytes\r\n" +
            "Content-Disposition: inline\r\n" +
            "Cache-Control: public, max-age=3600\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n"
        ).toByteArray(StandardCharsets.UTF_8)
        out.write(hdr)

        if (length > 0) {
            RandomAccessFile(file, "r").use { raf ->
                raf.seek(start)
                val buf = ByteArray(65536)
                var remaining = length
                while (remaining > 0) {
                    val toRead = minOf(buf.size.toLong(), remaining).toInt()
                    val r = raf.read(buf, 0, toRead)
                    if (r <= 0) break
                    out.write(buf, 0, r)
                    remaining -= r
                }
            }
        }
        out.flush()
    }

    private fun handleClientRoute(
        pathname: String,
        method: String,
        rawIn: InputStream,
        headers: Map<String, String>,
        params: Map<String, String>,
        out: OutputStream
    ) {
        try {
            when {
                pathname == "/api/client/status" && method == "GET" -> {
                    sendJson(out, 200, ftpClient.getStatus())
                }

                pathname == "/api/client/profiles" && method == "GET" -> {
                    sendJson(out, 200, JSONObject().put("profiles", ftpClient.loadProfiles()))
                }

                pathname == "/api/client/profiles" && method == "POST" -> {
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    val profiles = ftpClient.saveProfile(body)
                    sendJson(out, 200, JSONObject().put("success", true).put("profiles", profiles))
                }

                pathname == "/api/client/profiles" && method == "DELETE" -> {
                    val profiles = ftpClient.deleteProfile(params["id"] ?: "")
                    sendJson(out, 200, JSONObject().put("success", true).put("profiles", profiles))
                }

                pathname == "/api/client/connect" && method == "POST" -> {
                    val cfg = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    val status = ftpClient.connect(cfg)
                    sendJson(out, 200, JSONObject().put("success", true).put("status", status))
                }

                pathname == "/api/client/disconnect" && method == "POST" -> {
                    ftpClient.disconnect()
                    sendJson(out, 200, JSONObject().put("success", true).put("status", ftpClient.getStatus()))
                }

                pathname == "/api/client/list" && method == "GET" -> {
                    val res = ftpClient.list(params["path"])
                    sendJson(out, 200, res)
                }

                pathname == "/api/client/mkdir" && method == "POST" -> {
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    ftpClient.mkdir(body.optString("path", ""))
                    sendJson(out, 200, JSONObject().put("success", true))
                }

                pathname == "/api/client/rename" && method == "POST" -> {
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    ftpClient.rename(body.optString("oldPath", ""), body.optString("newPath", ""))
                    sendJson(out, 200, JSONObject().put("success", true))
                }

                pathname == "/api/client/delete" && method == "POST" -> {
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    ftpClient.delete(body.optString("path", ""), body.optBoolean("isDirectory", false))
                    sendJson(out, 200, JSONObject().put("success", true))
                }

                pathname == "/api/client/delete-batch" && method == "POST" -> {
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    val count = ftpClient.deleteBatch(body.optJSONArray("items") ?: JSONArray())
                    sendJson(out, 200, JSONObject().put("success", true).put("count", count))
                }

                pathname == "/api/client/transfer" && method == "POST" -> {
                    val body = JSONObject(String(readRequestBody(rawIn, headers), StandardCharsets.UTF_8).ifBlank { "{}" })
                    val direction = body.optString("direction", "download")
                    val targetDir = body.optString("targetDir", "")
                    val items = body.optJSONArray("items") ?: JSONArray()
                    val summary = ftpClient.transferBatch(direction, items, targetDir)
                    sendJson(out, 200, summary)
                }

                pathname == "/api/client/preview" && method == "GET" -> {
                    val remotePath = params["file"] ?: ""
                    val mime = mimeForFile(remotePath.substringAfterLast('/'))
                    ftpClient.streamRemotePreview(remotePath, out, mime)
                }

                else -> {
                    sendJson(out, 404, JSONObject().put("error", "Unknown client route"))
                }
            }
        } catch (e: Exception) {
            sendJson(out, 400, JSONObject().put("success", false).put("error", e.message ?: "Client error"))
        }
    }

    private fun isPortReachable(host: String, port: Int): Boolean {
        if (port <= 0) return false
        return try {
            Socket().use { s ->
                s.connect(InetSocketAddress(host, port), 350)
                true
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun buildDiagnosticsJson(): JSONObject {
        val ips = NetworkUtils.getNetworkIps().map { it.address }
        val activeIp = ips.firstOrNull { !it.startsWith("169.254.") } ?: ips.firstOrNull()
        val webLocalOk = isPortReachable("127.0.0.1", port)
        val webLanOk = activeIp != null && isPortReachable(activeIp, port)
        val ftpRunning = ftpServer.isRunning()
        val ftpLocalOk = ftpRunning && isPortReachable("127.0.0.1", ftpServer.port)
        val ftpLanOk = ftpRunning && activeIp != null && isPortReachable(activeIp, ftpServer.port)

        val checks = JSONArray()
        checks.put(JSONObject().apply {
            put("id", "wifi")
            put("title", "Local Wi-Fi / Hotspot Adapter")
            put("status", if (activeIp != null) "pass" else "fail")
            put("detail", if (activeIp != null) "Active IPv4 detected: $activeIp" else "No active Wi-Fi or hotspot IPv4 address found.")
            put("tip", if (activeIp != null) "Keep both devices on the exact same Wi-Fi network or mobile hotspot." else "Connect to Wi-Fi or turn on Portable Hotspot, then diagnose again.")
        })
        checks.put(JSONObject().apply {
            put("id", "web")
            put("title", "Web Dashboard HTTP (Port $port)")
            put("status", if (webLocalOk && (activeIp == null || webLanOk)) "pass" else "warn")
            put("detail", if (webLocalOk) "HTTP server active${if (webLanOk) " at http://$activeIp:$port" else ""}" else "Port $port did not respond locally.")
            put("tip", "If remote browsers cannot open http://${activeIp ?: "<IP>"}:$port, ensure router AP/Client Isolation is disabled.")
        })
        checks.put(JSONObject().apply {
            put("id", "ftp")
            put("title", "FTP Transceiver (Port ${ftpServer.port})")
            put("status", when {
                !ftpRunning -> "warn"
                ftpLocalOk && (activeIp == null || ftpLanOk) -> "pass"
                else -> "fail"
            })
            put("detail", when {
                !ftpRunning -> "Server is currently in Standby mode (not started yet)."
                ftpLocalOk -> "FTP active at ftp://${activeIp ?: "127.0.0.1"}:${ftpServer.port} (PASV ready)"
                else -> "FTP server port ${ftpServer.port} did not respond."
            })
            put("tip", if (!ftpRunning) "Tap Start server on Server Hub before connecting from another device." else "If transfers stall, disable battery optimization or keep the app notification active.")
        })

        var hasFail = false
        var hasWarn = false
        for (i in 0 until checks.length()) {
            when (checks.getJSONObject(i).optString("status")) {
                "fail" -> hasFail = true
                "warn" -> hasWarn = true
            }
        }
        val overall = when {
            hasFail -> "issue"
            hasWarn -> "warning"
            else -> "ok"
        }
        return JSONObject().apply {
            put("overall", overall)
            put("platform", "android")
            put("activeIp", activeIp ?: JSONObject.NULL)
            put("interfaces", JSONArray(ips))
            put("webPort", port)
            put("ftpPort", ftpServer.port)
            put("ftpRunning", ftpRunning)
            put("checks", checks)
        }
    }

    private fun collectZipEntries(paths: JSONArray): List<Pair<String, File>> {
        val result = mutableListOf<Pair<String, File>>()
        val seen = HashSet<String>()
        fun uniqueName(raw: String): String {
            val clean = raw.replace('\\', '/').trimStart('/')
            if (seen.add(clean)) return clean
            val dot = clean.lastIndexOf('.')
            val base = if (dot > 0) clean.substring(0, dot) else clean
            val ext = if (dot > 0) clean.substring(dot) else ""
            var i = 1
            while (!seen.add("$base ($i)$ext")) i++
            return "$base ($i)$ext"
        }
        fun walk(f: File, prefix: String) {
            if (!f.exists()) return
            if (f.isDirectory) {
                val children = f.listFiles() ?: return
                for (c in children) walk(c, "$prefix/${c.name}")
            } else if (f.isFile) {
                result.add(uniqueName(prefix) to f)
            }
        }
        for (i in 0 until paths.length()) {
            val p = paths.optString(i, "")
            if (p.isBlank()) continue
            val f = File(p)
            if (f.exists()) {
                val rootName = f.name.ifBlank { "Storage" }
                walk(f, rootName)
            }
        }
        return result
    }

    private fun parseQuery(query: String): Map<String, String> {
        if (query.isBlank()) return emptyMap()
        val map = mutableMapOf<String, String>()
        for (pair in query.split("&")) {
            val eq = pair.indexOf('=')
            if (eq > 0) {
                val k = URLDecoder.decode(pair.substring(0, eq), "UTF-8")
                val v = URLDecoder.decode(pair.substring(eq + 1), "UTF-8")
                map[k] = v
            }
        }
        return map
    }
}
