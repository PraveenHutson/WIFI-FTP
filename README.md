# MatrixWifi-Server&Client

**High-Speed Cross-Platform Wi-Fi File Transfer Hub** for **Windows**, **macOS**, **Android**, and **iOS** — transfer files wirelessly between **Phone ↔ Phone**, **Phone ↔ PC/Mac**, and **PC ↔ Mac** over local Wi-Fi or hotspot with no cables or cloud limits.

---

## Downloads

Installers are built automatically for all 4 platforms via [GitHub Actions](https://github.com/PraveenHutson/WIFI-FTP/actions) and published to [GitHub Releases (Latest)](https://github.com/PraveenHutson/WIFI-FTP/releases/latest):

| Platform | File | Download Location | Notes |
| --- | --- | --- | --- |
| **Windows (x64)** | `MatrixWifi-Server-Client-2.0.0-Portable.exe` | [Latest Release](https://github.com/PraveenHutson/WIFI-FTP/releases/latest) | Standalone portable `.exe`, no installation needed |
| **macOS (Universal)** | `.dmg` / `.zip` | [Latest Release](https://github.com/PraveenHutson/WIFI-FTP/releases/latest) | Apple Silicon + Intel universal app |
| **Android** | `MatrixWifi-Server-Client-2.0.0-Android.apk` | [Latest Release](https://github.com/PraveenHutson/WIFI-FTP/releases/latest) | Direct APK install (Android 7+) |
| **iPhone / iPad (iOS)** | `MatrixWifi-Server-Client-2.0.0-iOS-Unsigned.ipa` | [Latest Release](https://github.com/PraveenHutson/WIFI-FTP/releases/latest) | Unsigned `.ipa` (sideload with AltStore / SideStore or Xcode) |

> If a release is still building after a push, open the latest run in [**Actions**](https://github.com/PraveenHutson/WIFI-FTP/actions) to watch progress or download build artifacts directly.

---

## Step-by-Step Setup & Installation

### Windows (Portable `.exe`)
1. Download `MatrixWifi-Server-Client-2.0.0-Portable.exe` from [Releases](https://github.com/PraveenHutson/WIFI-FTP/releases/latest).
2. Double-click the `.exe` to launch the standalone desktop window *(if Windows SmartScreen prompts for an unsigned app, click **More info → Run anyway**)*.
3. Allow **Private networks** access in Windows Defender Firewall so other devices on your Wi-Fi can connect.
4. The app opens in **Standby** mode for safety. Click **Start server** in **Server Hub** when you are ready to host files.

### macOS (`.dmg` / `.zip`)
1. Download the macOS `.dmg` (or `.zip`) from [Releases](https://github.com/PraveenHutson/WIFI-FTP/releases/latest).
2. Drag **`MatrixWifi-Server&Client.app`** into **Applications**.
3. On first launch, **right-click → Open** (required once for unsigned macOS apps).
4. Click **Start server** to share Macintosh HD, Home, and mounted `/Volumes/*` drives.

### Android (`.apk`)
1. Download `MatrixWifi-Server-Client-2.0.0-Android.apk` on your phone and install it *(enable "Install unknown apps" if prompted)*.
2. Open the app and grant **All Files Access** so all folders (Internal Storage, Downloads, DCIM, SD Card) are accessible.
3. Tap **Start server** to host your phone, or use **FTP Client** to connect outward to another device.
4. **Share straight from Gallery**: Select one or more photos/videos in Android Gallery → tap **Share → MatrixWifi-Server&Client**. The app opens **FTP Client** with those items pre-selected and ready to tap **Upload → Remote**.

### iPhone & iPad (`.ipa` / Xcode)
1. Download `MatrixWifi-Server-Client-2.0.0-iOS-Unsigned.ipa` from [Releases](https://github.com/PraveenHutson/WIFI-FTP/releases/latest).
2. Sideload the `.ipa` onto your iPhone/iPad using **AltStore**, **SideStore**, or sign & run from a Mac using Xcode (`cd ios && xcodegen generate && open MatrixWifi.xcodeproj`).
3. Allow **Local Network** permission on first launch.
4. Access transferred files inside the Apple **Files** app under **On My iPhone › MatrixWifi-Server&Client**, or share photos/videos via **Photos → Share → MatrixWifi-Server&Client**.

---

## How to Transfer Files Between Devices

1. Make sure both devices are on the **same Wi-Fi network** (or connect one device to the other's **Mobile Hotspot**).
2. Navigate using the tabs: **Server Hub → FTP Client → Files & Drives → Configuration → Activity Logs**.
3. **Method A — Browser / QR (Zero Setup on Receiver)**:
   - On Device 1 (**Server Hub**), click **Start server**, then click **Scan Phone**.
   - On Device 2, scan the **Phone web** QR code with your camera (or open `http://<IP>:8080`) to browse, preview thumbnails, upload, and download files.
4. **Method B — Windows File Explorer / macOS Finder**:
   - **Windows**: Press `Win + E`, click the address bar, enter `ftp://<IP>:2121`, and press `Enter`.
   - **macOS**: Press `Cmd + K` in Finder and enter `ftp://<IP>:2121`.
5. **Method C — Dual-Pane FTP Client (Device ↔ Device App Transfer)**:
   - Open the **FTP Client** tab, tap **Scan QR** (or select a discovered nearby device / saved profile) to connect, then move files in either direction (`Upload → Remote` or `Download → Local`).

---

## Run or Build from Source

```powershell
# Install dependencies and run local dashboard + server (Standby mode)
npm install
npm start
```

Available scripts in [package.json](package.json):
* `npm start` — Run headless Node HTTP/FTP console (`http://localhost:8080`)
* `npm run desktop` — Launch Electron desktop app locally
* `npm run build:win` — Build Windows standalone portable `.exe` into `dist/`
* `npm run build:mac` — Build universal macOS `.dmg` & `.zip` (requires macOS)

All 4 platform installers are built automatically via [`.github/workflows/build-all.yml`](.github/workflows/build-all.yml).
