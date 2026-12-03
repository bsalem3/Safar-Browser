# سفر — Safar Browser

[العربية](README.ar.md)

A private, modern Windows browser built on Chromium (Electron), with an Arabic/English interface and the Cairo font.
No accounts, no usage statistics, and no connection to any server of its own. All your data stays on your device.

## Download
Get `Safar-Setup-<version>.exe` from the [Releases](https://github.com/bsalem3/Safar-Browser/releases) page and run it. Requires Windows 10 or later (64-bit). A portable build, `Safar-win-x64.zip`, is also available.

## Features

### 🔒 Privacy and protection
- Ads and trackers blocked with a local list, a per-page counter, and a shield button to turn blocking off for a specific site.
- Automatic upgrade to HTTPS, with an option to continue over HTTP when necessary.
- Global Privacy Control and Do Not Track signals, third-party cookies blocked, and less Referer data.
- IP protection from WebRTC leaks.
- Fingerprinting protection (canvas, graphics card, audio, processor, memory, battery), which can be turned off for a single site.
- Secure DNS (DoH): off by default. Cloudflare, Cloudflare Family, Quad9, or a custom provider.
- Automatically reject cookie banners and block audio/video autoplay (both off by default, with a per-site exception).
- Dangerous-site protection: phishing and malware lists (PhishTank, OpenPhish, URLhaus) are downloaded and checked on your device, with a warning page before the site opens.
- Site permissions (location, camera, microphone, notifications) are off by default and managed per site from the lock icon, which also shows the connection status, cookie count, and clears site data.
- Private browsing windows: an in-memory session with no history and no files.
- Clear data on exit, with a list of sites that keep their data.
- Clear browsing data with a time range (last hour, 24 hours, 7 days, 4 weeks, or all time).
- HTTP authentication (Basic/Digest/NTLM): an in-browser sign-in dialog for sites that ask for a username and password before the page opens.
- Built-in security: web pages are isolated and cannot reach settings or passwords, and Electron security fuses are set.

### 🔑 Passwords
- Protected by Windows Hello (fingerprint, face, or PIN) or a master password, and the file is encrypted with your Windows account key.
- Automatic lock after 1 to 30 minutes, and an option to require verification before autofill.
- Save bar after sign-in: Save / Not now / Never save for this site. Supports two-step sign-in and does not mistake verification codes for passwords.
- The key button in the address bar fills the fields only when you click it.
- Strong password generator (16 characters) on sign-up pages.

### 🗂️ Tabs and windows
- Drag tabs to reorder them, out of the strip into a new window, or into another window, and open multiple windows.
- Tab groups with names and colors (9 colors) that collapse, drag, and are saved with the session.
- Pin tabs, an audio icon with one-click mute, and a right-click menu (duplicate, close others, and more).
- Reopen closed tabs or windows (Ctrl+Shift+T) and search across all tabs (Ctrl+Shift+A).
- Suspend unused tabs to save memory, a hover card showing a tab's memory usage, and a Task Manager (Shift+Esc).
- Battery saver, full screen (F11), Windows taskbar jump list ("New window" and "New private window"), and the browser remembers window size and position.

### 📜 History and sessions
- A history page grouped by day, with search, per-site filtering, multi-select delete, and continuous loading.
- The "History" menu shows the last 10 sessions, and the previous session can be restored on startup.

### ⭐ Bookmarks
- Chrome-style: nested folders, a bookmarks bar, "Other bookmarks", and a manager with a folder tree and search.
- Import and export in Chrome format (HTML) or JSON.
- Site icons are fetched smartly and quietly in the background.

### 🏠 New tab page
- Shortcuts (from bookmarks or most visited), clock and date, weather by city, and a counter of what Safar has blocked, all customizable.

### 🎨 Appearance
- Arabic and English interface with the Cairo font, themes, light/dark/system mode, and a custom accent color.
- Dark mode for sites, with a per-site exception.

### 📖 Reading, translation, and writing
- Reader mode (Alt+R) in the Cairo font, with control over size, width, and background.
- Page translation via Google Translate only when you ask (about 30 languages).
- A fully local spell checker for Arabic, English, French, Spanish, and German, with a personal dictionary.

### 📥 Downloads
- Progress indicator, quick list, a full downloads page, pause, resume, cancel, and resume after interruption.
- A download never overwrites an existing file ("report (1).pdf", as in Chrome).
- Video and audio download from YouTube, Facebook, Instagram, TikTok, X, and more (HLS and DASH, quality choice, MP3). DRM-protected content is not supported.

### 🛠️ Built-in tools
- Screenshot (visible area or full page), picture-in-picture, QR code for the page, print, developer tools (F12), and a PDF viewer.
- Right-click on an image: copy, open, save, copy address.

### 🧩 Extensions
- Install Chrome extensions from the store, with a compatibility layer that adds most Chrome APIs that Electron does not provide (tabs, windows, storage, cookies, downloads, declarativeNetRequest, nativeMessaging, fontSettings, and more).
- The IDM Integration Module extension works, and Safar is registered in IDM's browser list.
- Not supported: blocking requests via webRequestBlocking, sidePanel, and some specialized APIs. Extensions are not updated automatically and do not run in private windows.
- An error log per extension: Settings → Extensions → the (i) button.

### 🧹 Cleanup
- Scan browser leftovers (old update files, leftovers of removed extensions, cancelled downloads, temp files, crash reports) and delete them in one click.
- Delete old history automatically, limit the cache size, and delete cookies of abandoned sites.

### 💾 Transfer and backup
- Import from Chrome, Edge, Brave, Vivaldi, and Opera (bookmarks, history, passwords), and import passwords from CSV.
- Local encrypted backup (AES-256-GCM, with a key derived by scrypt from a password you choose), saved as a `.safarbak` file that stays on your device. Choose what to back up and what to restore, by merging or replacing. A backup can only be created or restored after unlocking password protection.

### 🔄 Updates
- Automatic updates from GitHub Releases: a check after launch and every 6 hours, background download with SHA-256 verification, and install on exit or with the "Update" button.
- Quick update (`Safar-app-<ver>-e<electron>.asar`) when the Electron engine has not changed; otherwise the full installer is used.

## Optional external services
Safar itself does not connect to servers of its own, but some features contact public services when you use them: GitHub (updates and dangerous-site lists), Open-Meteo (weather on the new tab page), Google Translate (when you request a translation), and the DNS provider you choose if you enable DoH.

## Shortcuts
Ctrl+T tab · Ctrl+W close · Ctrl+Shift+T reopen · Ctrl+L address bar · Ctrl+R/F5 reload · Ctrl+D bookmark
Ctrl+F find · Ctrl+Shift+B bookmarks bar · Ctrl+Shift+N private window · Ctrl+Shift+A search tabs
Alt+←/→ navigate · Alt+R reader mode · Alt+P picture-in-picture · Ctrl+Shift+S screenshot
Ctrl+H history · Ctrl+, settings · Ctrl +/-/0 zoom · F11 full screen · F12 developer tools · Shift+Esc Task Manager

## Where is data stored?
The `%APPDATA%\Safar` folder on your device only (settings, bookmarks, history, and passwords in `passwords.bin`, encrypted with your Windows account key via DPAPI).

## Run from source
1. Install Node.js (LTS).
2. From inside the folder:

       npm install
       npm start

## Official build (installer + quick update + portable)

    npm ci && npm run fetch-bin
    MAKENSIS=/path/to/makensis npm run dist:win

Works on Linux/WSL/Git Bash and produces, in `dist/installer/`: `Safar-Setup-<ver>.exe`, `Safar-app-<ver>-e<electron>.asar`, and `Safar-win-x64.zip`.
(NSIS scripts are in `installer/`, Electron security fuses in `scripts/fuses.mjs`.)

Quick build on Windows with electron-builder: `npm run dist` (or double-click `build.bat`).

## Publishing via GitHub
Pushing a tag builds the release and uploads it to Releases automatically (via `.github/workflows/build.yml`):

    git tag v1.3.8
    git push origin v1.3.8

The repository must be public, and the installer must be named exactly `Safar-Setup-X.Y.Z.exe` for automatic updates to work.

## File structure
- `main.js` — the main process (privacy, storage, encryption)
- `preload.js` — a safe, limited bridge between the interface and the system
- `ext.js`, `ext-compat.js` — extensions and the compatibility layer
- `installer/` — installer and update scripts
- `src/` — the interface (index.html, styles.css, app.js, i18n.js, fonts/)
