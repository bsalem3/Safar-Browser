# Safar Browser

**A private, modern web browser built on Chromium (Electron), with a bilingual Arabic / English interface.**

[العربية](README.ar.md) · License: MIT

Safar has no accounts, no usage analytics, and never contacts any server owned by the browser itself.
All data stays on your machine.

## Features

### Privacy (all configurable in Settings)
- Local ad and tracker blocking with a per-page counter
- Automatic HTTPS upgrade, with an option to continue over HTTP when necessary
- Global Privacy Control and Do Not Track signals
- Third-party cookie blocking and reduced `Referer` data
- WebRTC IP leak protection
- Site permissions (location, camera, notifications, ...) denied by default
- Address-bar suggestions from local data only
- Private windows (`Ctrl+Shift+N`): in-memory session, no history, no files on disk
- Option to clear browsing data on exit

### Browsing
- Tabs: reopen closed tab, pin tabs (saved with the session), audio indicator with one-click mute, context menu
- Chrome-style bookmarks: nested folders, bookmarks bar, drag and drop, import/export (HTML or JSON)
- Built-in PDF viewer and support for local files (`file://` and Windows paths)
- Full-screen mode (`F11`) and remembered window size, position and state
- Downloads with pause, resume, cancel and resumable interrupted transfers

### Video and audio downloads
- A download button appears when a page contains video (direct file, HLS/DASH stream, or a supported site)
- Major platforms are handled by [yt-dlp](https://github.com/yt-dlp/yt-dlp), merging and conversion by [ffmpeg](https://ffmpeg.org/); both run only during a download in a separate process
- DRM-protected content is not supported

### Extensions
- Loads Chrome extensions with a compatibility layer that adds the Chrome APIs Electron lacks
  (`tabs`, `windows`, `storage`, `alarms`, `contextMenus`, `action`, `cookies`, `notifications`, `downloads`,
  `bookmarks`, `history`, `webNavigation`, `webRequest` (observe), `declarativeNetRequest`, `nativeMessaging`, `tabCapture`, ...)
- The layer talks to the browser through a local server on `127.0.0.1`, protected by a per-launch secret, extension ID checks and manifest permissions
- Not supported: blocking `webRequest`, `sidePanel`, and some specialised APIs
- Extensions are not auto-updated and do not run in private windows

### Passwords and backup
- Passwords are encrypted with your Windows account key (DPAPI) and gated by Windows Hello or a master password (scrypt)
- Auto-lock after 1 to 30 minutes
- Local encrypted backups (`.safarbak`, AES-256-GCM, key derived with scrypt): choose what to include and restore selectively

### Spell checking
- Fully local; Arabic, English, French, Spanish and German
- Red underline, suggestions in the context menu, add to dictionary

## Getting started

Requirements: [Node.js](https://nodejs.org) (LTS).

```bash
git clone https://github.com/bsalem3/Safar-Browser.git
cd Safar-Browser
npm install
npm start
```

## Building the Windows installer

On Windows, double-click `build.bat`, or run:

```bash
npm install
npm run dist            # NSIS installer
npm run dist:portable   # portable build
```

Output goes to `dist/`. `npm run dist` also runs `node scripts/fetch-bin.js`, which downloads `yt-dlp.exe` and `ffmpeg.exe` into `bin/`.

### Building with GitHub Actions
The workflow in `.github/workflows/build.yml` builds the installer on `windows-latest`.
Run it from the **Actions** tab, or push a version tag to publish the installer to Releases:

```bash
git tag v1.0.0
git push origin v1.0.0
```

### Custom installer
The `inst/` folder contains the NSIS scripts for a custom installer. They contain absolute paths from the original build machine; edit them before building. See [`inst/README.md`](inst/README.md).

## Where is my data stored?

In `%APPDATA%\Safar` on your machine only: `settings.json`, `bookmarks.json`, `history.json` and `passwords.bin` (encrypted).

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+T` / `Ctrl+W` | New / close tab |
| `Ctrl+Shift+T` | Reopen closed tab |
| `Ctrl+L` | Focus address bar |
| `Ctrl+R` / `F5` | Reload |
| `Ctrl+D` | Bookmark page |
| `Ctrl+F` | Find in page |
| `Ctrl+Shift+B` | Toggle bookmarks bar |
| `Ctrl+Shift+N` | Private window |
| `Alt+←` / `Alt+→` | Back / forward |
| `Ctrl+H` | History |
| `Ctrl+,` | Settings |
| `Ctrl +` / `Ctrl -` / `Ctrl 0` | Zoom |
| `F11` | Full screen |
| `F12` | Developer tools |

## Project structure

```
main.js              Main process (privacy, storage, encryption)
preload.js           Restricted bridge between the UI and the system
webview-preload.js   Preload for web content
ext.js, ext-compat.js, ext-polyfill.template.js   Extension support
media.js             Video/audio downloads
backup.js, pwlock.js, hello.js                    Backup, password lock, Windows Hello
spell.js, dict/      Spell checker and dictionaries
src/                 UI (index.html, styles.css, app.js, i18n.js, fonts/)
scripts/             Build helpers
inst/                Custom NSIS installer scripts
```

## Third-party components

- [Electron](https://www.electronjs.org/), [nspell](https://github.com/wooorm/nspell), [adm-zip](https://github.com/cthackers/adm-zip)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org/) (downloaded at build time)
- [Cairo](https://fonts.google.com/specimen/Cairo) font (SIL OFL, see `src/fonts/LICENSE-Cairo-OFL.txt`)
- Arabic dictionary based on Ayaspell (GPL); other languages via Hunspell dictionaries

## License

[MIT](LICENSE) for Safar's own code. Third-party components keep their own licenses.
