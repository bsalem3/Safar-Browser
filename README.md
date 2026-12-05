<div align="center">

# سفر · Safar

**A fast, lightweight, privacy-first browser for Windows — Arabic & English**

[العربية](README.ar.md)

[⬇️ Download latest](https://github.com/bsalem3/Safar-Browser/releases/latest) · [🌐 Website](https://safar-browser.bsalem.workers.dev/)

</div>

---

## Where is data stored?
The `%APPDATA%\Safar` folder on your device only:
settings.json (settings) · bookmarks.json (bookmarks) · history.json (history)
· passwords.bin (passwords — encrypted with your Windows account key via DPAPI).

## Privacy (all controllable from Settings)
- Ads and trackers blocked with a local list, with a counter per page
- Automatic upgrade to HTTPS, with an option to continue over HTTP when necessary
- Global Privacy Control and Do Not Track signals
- Third-party cookies blocked and Referer data reduced
- IP protection from WebRTC leaks
- Site permissions (location, camera, notifications…) off by default
- Address bar suggestions come from your local data only
- Private browsing windows (Ctrl+Shift+N): an in-memory session with no history and no files
- Tabs: reopen closed (Ctrl+Shift+T), pin a tab (saved with the session), audio icon on the tab with one-click mute, and a right-click menu (duplicate, close others/next…).
- Local files: opening Windows paths (C:\…) and file:// links, and a built-in PDF viewer. Local file pages are isolated as in Chrome (they cannot read other files).
- Drag tabs to reorder them, and a hover card on a tab showing memory usage.
- Protection from dangerous sites: phishing and malware lists (PhishTank, OpenPhish, and URLhaus via malware-filter) are downloaded and checked locally, with a warning page and an option to proceed.
- Memory saving: suspends unused tabs (15 minutes to 2 hours) while restoring navigation history and scroll position, and restored tabs load only when opened. Task Manager with Shift+Esc.
- Shield menu: the number of items blocked on the page, with a switch to turn off tracker blocking for a specific site.
- Site information from the lock icon: connection status, per-site permissions (location, camera, microphone, notifications, sound), cookie count, and clearing site data. When a permission is requested, an "Allow / Block" bar appears, and the default for each permission ("Ask" or "Always block") is set in the privacy settings.
- Reader mode (Alt+R): the article alone in the Cairo font, with font size, width, and background (light/sepia/dark), using the Readability library locally.
- Tab groups: name and color (9 colors), collapse and expand, move a tab by dragging or from the menu, drag an entire group, and they are saved with the session.
- Page translation via Google Translate on explicit request (an icon in the address bar or the right-click menu), with "Show original" and "Always translate this site", and translation of content that appears later.
- "History" in the main menu opens a side list of recently closed tabs and windows (saved across restarts) and restores the previous session; Ctrl+Shift+T reopens the last tab or window.
- Translation language from Settings (about 30 languages), and "from / to" in the translation window for each page.
- Import from Chrome, Edge, Brave, Vivaldi, and Opera (bookmarks, history, passwords), and import passwords from a CSV file.
- Automatic updates from GitHub Releases (bsalem3/Safar-Browser): a check after launch and every 6 hours, background download with SHA-256 verification, and silent install on exit or with the "Update" button. Every update uses the full installer. To publish: create a Release with a tag like v1.4.1 and upload `Safar-Setup-1.4.1.exe` to it with exactly that name (the repository the releases are published in must be public).
- Option to clear data on exit

## Startup speed
- The first launch after Windows boots is slower because the system reads the engine files (about 300 MB) from a cold disk and the antivirus scans them; later launches are faster because the files are now in system memory.
- **Faster startup** (Settings → General): Safar starts in the background with Windows so it opens instantly the first time. Closing the window with the X button quits Safar completely, and "Exit Safar" is in the ⋮ menu.
- **Graphics acceleration** (Settings → General): the graphics card draws pages and decodes video.
- On the application's side: the window appears first and extensions load in parallel in the background, and extension files are not re-prepared on every launch.
- Optional: excluding the Safar folder from Windows Defender scanning removes the scan delay. From PowerShell as administrator:
  `Add-MpPreference -ExclusionPath "C:\path\to\Safar"` (a security decision that is yours; only do it for a program you trust).

## Local backup (Settings → Backup)
- You choose what to back up: settings, bookmarks, passwords, history, extensions (with their files and blocking rules), and the downloads list.
- A `.safarbak` file is saved on your device only, encrypted with AES-256-GCM using a key derived (scrypt) from the "backup password" you choose. Nothing is uploaded anywhere.
- Protection requirement: a backup can only be created or restored after unlocking protection (Windows Hello or the master password), and verification is done in the main process.
- Restore: you choose the file and enter the password, its contents appear, and you pick what to restore, with a "replace current" option instead of merging. Password protection settings are not restored from backups.

## Bookmarks and menus
- Chrome-style bookmarks: nested folders, "Other bookmarks" at the end of the bar, the star dialog (name + folder + remove), and a manager in Settings with a folder tree and search.
- Drag an item and drop it on a folder (or on "Other bookmarks") to move it there.
- Import and export in Chrome format (HTML) or JSON, with folders.
- Drag any site in the bookmarks bar and drop it in its new place to change the order (saved automatically).
- Right-click on an image: copy the image (pastes directly into any program), open it in a new tab, save it, copy its address.
- Right-click on the address bar: "Paste and go to" the link in the clipboard, or "Paste and search for" the text.

## Protected content (Widevine) and screen sharing
- Netflix, Shahid, Spotify, and similar services need Widevine, which is **off by default**: when a site asks for it, a bar offers "Enable and restart", and enabling it downloads a component from Google and then restarts Safar. It can also be managed from Settings → Privacy.
- Screen sharing (Meet, Discord, Teams…): a picker inside Safar with thumbnails of screens and windows, with an option to share system audio.

## Window
- F11: full screen. Both bars hide and reappear when you move the mouse to the top edge (or Ctrl+L). Page videos in full screen also fill the whole window.
- The browser remembers the window size, position, maximized state, and full-screen state (F11) and opens with them. Coordinates outside the current screens are ignored.

## Extensions
- The puzzle button next to the menu button shows all extensions; the pin pins an extension to the bar or hides it. Badges, titles, and dynamic icons appear on the button.
- Reorder extensions by dragging in the bar and in the menu; dragging from the menu to the bar pins them.
- IDM: the IDM Integration Module extension works (install it from the store inside Safar), and the installer registers Safar in IDM's browser list. Or "IDM light mode" (Settings → Downloads) sends downloads to IDM through its API with cookies instead of the extension.
- A compatibility layer (`ext-polyfill.template.js`) is injected into every extension, adding Chrome APIs that the Electron engine lacks, and connecting to the browser
  through a local server on 127.0.0.1 protected by a secret that changes every launch and by verifying the extension ID and manifest permissions (`ext-compat.js`).
- Supported: tabs (with the real active tab and its events), windows, storage, alarms, contextMenus, action/browserAction (badge/title/icon/click),
  cookies, notifications, downloads, bookmarks, history, webNavigation, webRequest (observation), declarativeNetRequest (static, dynamic, and session),
  nativeMessaging (for hosts registered for Chrome on Windows, provided the host allows the extension).
- tabCapture is supported for capturing tab audio.
- Not supported: blocking requests via webRequestBlocking, sidePanel, and some specialized APIs. Each extension shows which of these it needs.
- Extensions are not updated automatically and do not run in private browsing windows.

## Passwords
- Protected by Windows Hello (fingerprint/face/PIN/account password) if set up, otherwise by a master password (scrypt) created on first open.
- Locks automatically after 1 to 30 minutes or when the settings tab is closed. An option to require verification before autofill.
- The gate is in the main process: viewing, copying, editing, and deleting are refused unless it is unlocked. The file itself is encrypted with your Windows account key.
- After a sign-in form is submitted, a bar asks: Save / Not now / Never save for this site.
- On a page with a password field where you have a saved account, a key button appears in the address bar to fill the fields only when you click it.


## Extension compatibility
- An error log for each extension: Settings → Extensions → the (i) button.
- runtime.onInstalled/onStartup are simulated, the offscreen document is supported, APIs are copied to `browser` as well as `chrome`, and bookmarks with a full tree (folders) are provided to extensions.


## Spell checker
- A red wavy underline under misspelled words in typing fields (textarea, input, and editable editors), suggestions on right-click, and "Add to dictionary".
- Languages: Arabic (Ayaspell dictionary, GPL license, handling the prefixes ال/و/ف/ب/ل and attached pronouns), and English, French, Spanish, and German (Hunspell via nspell).
- Fully local, and no text is sent to any server. Settings → General → Spell checker.

## Video and audio download

- A download button appears in the address bar when the page contains a video (a direct file, an HLS/DASH stream, or a page from a known platform), and in the right-click menu as "Download video or audio…".
- Major platforms (YouTube, Facebook, Instagram, TikTok, X, Vimeo…) use **yt-dlp**, and merging and conversion use **ffmpeg**; both tools run only during a download and in a separate process, so they have no effect on browsing or startup.
- The file is saved to the downloads folder. DRM-protected content is not downloaded.
- The tools are fetched into `bin/` via `npm run fetch-bin` (automatically as part of `npm run dist`) and copied to `resources/bin`. The "Update tool" button in Settings → Downloads fetches the latest yt-dlp on request.

## Downloads
- An indicator in the toolbar with a progress ring during download, and a quick list of recent downloads.
- Pause, resume, and cancel for regular and video downloads, and an interruption that can be resumed is resumed instead of failing.

## License

© 2026 BSalem. All rights reserved.
Copying, modifying, reusing, or distributing the code is not permitted without written permission. See the [LICENSE](LICENSE) file for details.
