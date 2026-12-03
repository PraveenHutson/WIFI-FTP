package com.matrixwifi.server

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

class FtpServerService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var nsdManager: NsdManager? = null
    private var registrationListener: NsdManager.RegistrationListener? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null
    private val discoveredPeers = ConcurrentHashMap<String, DiscoveredPeer>()

    private lateinit var ftpServer: KotlinFtpServer
    private lateinit var webServer: KotlinWebServer
    private var servicesStarted = false

    companion object {
        const val CHANNEL_ID = "MatrixWifi_Ftp_Channel"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "com.matrixwifi.server.ACTION_START"
        const val ACTION_STOP = "com.matrixwifi.server.ACTION_STOP"
        const val NSD_SERVICE_TYPE = "_matrixwifi._tcp."
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()

        val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.getDefault())
        val listener = object : ServerEventListener {
            override fun onLog(
                direction: String,
                clientId: String,
                command: String?,
                argument: String?,
                code: String?,
                message: String?
            ) {
                val payload = JSONObject().apply {
                    put("timestamp", timeFmt.format(Date()))
                    put("direction", direction)
                    put("clientId", clientId)
                    if (command != null) put("command", command)
                    if (argument != null) put("argument", argument)
                    if (code != null) put("code", code)
                    if (message != null) put("message", message)
                }
                webServer.broadcastSse("log", payload)
            }

            override fun onStats(downloaded: Long, uploaded: Long) {
                webServer.broadcastSse(
                    "stats",
                    JSONObject().put("downloaded", downloaded).put("uploaded", uploaded)
                )
            }

            override fun onStatusChanged(running: Boolean) {
                if (running) {
                    startNsd()
                } else {
                    stopNsd()
                }
                webServer.broadcastSse("status", JSONObject().put("running", running))
                updateNotification(running)
            }

            override fun onClientChanged() {
                webServer.broadcastSse("client:connected", JSONObject())
            }
        }

        ftpServer = KotlinFtpServer(applicationContext, listener)
        webServer = KotlinWebServer(applicationContext, ftpServer, 8080) {
            discoveredPeers.values.toList()
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopAllServices()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START, null -> {
                if (!servicesStarted) {
                    startAllServices()
                }
            }
        }
        return START_STICKY
    }

    private fun startAllServices() {
        servicesStarted = true
        acquireLocks()
        // Open UI console in Standby mode; FTP server starts only when user clicks Start server
        updateNotification(false)

        Thread {
            try {
                webServer.start()
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }.start()
    }

    private fun stopAllServices() {
        servicesStarted = false
        stopNsd()
        try { ftpServer.stop() } catch (_: Exception) {}
        try { webServer.stop() } catch (_: Exception) {}
        releaseLocks()
    }

    private fun buildNotification(ftpRunning: Boolean): android.app.Notification {
        val ip = NetworkUtils.getPrimaryIp()
        val subtitle = if (ftpRunning) {
            "Web http://$ip:8080  |  FTP :${ftpServer.port}"
        } else {
            "Standby — tap app to resume"
        }

        val openIntent = Intent(this, MainActivity::class.java)
        val openPending = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, FtpServerService::class.java).apply { action = ACTION_STOP }
        val stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("MatrixWifi-Server&Client")
            .setContentText(subtitle)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentIntent(openPending)
            .setOngoing(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPending)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun updateNotification(ftpRunning: Boolean) {
        val notification = buildNotification(ftpRunning)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    @Suppress("DEPRECATION")
    private fun acquireLocks() {
        try {
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MatrixWifi:FtpWakeLock").apply {
                setReferenceCounted(false)
                acquire(24 * 60 * 60 * 1000L)
            }

            val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = wifiManager.createWifiLock(mode, "MatrixWifi:FtpWifiLock").apply {
                setReferenceCounted(false)
                acquire()
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseLocks() {
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
            wifiLock?.let { if (it.isHeld) it.release() }
        } catch (_: Exception) {
        }
    }

    private fun startNsd() {
        if (nsdManager != null) return
        try {
            val mgr = getSystemService(Context.NSD_SERVICE) as? NsdManager ?: return
            nsdManager = mgr

            val serviceInfo = NsdServiceInfo().apply {
                serviceName = "MatrixWifi-${Build.MODEL.take(16)}"
                serviceType = NSD_SERVICE_TYPE
                port = ftpServer.port
            }

            val regListener = object : NsdManager.RegistrationListener {
                override fun onServiceRegistered(info: NsdServiceInfo) {}
                override fun onRegistrationFailed(info: NsdServiceInfo, errorCode: Int) {}
                override fun onServiceUnregistered(info: NsdServiceInfo) {}
                override fun onUnregistrationFailed(info: NsdServiceInfo, errorCode: Int) {}
            }
            registrationListener = regListener
            mgr.registerService(serviceInfo, NsdManager.PROTOCOL_DNS_SD, regListener)

            val discListener = object : NsdManager.DiscoveryListener {
                override fun onDiscoveryStarted(regType: String) {}
                override fun onServiceFound(service: NsdServiceInfo) {
                    if (!service.serviceType.contains("matrixwifi")) return
                    @Suppress("DEPRECATION")
                    mgr.resolveService(service, object : NsdManager.ResolveListener {
                        override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {}
                        override fun onServiceResolved(info: NsdServiceInfo) {
                            @Suppress("DEPRECATION")
                            val hostIp = info.host?.hostAddress ?: return
                            val myIps = NetworkUtils.getNetworkIps().map { it.address }
                            if (hostIp !in myIps && hostIp != "127.0.0.1") {
                                discoveredPeers[info.serviceName] = DiscoveredPeer(
                                    name = info.serviceName,
                                    host = hostIp,
                                    port = info.port
                                )
                            }
                        }
                    })
                }
                override fun onServiceLost(service: NsdServiceInfo) {
                    discoveredPeers.remove(service.serviceName)
                }
                override fun onDiscoveryStopped(serviceType: String) {}
                override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
                override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            }
            discoveryListener = discListener
            mgr.discoverServices(NSD_SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, discListener)
        } catch (_: Exception) {
        }
    }

    private fun stopNsd() {
        try {
            registrationListener?.let { nsdManager?.unregisterService(it) }
            discoveryListener?.let { nsdManager?.stopServiceDiscovery(it) }
        } catch (_: Exception) {
        }
        nsdManager = null
        registrationListener = null
        discoveryListener = null
        discoveredPeers.clear()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val serviceChannel = NotificationChannel(
                CHANNEL_ID,
                "MatrixWifi-Server&Client Channel",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows active wireless transfer status for MatrixWifi-Server&Client"
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(serviceChannel)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        stopAllServices()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
