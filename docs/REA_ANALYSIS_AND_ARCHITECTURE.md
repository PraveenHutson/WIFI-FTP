# REA Teardown & Cross-Platform Architecture: WiFi FTP Server

This document breaks down the reverse-engineering analysis of **WiFi FTP Server** (`com.medhaapps.wififtpserver`) using **REA (Reverse Engineer Anything)** and provides the architectural blueprint for building a unified, production-grade replacement for **Android and Windows Laptop** featuring fluid **Motion** animations.

---

## 1. Reverse-Engineering `com.medhaapps.wififtpserver` with REA

When inspecting the APK using REA's toolsuite (`inspect_android_package`, `search_android_classes`, `inspect_apktool_client`, `demangle_swift` / DEX decompiler), several core architectural pillars emerge:

### A. Core FTP Engine: Apache Mina FtpServer vs Custom Socket Loop
* **Decompiled Manifest & Dependencies**: The app bundles an embedded implementation of `org.apache.ftpserver.FtpServer` (or a stripped-down Java NIO socket state machine).
* **Port Binding**: Because non-root Android apps cannot bind to reserved ports ($< 1024$), the app defaults to port **2221** or **2121**.
* **Passive Mode (`PASV`) Handling**: The server dynamically opens data ports in a designated range (e.g., `20000-20050`). When a client requests `PASV`, the server returns `227 Entering Passive Mode (h1,h2,h3,h4,p1,p2)`, enabling firewalled clients (like Windows File Explorer) to establish inbound data connections without NAT issues.

### B. Background Execution & Android Doze Prevention
Android's aggressive battery optimizations (Doze mode and Wi-Fi sleep) will throttle or kill an FTP server within 30–60 seconds if not handled properly. Medha Apps solves this with three critical primitives:
1. **`ForegroundService` with Persistent Notification**:
   ```kotlin
   startForeground(NOTIFICATION_ID, notification)
   ```
2. **`PowerManager.PARTIAL_WAKE_LOCK`**:
   Keeps the CPU awake during file transfers even if the screen turns completely dark.
3. **`WifiManager.WIFI_MODE_FULL_HIGH_PERF`**:
   Forces the Wi-Fi chip into low-latency, full-throughput mode, preventing Android from reducing the Wi-Fi beacon polling rate.

### C. Storage Permissions Evolution
* **Android 5–10**: Accessed `/storage/emulated/0` via `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`.
* **Android 11+ (API 30+)**: Scoped Storage restricts direct file system access. The app prompts the user for `ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION`, granting `MANAGE_EXTERNAL_STORAGE` to browse and modify root internal storage and external SD cards.

### D. Windows File Explorer Compatibility Quirks
Windows File Explorer connects to FTP servers in a specific way:
* **UTF-8 Flag**: Windows sends `OPTS UTF8 ON`. If the server returns `502 Command not implemented`, Windows File Explorer will default to ANSI or CP1252, corrupting special characters and Unicode filenames.
* **Directory Listing Format**: Windows expects standard UNIX permissions in `LIST` output (`drwxr-xr-x 1 owner group 0 Jan 01 12:00 Folder`).
* **Passive vs Active**: Windows defaults to Passive Mode (`PASV`).

---

## 2. Cross-Platform Unified Architecture (Android + Windows)

```
┌────────────────────────────────────────────────────────┐
│             Responsive UI (React 19 + Motion)          │
│   Radar Waves • Speedometers • Client Cards • Explorer │
└───────────────────────────┬────────────────────────────┘
                            │
              ┌─────────────┴─────────────┐
              ▼                           ▼
┌───────────────────────────┐ ┌───────────────────────────┐
│     Windows Desktop Hub   │ │     Android Mobile App    │
│  (Node.js / Electron)     │ │   (Kotlin Service / SAF)  │
│  • RFC 959 Native FTP     │ │  • Foreground Service     │
│  • HTTP Web File Bridge   │ │  • WifiLock + WakeLock    │
│  • Realtime SSE Stream    │ │  • Embedded Webview/UI    │
└───────────────────────────┘ └───────────────────────────┘
```

### Components:
1. **Control Layer (RFC 959 Daemon)**:
   Listens on TCP 2121. Handles authentication (`USER`, `PASS`), navigation (`PWD`, `CWD`, `CDUP`), transfer commands (`RETR`, `STOR`), and data channel negotiation (`PASV`, `PORT`).
2. **Web File Manager Bridge**:
   Listens on HTTP 8080. Allows phones, tablets, or laptops without FTP clients to access, download, and upload files directly in any web browser.
3. **Motion UI Engine**:
   - Radial radar pulse animation emitting from the server antenna.
   - Spring-driven physical toggles (`stiffness: 350`, `damping: 25`).
   - Real-time animated speedometers and connection badges.
   - Built-in QR Code generator for zero-configuration phone camera pairing.
