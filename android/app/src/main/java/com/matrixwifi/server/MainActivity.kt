package com.matrixwifi.server

import android.Manifest
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private val pendingShareQueued = AtomicBoolean(false)
    private val webServerReady = AtomicBoolean(false)

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingWebPermissionRequest
        pendingWebPermissionRequest = null
        if (req != null) {
            if (granted) req.grant(req.resources) else req.deny()
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        val uris: Array<Uri>? = if (result.resultCode == RESULT_OK && result.data != null) {
            val data = result.data!!
            val clip = data.clipData
            if (clip != null && clip.itemCount > 0) {
                Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
            } else if (data.data != null) {
                arrayOf(data.data!!)
            } else {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
            }
        } else {
            null
        }
        callback.onReceiveValue(uris)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            setBackgroundColor(0xFF090A0D.toInt())
        }
        setContentView(webView)

        configureWebView()
        val launchedViaShare = handleIncomingShareIntent(intent)
        checkAndRequestPermissions(skipAllFilesPrompt = launchedViaShare)

        val serviceIntent = Intent(this, FtpServerService::class.java).apply {
            action = FtpServerService.ACTION_START
        }
        ContextCompat.startForegroundService(this, serviceIntent)

        loadLocalServerWhenReady()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingShareIntent(intent)
    }

    @Suppress("DEPRECATION")
    private fun extractSharedUris(incomingIntent: Intent?): List<Uri> {
        if (incomingIntent == null) return emptyList()
        val action = incomingIntent.action ?: return emptyList()
        val result = linkedSetOf<Uri>()

        if (action == Intent.ACTION_SEND) {
            val singleUri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                incomingIntent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                incomingIntent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
            }
            if (singleUri != null) result.add(singleUri)
        } else if (action == Intent.ACTION_SEND_MULTIPLE) {
            val multiUris = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                incomingIntent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                incomingIntent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
            }
            if (multiUris != null) {
                for (u in multiUris) {
                    if (u != null) result.add(u)
                }
            }
        }

        val clip = incomingIntent.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) {
                val u = clip.getItemAt(i)?.uri
                if (u != null) result.add(u)
            }
        }
        return result.toList()
    }

    private fun resolveDisplayName(uri: Uri, index: Int): String {
        var rawName: String? = null
        try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) rawName = cursor.getString(idx)
                }
            }
        } catch (_: Exception) {
        }

        val fallbackBase = rawName?.trim()?.takeIf { it.isNotEmpty() }
            ?: uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotEmpty() }
            ?: "shared_item_${index + 1}"

        var safeName = fallbackBase.replace(Regex("[\\\\/:*?\"<>|]"), "_")
        if (!safeName.contains('.')) {
            val mime = try { contentResolver.getType(uri) } catch (_: Exception) { null }
            val ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime)
            if (!ext.isNullOrBlank()) safeName = "$safeName.$ext"
        }
        return safeName
    }

    private fun handleIncomingShareIntent(incomingIntent: Intent?): Boolean {
        val uris = extractSharedUris(incomingIntent)
        if (uris.isEmpty()) return false

        pendingShareQueued.set(true)
        Thread {
            val inboxDir = File(cacheDir, "shared_inbox").apply { mkdirs() }
            inboxDir.listFiles()?.forEach { it.delete() }

            var stagedCount = 0
            for ((idx, uri) in uris.withIndex()) {
                try {
                    val baseName = resolveDisplayName(uri, idx)
                    var destFile = File(inboxDir, baseName)
                    if (destFile.exists()) {
                        val dot = baseName.lastIndexOf('.')
                        val stem = if (dot > 0) baseName.substring(0, dot) else baseName
                        val ext = if (dot > 0) baseName.substring(dot) else ""
                        destFile = File(inboxDir, "${stem}_${idx + 1}$ext")
                    }
                    contentResolver.openInputStream(uri)?.use { input ->
                        FileOutputStream(destFile).use { output ->
                            input.copyTo(output, bufferSize = 65536)
                        }
                    }
                    if (destFile.exists() && destFile.length() > 0L) {
                        stagedCount++
                    }
                } catch (_: Exception) {
                }
            }

            runOnUiThread {
                if (stagedCount > 0) {
                    Toast.makeText(
                        this,
                        "$stagedCount shared item(s) ready in FTP Client",
                        Toast.LENGTH_SHORT
                    ).show()
                    if (webServerReady.get()) {
                        val currentUrl = webView.url ?: ""
                        if (currentUrl.startsWith("http://127.0.0.1:8080")) {
                            webView.evaluateJavascript(
                                "window.__onMatrixSharedIntent && window.__onMatrixSharedIntent();",
                                null
                            )
                        } else {
                            webView.loadUrl("http://127.0.0.1:8080/?tab=client&shared=1")
                        }
                    }
                } else {
                    Toast.makeText(this, "Unable to read shared item(s)", Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
        return true
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                if (url != null && (
                    url.startsWith("http://127.0.0.1") ||
                    url.startsWith("http://localhost") ||
                    url.startsWith("http://192.168.") ||
                    url.startsWith("http://10.") ||
                    url.startsWith("http://172.")
                )) {
                    return false
                }
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    return true
                }
                return false
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val needsCamera = request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                if (needsCamera) {
                    runOnUiThread {
                        if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                            request.grant(request.resources)
                        } else {
                            pendingWebPermissionRequest?.deny()
                            pendingWebPermissionRequest = request
                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        }
                    }
                } else {
                    request.deny()
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                return try {
                    val allowMulti = fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    val acceptTypes = fileChooserParams?.acceptTypes ?: emptyArray()
                    val wantsImageOnly = acceptTypes.any { it.startsWith("image/") }
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = if (wantsImageOnly) "image/*" else "*/*"
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMulti)
                    }
                    val chooser = Intent.createChooser(intent, if (wantsImageOnly) "Select QR image" else "Select files to transfer")
                    if (wantsImageOnly && fileChooserParams?.isCaptureEnabled == true) {
                        val camIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                        if (camIntent.resolveActivity(packageManager) != null) {
                            chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camIntent))
                        }
                    }
                    fileChooserLauncher.launch(chooser)
                    true
                } catch (e: Exception) {
                    filePathCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            try {
                val request = DownloadManager.Request(Uri.parse(url))
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                request.setMimeType(mimeType)
                request.addRequestHeader("User-Agent", userAgent)
                request.setTitle(fileName)
                request.setDescription("Downloading via MatrixWifi-Server&Client")
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(request)
                Toast.makeText(this, "Saving $fileName to Downloads", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(this, "Download failed: ${e.message}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun loadLocalServerWhenReady() {
        Thread {
            var ready = false
            for (attempt in 1..25) {
                try {
                    val conn = URL("http://127.0.0.1:8080/api/status").openConnection() as HttpURLConnection
                    conn.connectTimeout = 200
                    conn.readTimeout = 200
                    if (conn.responseCode == 200) {
                        ready = true
                        conn.disconnect()
                        break
                    }
                    conn.disconnect()
                } catch (_: Exception) {
                }
                Thread.sleep(150)
            }
            runOnUiThread {
                if (ready) {
                    webServerReady.set(true)
                    val targetUrl = if (pendingShareQueued.get()) {
                        "http://127.0.0.1:8080/?tab=client&shared=1"
                    } else {
                        "http://127.0.0.1:8080/"
                    }
                    webView.loadUrl(targetUrl)
                } else {
                    webView.loadUrl("file:///android_asset/index.html")
                }
            }
        }.start()
    }

    private fun checkAndRequestPermissions(skipAllFilesPrompt: Boolean = false) {
        val runtimePermissions = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                runtimePermissions.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.NEARBY_WIFI_DEVICES) != PackageManager.PERMISSION_GRANTED) {
                runtimePermissions.add(Manifest.permission.NEARBY_WIFI_DEVICES)
            }
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                runtimePermissions.add(Manifest.permission.READ_EXTERNAL_STORAGE)
                runtimePermissions.add(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            }
        }

        if (runtimePermissions.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, runtimePermissions.toTypedArray(), 101)
        }

        if (!skipAllFilesPrompt && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !Environment.isExternalStorageManager()) {
            try {
                val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(intent)
            } catch (_: Exception) {
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
