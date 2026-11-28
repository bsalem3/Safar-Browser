// يجلب أدوات تنزيل الفيديو لويندوز إلى مجلد bin/ (تُنسخ مع المثبّت عبر extraResources)
// الاستعمال: node scripts/fetch-bin.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');

const OUT = path.join(__dirname, '..', 'bin');
const FILES = [
  { name: 'yt-dlp.exe', url: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' },
  { name: 'ffmpeg.exe', url: 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-win32-x64.gz', gz: true }
];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of FILES) {
    const dest = path.join(OUT, f.name);
    if (fs.existsSync(dest)) { console.log('موجود:', f.name); continue; }
    console.log('تنزيل', f.name, '…');
    const r = await fetch(f.url);
    if (!r.ok) throw new Error(f.url + ' → ' + r.status);
    const src = Readable.fromWeb(r.body);
    await pipeline(f.gz ? src.pipe(zlib.createGunzip()) : src, fs.createWriteStream(dest));
  }
  console.log('تم.');
})().catch((e) => { console.error(e); process.exit(1); });
