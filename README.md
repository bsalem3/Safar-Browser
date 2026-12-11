<div align="center">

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
- Full ad blocking, on by default: the Ghostery engine with the EasyList, EasyPrivacy, uBlock Origin and Peter Lowe lists (about 157,000 rules). It blocks by full request path, hides empty ad spaces, and keeps pages from breaking. The engine ships with the installer, updates itself daily, runs entirely on your device, and can be turned off for a specific site from the shield button (with a counter of what was blocked).
- Tracking parameters (utm_*, fbclid, gclid and more) are removed from links before the page opens.
- Automatic upgrade to HTTPS.
- Sends the GPC and Do Not Track signals.
- Third-party cookies blocked and Referer data reduced.
- IP protection from WebRTC leaks.
- Fingerprinting protection.
- Passkeys: sign in with Windows Hello, and see and delete the passkeys saved on your device.
- Secure DNS (DoH).
- Dangerous-site protection: phishing and malware lists checked locally, with a warning page.
- Site permissions off by default, an "Allow / Block" bar on request, and a site information window from the lock icon.
- Private browsing windows with an in-memory session only.
- Clear data on exit, with a list of excluded sites where you stay signed in.
- No background connections to Google servers, apart from two things you control: the daily update check for extensions you installed from the Chrome Web Store, and sync if you turn it on.
  - We disabled the Google components check on every launch.
  - We disabled the spell-check dictionary download from Google servers.

## 🔑 Passwords
- A password manager protected by Windows Hello (fingerprint/face/PIN), or a master password if Hello isn't set up.
- Automatic lock, verification happens in the main process, and the file is encrypted.
- A save bar after sign-in, and a key button that fills only on request, after verifying the site is the same one.
- Strong password generator.
- Copying never appears in the Windows clipboard history (Win+V), and the clipboard is cleared automatically.
- Import from Chrome, Edge, Brave, Vivaldi, and Opera, and from a CSV file.
- Password checkup: finds passwords leaked in known breaches (Have I Been Pwned), weak ones, and ones reused across sites. Your passwords are never sent: only the first 5 characters of a fingerprint, and the comparison happens on your device.

## 🗂️ Tabs
- Reopen closed tabs, pin tabs, an audio icon with mute, and a full right-click menu.
- Drag to reorder, and a hover card showing memory usage.
- Tab groups: a name and 9 colors, collapse, and dragging an entire group.
- Vertical tabs (optional) with a resizable side panel, and the page title in the address bar.
- Tab search (Ctrl+Shift+A) with a collapsible "Recently closed" section.
- Sleeping tabs: a background tab you haven't opened for 5 minutes is frozen so it uses no processor time, and wakes instantly without reloading. Playing, pinned and permitted tabs are never frozen.
- Memory saver suspends unused tabs, and a Task Manager (Shift+Esc) that also lists frames and background workers by name.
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
- Protection: downloaded files are marked "from the internet" so Windows SmartScreen checks them, and programs and archives are scanned by Microsoft Defender and deleted if a threat is found.
- A warning before downloading a program or archive over an unencrypted HTTP connection.
- A link that opens in a new tab and turns out to be a download closes its empty tab automatically, like Chrome.
- IDM integration: through its extension, or "IDM light mode".

## 🧩 Extensions
- Install Chrome extensions from the store, with a puzzle button, pinning extensions to the bar, and reordering by dragging.
- A compatibility layer that adds missing Chrome APIs (including side panel, tab groups, reading list, shortcuts and sign-in flows), with an error log for each extension.
- Every extension file is signature-checked (CRX3) and rejected if it doesn't match its ID.
- Daily update check for store extensions: Safar shows "update available" and installs nothing without your approval, and shows any new permissions first.

## ✍️ Writing
- A fully local spell checker: Arabic (handling "ال" and attached pronouns), plus English, French, Spanish, and German.

## 🎨 Interface and window
- Light and dark themes, and pop-up dialogs with a semi-transparent, blurred background.
- Settings in titled cards like Chrome, a dedicated Performance section, and search across all settings.
- A start page with a built-in "Moonlit night" background or your own picture (kept only on your device), adjustable dimming and optional blur, plus shortcuts, clock, weather and a counter of what Safar blocked.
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

## 🔄 Encrypted sync (off by default)
- Syncs bookmarks, the reading list, passwords and settings between your devices through your own Google Drive, in a hidden folder only Safar can see.
- Everything is encrypted on your device with a key made from a 12-word code that only you know: not Google, and not us.
- While sync is off, Safar never connects to Google. Turning it off revokes Safar's access, and can delete the synced data.

## ♿ Accessibility
- Every icon button has a name for screen readers (NVDA, Narrator), tabs and the address bar are announced properly, and arrow keys move between tabs and menu items.
- Clear focus ring, high-contrast mode support, and respect for the "reduce motion" setting.

## 💾 Data
- Manual local encrypted backup (AES-256) with a password you choose, available only after unlocking protection.

## Optional external services
Safar does not connect to any server of its own, and sends no statistics. Some features contact public services only when you use them:
- **GitHub:** app updates, the ad-block lists (daily) and the dangerous-site lists.
- **Chrome Web Store:** installing extensions, and a daily update check for the ones you installed.
- **Google Drive:** only if you turn on sync (everything is encrypted before it leaves your device).
- **Have I Been Pwned:** only when you run the password checkup, and only a partial fingerprint is sent.
- **Google Translate:** only when you ask for a page translation.
- **Open-Meteo:** only if you turn on weather on the start page (city name and coordinates only).
- **The DNS provider you choose,** if you enable secure DNS.
- **Google (Widevine component):** only after you agree.

## Installation
1. Download `Safar-Setup-x.y.z.exe` from the [releases page](https://github.com/bsalem3/Safar-Browser/releases/latest).
2. Run it and follow the steps.

**Requirements:** Windows 10 / 11 (64-bit)

> Windows SmartScreen may warn because the installer is not code-signed yet: click "More info" → "Run anyway".

## Support Safar
Safar is free. If you like it, you can support its development through [GitHub Sponsors](https://github.com/sponsors/bsalem3). The link is also in Settings → About.

## Feedback
Open an [issue](https://github.com/bsalem3/Safar-Browser/issues) with your Safar version (Settings → About).

## License
© 2026 BSalem. All rights reserved.
Free for personal use. The source code may not be copied, modified, or redistributed. See [LICENSE](LICENSE) for details.
