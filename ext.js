'use strict';
/* أدوات الإضافات: استخراج معرّف المتجر، فكّ ملفات CRX، واستخراج آمن للأرشيف */
const fs = require('fs');
const path = require('path');

const MAX_UNPACKED = 300 * 1024 * 1024;

function parseStoreId(input) {
  const m = String(input || '').toLowerCase().match(/[a-p]{32}/);
  return m ? m[0] : '';
}

function crxToZip(buf) {
  if (buf.length < 16 || buf.toString('latin1', 0, 4) !== 'Cr24') throw new Error('crx');
  const v = buf.readUInt32LE(4);
  if (v === 3) return buf.subarray(12 + buf.readUInt32LE(8));
  if (v === 2) return buf.subarray(16 + buf.readUInt32LE(8) + buf.readUInt32LE(12));
  throw new Error('crx');
}

function extractZip(zipBuf, dest) {
  const AdmZip = require('adm-zip');   // يُحمَّل عند الحاجة فقط (لا يُقرأ عند الإقلاع)
  const zip = new AdmZip(zipBuf);
  const root = path.resolve(dest);
  const entries = zip.getEntries();
  let total = 0;
  for (const e of entries) total += e.header.size;
  if (total > MAX_UNPACKED) throw new Error('crx');
  fs.mkdirSync(root, { recursive: true });
  for (const e of entries) {
    const target = path.resolve(root, e.entryName);
    if (target !== root && !target.startsWith(root + path.sep)) throw new Error('crx');   // حماية من zip-slip
    if (e.isDirectory) fs.mkdirSync(target, { recursive: true });
    else { fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, e.getData()); }
  }
}

function readManifest(dir) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
    return m && m.manifest_version ? m : null;
  } catch { return null; }
}

// يحوّل «__MSG_name__» إلى النص الحقيقي من ملفات اللغات
function displayName(dir, manifest) {
  const raw = String(manifest.name || '');
  const m = raw.match(/^__MSG_(.+)__$/);
  if (!m) return raw;
  for (const loc of [manifest.default_locale, 'en', 'en_US', 'ar']) {
    if (!loc) continue;
    try {
      const msgs = JSON.parse(fs.readFileSync(path.join(dir, '_locales', loc, 'messages.json'), 'utf8').replace(/^\uFEFF/, ''));
      const hit = Object.entries(msgs).find(([k]) => k.toLowerCase() === m[1].toLowerCase());
      if (hit && hit[1].message) return hit[1].message;
    } catch { /* جرّب لغة أخرى */ }
  }
  return raw;
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

// أيقونة الإضافة كـ data URL (الأقرب إلى 32px)
function pickIcon(dir, m) {
  const act = m.action || m.browser_action || {};
  const root = path.resolve(dir);
  for (const c of [act.default_icon, m.icons]) {
    if (!c) continue;
    let file = '';
    if (typeof c === 'string') file = c;
    else {
      const sizes = Object.keys(c).map(Number).filter(Boolean).sort((a, b) => a - b);
      file = c[sizes.find((x) => x >= 32) || sizes[sizes.length - 1]] || '';
    }
    if (!file) continue;
    const p = path.resolve(root, String(file).replace(/^\/+/, ''));
    if (!p.startsWith(root + path.sep)) continue;
    try {
      const mime = MIME[path.extname(p).toLowerCase().slice(1)];
      if (!mime || fs.statSync(p).size > 400 * 1024) continue;
      return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
    } catch { /* جرّب التالي */ }
  }
  return '';
}

// أذونات لا يدعمها محرك Electron: الإضافة قد لا تعمل بالكامل بسببها
const UNSUPPORTED = ['webRequestBlocking', 'privacy', 'identity', 'sidePanel', 'debugger', 'desktopCapture',
  'pageCapture', 'browsingData', 'contentSettings', 'tts', 'ttsEngine', 'fontSettings', 'system.cpu',
  'system.memory', 'system.storage', 'gcm', 'processes', 'vpnProvider', 'webAuthenticationProxy'];
function unsupportedPerms(m) {
  const all = [].concat(m.permissions || [], m.optional_permissions || []);
  return [...new Set(all.filter((p) => UNSUPPORTED.includes(p)))];
}

module.exports = { pickIcon, unsupportedPerms, parseStoreId, crxToZip, extractZip, readManifest, displayName };
