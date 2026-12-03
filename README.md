# MatrixWifi-Server&Client: High-Speed WiFi FTP Server & Cross-Platform Hub

A production-grade, wireless file-sharing solution for **Windows Laptops** and **Mobile Phones (Android)**, inspired by Medha Apps' *WiFi FTP Server* (`com.medhaapps.wififtpserver`), deconstructed using **REA (Reverse Engineer Anything)** and elevated with fluid **Motion** animations.

---

## 🌟 Key Highlights

1. **Zero-Configuration Wireless Transfers**:
   - Turn your Windows Laptop or Mobile Phone into an RFC 959 compliant FTP/FTPS server.
   - Access files directly from **Windows File Explorer** (`ftp://10.x.x.x:2121`) without any third-party desktop client.
2. **Integrated Web File Explorer Bridge**:
   - Also listens on HTTP (`http://10.x.x.x:8080`), enabling phones, smart TVs, and browsers to upload and download files without needing an FTP app!
3. **Motion-Powered Interactive UI**:
   - Real-time radar wave pulse animations indicating live Wi-Fi listening state.
   - Spring-driven micro-interactions (`stiffness: 350, damping: 25`).
   - Live transfer speedometer and real-time protocol log streamer.
   - Instant QR code generator for zero-typing phone camera connection.
4. **Deep REA Reverse-Engineering Blueprint**:
   - Complete analysis of battery optimization, `WifiLock` (`WIFI_MODE_FULL_HIGH_PERF`), `WakeLock`, and Scoped Storage on Android 11+.

---

## 🚀 Quick Start (Windows Laptop)

### 1. Run the Hub
From `C:\Users\Praveen\.gemini\antigravity\scratch\wifi-ftp-hub`:
```powershell
node server/index.js
```
The server will automatically detect your Wi-Fi IP and display:
* **FTP Endpoint**: `ftp://<Your-WiFi-IP>:2121`
* **Web Dashboard**: `http://<Your-WiFi-IP>:8080`

### 2. Connect from Windows File Explorer
1. Press `Win + E` on any Windows PC connected to the same Wi-Fi.
2. Click the address bar at the top (or press `Ctrl + L`).
3. Type: `ftp://<Your-WiFi-IP>:2121` and press `Enter`.
4. Drag and drop any files or folders to transfer wirelessly at full local Wi-Fi speeds!

### 3. Connect from Mobile Phone
* **Option A (No App Required / PWA)**: Open phone camera, scan the QR code on the web dashboard, and manage files in Chrome or Safari. Tap "Add to Home Screen" to install as a native app!
* **Option B (FTP Client)**: In apps like Solid Explorer, MiXplorer, or Cx File Explorer, add an FTP server pointing to `<Your-WiFi-IP>` on port `2121`.

---

## 📱 Compiling the Mobile APK

The complete Android project is configured in `android/`:
* Push to GitHub to trigger the automated build in [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) which outputs `MatrixWifi-Server-APK`.
* Or open `android/` directly in Android Studio and select **Build > Build APK(s)**.
