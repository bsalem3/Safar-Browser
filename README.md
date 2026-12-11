<div align="center">
github: bsalem3
# سفر · Safar

**A fast, lightweight, privacy-first browser for Windows — Arabic & English**

[العربية](README.ar.md)

[⬇️ Download latest](https://github.com/bsalem3/Safar-Browser/releases/latest) · [🌐 Website](https://safar-browser.bsalem.workers.dev/)

</div>

---

## Foundation and engine
- Arabic and English interface with the Cairo font, and the whole interface mirrors with the language (right-to-left or the reverse).
- Built on the castlabs ECS 45.5 engine (an Electron build with Widevine support) and VMP-signed, so Netflix and protected content work.
- Widevine works like Brave: off by default, and a bar asks for your consent the first time a site needs it.
- The browser is protected against tampering: Electron fuses and asar integrity checking, and the app runs from the asar file only.
- Arabic and English installer with language selection, and a portable zip build.
- Automatic updates from GitHub: checks every 6 hours, downloads in the background with SHA-256 verification, and installs on exit.

## 🔒 Privacy and security
- Ads and trackers blocked with a local list, with a counter on the shield button and a switch to turn blocking off for a specific site.
- Automatic upgrade to HTTPS.
- Sends the GPC and Do Not Track signals.
- Third-party cookies blocked and Referer data reduced.
- IP protection from WebRTC leaks.
- Fingerprinting protection.
- Secure DNS (DoH).
- Dangerous-site protection: phishing and malware lists checked locally, with a warning page.
- Site permissions off by default, an "Allow / Block" bar on request, and a site information window from the lock icon.
- Private browsing windows with an in-memory session only.
- Clear data on exit, with a list of excluded sites where you stay signed in.
- No background connections to Google servers:
  - We disabled the Google components check on every launch.
  - We disabled the spell-check dictionary download from Google servers.

## 🔑 Passwords
- A password manager protected by Windows Hello (fingerprint/face/PIN), or a master password if Hello isn't set up.
- Automatic lock, verification happens in the main process, and the file is encrypted.
- A save bar after sign-in, and a key button that fills only on request, after verifying the site is the same one.
- Strong password generator.
- Copying never appears in the Windows clipboard history (Win+V), and the clipboard is cleared automatically.
- Import from Chrome, Edge, Brave, Vivaldi, and Opera, and from a CSV file.

## 🗂️ Tabs
- Reopen closed tabs, pin tabs, an audio icon with mute, and a full right-click menu.
- Drag to reorder, and a hover card showing memory usage.
- Tab groups: a name and 9 colors, collapse, and dragging an entire group.
- Vertical tabs (optional) with a resizable side panel, and the page title in the address bar.
- Tab search (Ctrl+Shift+A) with a collapsible "Recently closed" section.
- Suspend unused tabs to save memory, and a Task Manager (Shift+Esc).
- A bar when a page hangs, with a button to end it.
- Automatic picture-in-picture when you leave a tab with a playing video, which can be turned off in Settings.

## 👤 Profiles
- Each profile runs separately with its own data.
- A profile picture button in the bar to switch, add, and edit.
- External links open in the last profile you used.

## ⭐ Bookmarks and reading
- Chrome-style bookmarks: nested folders, drag and drop, and a manager with a tree and search.
- Import and export bookmarks (HTML and JSON).
- A "Read later" list inside the bookmarks menu, with read/unread marking.
- Reader mode (Alt+R) in the Cairo font, with control over size, width, and background.
- History with recently closed tabs and windows, and session restore.

## 🔎 Address bar
- Suggestions from your local data only.
- Keyboard layout correction:
  - Type «غخعفعلاث» and it suggests youtube.com.
  - Type «lvpfh» and it suggests searching for «مرحبا».
- "Paste and go" and "Paste and search".
- Page translation on explicit request, with "Always translate this site" and about 30 languages to choose from.
- QR code for the page.

## 🎬 Media
- Download video and audio from YouTube, Facebook, Instagram, TikTok, X, and more (via yt-dlp and ffmpeg).
- Screen sharing with a picker for a screen or a window.
- Manual picture-in-picture.
- Page screenshot.
- Gamepad support works.

## 📥 Downloads
- A progress-ring indicator and a quick list of recent downloads.
- Pause, resume, cancel, and resume of interrupted downloads.
- IDM integration: through its extension, or "IDM light mode".

## 🧩 Extensions
- Install Chrome extensions from the store, with a puzzle button, pinning extensions to the bar, and reordering by dragging.
- A compatibility layer that adds missing Chrome APIs, with an error log for each extension.

## ✍️ Writing
- A fully local spell checker: Arabic (handling "ال" and attached pronouns), plus English, French, Spanish, and German.

## 🎨 Interface and window
- Light and dark themes, and pop-up dialogs with a semi-transparent, blurred background.
- Default page zoom, find in page, print, a built-in PDF viewer, and opening local files.
- Full screen (F11), and the window size and position are remembered.

## ⚡ Performance
- Startup with Windows, and graphics acceleration.
- Battery saver: stops animations, suspends background tabs after 5 minutes, and defers updates.
- Dictionaries are released from memory after 10 minutes of no use.

| Current measurement | Value |
|---|---|
| CPU at idle | about 0.3% |
| Memory per tab | about 23 MB |

## 💾 Data
- Manual local encrypted backup (AES-256) with a password you choose, available only after unlocking protection.

## Optional external services
Safar does not connect to any server of its own, but some features contact public services only when you use them: GitHub (updates and dangerous-site lists), Google Translate (when you request a translation), the DNS provider you choose if you enable DoH, and the Widevine component from Google (only after you agree).

## Installation
1. Download `Safar-Setup-x.y.z.exe` from the [releases page](https://github.com/bsalem3/Safar-Browser/releases/latest).
2. Run it and follow the steps.

**Requirements:** Windows 10 / 11 (64-bit)

> Windows SmartScreen may warn because the installer is not code-signed yet: click "More info" → "Run anyway".

## Feedback
Open an [issue](https://github.com/bsalem3/Safar-Browser/issues) with your Safar version (Settings → About).

## License
© 2026 BSalem. All rights reserved.
Free for personal use. The source code may not be copied, modified, or redistributed. See [LICENSE](LICENSE) for details.
