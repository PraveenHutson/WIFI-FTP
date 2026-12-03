package com.matrixwifi.server

import android.content.Context
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.BufferedReader
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.io.PrintWriter
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

interface ServerEventListener {
    fun onLog(direction: String, clientId: String, command: String? = null, argument: String? = null, code: String? = null, message: String? = null)
    fun onStats(downloaded: Long, uploaded: Long)
    fun onStatusChanged(running: Boolean)
    fun onClientChanged()
}

data class FtpClientSummary(
    val id: String,
    val remoteAddress: String,
    val remotePort: Int,
    val connectedAt: Long,
    val authenticated: Boolean,
    val user: String,
    val currentDir: String
)

class KotlinFtpServer(
    private val context: Context,
    private val listener: ServerEventListener
) {
    @Volatile var port: Int = 2121
    @Volatile var username: String = "admin"
    @Volatile var password: String = "password123"
    @Volatile var allowAnonymous: Boolean = true
    @Volatile var readOnly: Boolean = false
    @Volatile var rootDir: String = "/storage/emulated/0"

    init {
        loadPrefs()
    }

    fun loadPrefs() {
        try {
            val prefs = context.getSharedPreferences("matrixwifi_prefs", Context.MODE_PRIVATE)
            port = prefs.getInt("port", 2121)
            username = prefs.getString("user", "admin") ?: "admin"
            password = prefs.getString("password", "password123") ?: "password123"
            allowAnonymous = prefs.getBoolean("anonymous", true)
            readOnly = prefs.getBoolean("readOnly", false)
            rootDir = prefs.getString("rootDir", "/storage/emulated/0") ?: "/storage/emulated/0"
        } catch (_: Exception) {
        }
    }

    fun savePrefs() {
        try {
            context.getSharedPreferences("matrixwifi_prefs", Context.MODE_PRIVATE).edit()
                .putInt("port", port)
                .putString("user", username)
                .putString("password", password)
                .putBoolean("anonymous", allowAnonymous)
                .putBoolean("readOnly", readOnly)
                .putString("rootDir", rootDir)
                .apply()
        } catch (_: Exception) {
        }
    }

    private val running = AtomicBoolean(false)
    val bytesUploaded = AtomicLong(0)
    val bytesDownloaded = AtomicLong(0)
    @Volatile var startTime: Long = 0L

    private var serverSocket: ServerSocket? = null
    private val executor = Executors.newCachedThreadPool()
    private val clients = ConcurrentHashMap<String, ClientSession>()

    private inner class ClientSession(
        val id: String,
        val socket: Socket,
        val connectedAt: Long = System.currentTimeMillis()
    ) {
        @Volatile var authenticated = false
        @Volatile var user: String? = null
        @Volatile var currentDir: String = "/"
        @Volatile var passiveServer: ServerSocket? = null
        @Volatile var activeHost: String? = null
        @Volatile var activePort: Int = 0
        @Volatile var renameFrom: File? = null
    }

    fun isRunning(): Boolean = running.get()

    fun getActiveClients(): List<FtpClientSummary> {
        return clients.values.map {
            FtpClientSummary(
                id = it.id,
                remoteAddress = it.socket.inetAddress.hostAddress ?: "unknown",
                remotePort = it.socket.port,
                connectedAt = it.connectedAt,
                authenticated = it.authenticated,
                user = it.user ?: "anonymous",
                currentDir = it.currentDir
            )
        }
    }

    @Synchronized
    fun start(): Boolean {
        if (running.get()) return true
        val volumes = NetworkUtils.getStorageVolumes(context)
        if (volumes.isNotEmpty() && !File(rootDir).exists()) {
            rootDir = volumes.first().path
        }

        val ss = ServerSocket(port, 50, InetAddress.getByName("0.0.0.0"))
        serverSocket = ss
        running.set(true)
        startTime = System.currentTimeMillis()
        listener.onStatusChanged(true)

        executor.execute {
            while (running.get() && !ss.isClosed) {
                try {
                    val clientSock = ss.accept()
                    executor.execute { handleClient(clientSock) }
                } catch (_: Exception) {
                    if (!running.get()) break
                }
            }
        }
        return true
    }

    @Synchronized
    fun stop() {
        if (!running.getAndSet(false)) return
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        serverSocket = null

        for (c in clients.values) {
            try { c.passiveServer?.close() } catch (_: Exception) {}
            try { c.socket.close() } catch (_: Exception) {}
        }
        clients.clear()
        listener.onStatusChanged(false)
        listener.onClientChanged()
    }

    private fun resolveVirtual(currentDir: String, target: String): String {
        if (target.isBlank() || target == ".") return currentDir.ifBlank { "/" }
        val normalized = target.replace("\\", "/").trim()
        val combined = if (normalized.startsWith("/")) {
            normalized
        } else {
            if (currentDir == "/") "/$normalized" else "$currentDir/$normalized"
        }

        val stack = ArrayDeque<String>()
        for (part in combined.split("/")) {
            if (part.isEmpty() || part == ".") continue
            if (part == "..") {
                if (stack.isNotEmpty()) stack.removeLast()
            } else {
                stack.addLast(part)
            }
        }
        return "/" + stack.joinToString("/")
    }

    private fun virtualToReal(vPath: String): File? {
        if (vPath == "/" || vPath.isBlank()) return null
        val parts = vPath.split("/").filter { it.isNotEmpty() }
        if (parts.isEmpty()) return null
        val volumes = NetworkUtils.getStorageVolumes(context)
        val vol = volumes.firstOrNull { it.key.equals(parts[0], ignoreCase = true) }
            ?: return null
        var file = File(vol.path)
        for (i in 1 until parts.size) {
            file = File(file, parts[i])
        }
        return file
    }

    private fun formatFtpDate(timeMs: Long): String {
        val sdf = SimpleDateFormat("MMM dd HH:mm", Locale.US)
        return sdf.format(Date(timeMs))
    }

    private fun handleClient(socket: Socket) {
        val id = "${socket.inetAddress.hostAddress}:${socket.port}"
        val session = ClientSession(id, socket)
        clients[id] = session
        listener.onClientChanged()

        val reader = BufferedReader(InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8))
        val writer = PrintWriter(OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8), true)

        fun send(code: Int, msg: String) {
            try {
                writer.print("$code $msg\r\n")
                writer.flush()
                listener.onLog("OUT", id, code = code.toString(), message = msg)
            } catch (_: Exception) {
            }
        }

        send(220, "MatrixWifi-Server&Client Android Ready. All phone storage accessible.")

        try {
            while (running.get() && !socket.isClosed) {
                val rawLine = reader.readLine() ?: break
                val line = rawLine.trim()
                if (line.isEmpty()) continue

                val space = line.indexOf(' ')
                val cmd = (if (space == -1) line else line.substring(0, space)).uppercase(Locale.US)
                val arg = if (space == -1) "" else line.substring(space + 1).trim()
                listener.onLog("IN", id, command = cmd, argument = arg)

                val preAuthCmds = setOf("USER", "PASS", "SYST", "FEAT", "CLNT", "AUTH", "OPTS", "NOOP", "QUIT")
                if (!allowAnonymous && !session.authenticated && cmd !in preAuthCmds) {
                    send(530, "Please login with USER and PASS.")
                    continue
                }

                when (cmd) {
                    "USER" -> {
                        session.user = arg
                        session.authenticated = false
                        if (allowAnonymous && (arg.equals("anonymous", true) || arg.equals("guest", true) || password.isEmpty())) {
                            session.authenticated = true
                            send(230, "Anonymous access granted.")
                        } else {
                            send(331, "Password required for $arg.")
                        }
                    }

                    "PASS" -> {
                        if (session.authenticated) {
                            send(230, "Already logged in.")
                        } else if (session.user?.trim()?.equals(username.trim(), ignoreCase = true) == true && arg == password) {
                            session.authenticated = true
                            send(230, "User logged in successfully.")
                        } else if (allowAnonymous && (session.user.equals("anonymous", true) || session.user.equals("guest", true))) {
                            session.authenticated = true
                            send(230, "Anonymous user logged in.")
                        } else {
                            send(530, "Login incorrect.")
                        }
                    }

                    "SYST" -> send(215, "UNIX Type: L8")

                    "FEAT" -> {
                        writer.print("211-Features:\r\n MDTM\r\n REST STREAM\r\n SIZE\r\n PASV\r\n UTF8\r\n211 End\r\n")
                        writer.flush()
                        listener.onLog("OUT", id, code = "211", message = "Features: MDTM, REST STREAM, SIZE, PASV, UTF8")
                    }

                    "CLNT" -> send(200, "Client name acknowledged.")
                    "AUTH" -> send(504, "Security mechanism not supported.")
                    "OPTS" -> {
                        if (arg.uppercase(Locale.US).startsWith("UTF8")) {
                            send(200, "Always in UTF8 mode.")
                        } else {
                            send(502, "Option not implemented.")
                        }
                    }

                    "TYPE" -> send(200, "Type set to $arg.")

                    "PWD", "XPWD" -> send(257, "\"${session.currentDir}\" is current directory.")

                    "CWD", "XCWD" -> {
                        val nextVirtual = resolveVirtual(session.currentDir, arg)
                        if (nextVirtual == "/") {
                            session.currentDir = "/"
                            send(250, "Directory changed to /")
                        } else {
                            val dir = virtualToReal(nextVirtual)
                            if (dir != null && dir.exists() && dir.isDirectory) {
                                session.currentDir = nextVirtual
                                send(250, "Directory changed to ${session.currentDir}")
                            } else {
                                send(550, "Failed to change directory.")
                            }
                        }
                    }

                    "CDUP", "XCUP" -> {
                        session.currentDir = resolveVirtual(session.currentDir, "..")
                        send(250, "Directory changed to ${session.currentDir}")
                    }

                    "PASV" -> {
                        try { session.passiveServer?.close() } catch (_: Exception) {}
                        val dataServer = ServerSocket(0)
                        dataServer.soTimeout = 20000
                        session.passiveServer = dataServer
                        val p = dataServer.localPort
                        val p1 = p / 256
                        val p2 = p % 256
                        val localAddr = socket.localAddress?.hostAddress
                        val ip = if (localAddr.isNullOrBlank() || localAddr == "127.0.0.1" || localAddr.contains(":")) {
                            NetworkUtils.getPrimaryIp()
                        } else {
                            localAddr
                        }
                        val octets = ip.split(".")
                        if (octets.size == 4) {
                            send(227, "Entering Passive Mode (${octets[0]},${octets[1]},${octets[2]},${octets[3]},$p1,$p2)")
                        } else {
                            send(227, "Entering Passive Mode (127,0,0,1,$p1,$p2)")
                        }
                    }

                    "EPSV" -> {
                        try { session.passiveServer?.close() } catch (_: Exception) {}
                        val dataServer = ServerSocket(0)
                        dataServer.soTimeout = 20000
                        session.passiveServer = dataServer
                        send(229, "Entering Extended Passive Mode (|||${dataServer.localPort}|)")
                    }

                    "PORT" -> {
                        val parts = arg.split(",")
                        if (parts.size == 6) {
                            session.activeHost = "${parts[0]}.${parts[1]}.${parts[2]}.${parts[3]}"
                            session.activePort = (parts[4].toInt() * 256) + parts[5].toInt()
                            try { session.passiveServer?.close() } catch (_: Exception) {}
                            session.passiveServer = null
                            send(200, "PORT command successful.")
                        } else {
                            send(501, "Illegal PORT command.")
                        }
                    }

                    "LIST", "NLST" -> {
                        val dataSock = openDataSocket(session, ::send) ?: continue
                        try {
                            val listArg = if (arg.isNotEmpty() && !arg.startsWith("-")) arg else "."
                            val targetVirtual = resolveVirtual(session.currentDir, listArg)
                            val sb = StringBuilder()

                            if (targetVirtual == "/") {
                                val nowStr = formatFtpDate(System.currentTimeMillis())
                                for (vol in NetworkUtils.getStorageVolumes(context)) {
                                    if (cmd == "NLST") {
                                        sb.append("${vol.key}\r\n")
                                    } else {
                                        sb.append("drwxr-xr-x   1 owner    group               0 $nowStr ${vol.key}\r\n")
                                    }
                                }
                            } else {
                                val dir = virtualToReal(targetVirtual)
                                val entries = dir?.listFiles()
                                if (dir == null || !dir.exists() || !dir.isDirectory || entries == null) {
                                    send(550, "Failed to list directory.")
                                    dataSock.close()
                                    continue
                                }
                                for (entry in entries) {
                                    val perms = if (entry.isDirectory) "drwxr-xr-x" else "-rw-r--r--"
                                    val size = if (entry.isDirectory) 0L else entry.length()
                                    val dateStr = formatFtpDate(entry.lastModified())
                                    if (cmd == "NLST") {
                                        sb.append("${entry.name}\r\n")
                                    } else {
                                        val paddedSize = size.toString().padStart(12, ' ')
                                        sb.append("$perms   1 owner    group    $paddedSize $dateStr ${entry.name}\r\n")
                                    }
                                }
                            }

                            dataSock.getOutputStream().use { out ->
                                out.write(sb.toString().toByteArray(StandardCharsets.UTF_8))
                                out.flush()
                            }
                            send(226, "Directory listing sent.")
                        } catch (_: Exception) {
                            send(451, "Error listing directory.")
                        } finally {
                            try { dataSock.close() } catch (_: Exception) {}
                        }
                    }

                    "RETR" -> {
                        val file = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (file == null || !file.exists() || !file.isFile) {
                            send(550, "File not found.")
                            continue
                        }
                        val dataSock = openDataSocket(session, ::send) ?: continue
                        try {
                            BufferedInputStream(FileInputStream(file)).use { input ->
                                BufferedOutputStream(dataSock.getOutputStream()).use { output ->
                                    val buf = ByteArray(65536)
                                    var read: Int
                                    while (input.read(buf).also { read = it } != -1) {
                                        output.write(buf, 0, read)
                                        val totalDown = bytesDownloaded.addAndGet(read.toLong())
                                        listener.onStats(totalDown, bytesUploaded.get())
                                    }
                                    output.flush()
                                }
                            }
                            send(226, "Transfer complete.")
                        } catch (_: Exception) {
                            send(451, "Error reading file.")
                        } finally {
                            try { dataSock.close() } catch (_: Exception) {}
                        }
                    }

                    "STOR" -> {
                        if (readOnly) {
                            send(550, "Server is in read-only mode.")
                            continue
                        }
                        val file = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (file == null) {
                            send(550, "Enter a storage drive (e.g. Internal) before uploading.")
                            continue
                        }
                        val dataSock = openDataSocket(session, ::send) ?: continue
                        try {
                            file.parentFile?.mkdirs()
                            BufferedInputStream(dataSock.getInputStream()).use { input ->
                                BufferedOutputStream(FileOutputStream(file)).use { output ->
                                    val buf = ByteArray(65536)
                                    var read: Int
                                    while (input.read(buf).also { read = it } != -1) {
                                        output.write(buf, 0, read)
                                        val totalUp = bytesUploaded.addAndGet(read.toLong())
                                        listener.onStats(bytesDownloaded.get(), totalUp)
                                    }
                                    output.flush()
                                }
                            }
                            send(226, "File stored successfully.")
                        } catch (_: Exception) {
                            send(451, "Error writing file.")
                        } finally {
                            try { dataSock.close() } catch (_: Exception) {}
                        }
                    }

                    "SIZE" -> {
                        val file = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (file != null && file.exists() && file.isFile) {
                            send(213, file.length().toString())
                        } else {
                            send(550, "Could not get file size.")
                        }
                    }

                    "DELE" -> {
                        if (readOnly) {
                            send(550, "Server is in read-only mode.")
                            continue
                        }
                        val file = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (file != null && file.exists() && file.delete()) {
                            send(250, "File deleted successfully.")
                        } else {
                            send(550, "Could not delete file.")
                        }
                    }

                    "MKD", "XMKD" -> {
                        if (readOnly) {
                            send(550, "Server is in read-only mode.")
                            continue
                        }
                        val dir = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (dir != null && (dir.exists() || dir.mkdirs())) {
                            send(257, "\"$arg\" directory created.")
                        } else {
                            send(550, "Could not create directory.")
                        }
                    }

                    "RMD", "XRMD" -> {
                        if (readOnly) {
                            send(550, "Server is in read-only mode.")
                            continue
                        }
                        val dir = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (dir != null && dir.exists() && dir.deleteRecursively()) {
                            send(250, "Directory removed.")
                        } else {
                            send(550, "Could not remove directory.")
                        }
                    }

                    "RNFR" -> {
                        if (readOnly) {
                            send(550, "Server is in read-only mode.")
                            continue
                        }
                        val f = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (f != null && f.exists()) {
                            session.renameFrom = f
                            send(350, "Ready for RNTO.")
                        } else {
                            send(550, "File does not exist.")
                        }
                    }

                    "RNTO" -> {
                        val src = session.renameFrom
                        session.renameFrom = null
                        val dst = virtualToReal(resolveVirtual(session.currentDir, arg))
                        if (src != null && dst != null && src.renameTo(dst)) {
                            send(250, "Rename successful.")
                        } else {
                            send(550, "Rename failed.")
                        }
                    }

                    "NOOP" -> send(200, "NOOP OK.")

                    "QUIT" -> {
                        send(221, "Goodbye from MatrixWifi-Server&Client.")
                        break
                    }

                    else -> send(502, "Command '$cmd' not implemented.")
                }
            }
        } catch (_: Exception) {
        } finally {
            try { session.passiveServer?.close() } catch (_: Exception) {}
            try { socket.close() } catch (_: Exception) {}
            clients.remove(id)
            listener.onClientChanged()
        }
    }

    private fun openDataSocket(session: ClientSession, send: (Int, String) -> Unit): Socket? {
        val ps = session.passiveServer
        if (ps != null && !ps.isClosed) {
            send(150, "Opening BINARY mode data connection.")
            return try {
                val s = ps.accept()
                try { ps.close() } catch (_: Exception) {}
                session.passiveServer = null
                s
            } catch (_: Exception) {
                send(425, "Cannot open data connection.")
                null
            }
        }

        val host = session.activeHost
        val port = session.activePort
        if (host != null && port > 0) {
            send(150, "Opening BINARY mode active data connection.")
            return try {
                Socket(host, port)
            } catch (_: Exception) {
                send(425, "Cannot open active data connection.")
                null
            }
        }

        send(425, "Use PASV or PORT first.")
        return null
    }
}
