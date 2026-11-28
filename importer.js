'use strict';
/* الاستيراد من Chrome / Edge / Brave / Vivaldi / Opera (المفضلة والسجل وكلمات السر)
   - تُقرأ ملفات المتصفح محليًا فقط (نسخة مؤقتة، فلا يلزم إغلاقه)
   - كلمات السر: مفتاح Chrome محمي بـ DPAPI لحساب ويندوز نفسه، فيُفك على جهاز المستخدم فقط.
     الإصدارات الأحدث تحميها بتشفير مرتبط بالتطبيق (v20) لا يمكن لبرنامج آخر فكّه: نقترح حينها ملف CSV المصدَّر من المتصفح */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

function browsers() {
  const root = process.env.SAFAR_IMPORT_ROOT;
  if (root) return [{ id: 'chrome', name: 'Google Chrome', dir: path.join(root, 'chrome') }, { id: 'edge', name: 'Microsoft Edge', dir: path.join(root, 'edge') }];
  if (process.platform === 'win32') {
    const L = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const R = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return [
      { id: 'chrome', name: 'Google Chrome', dir: path.join(L, 'Google', 'Chrome', 'User Data') },
      { id: 'edge', name: 'Microsoft Edge', dir: path.join(L, 'Microsoft', 'Edge', 'User Data') },
      { id: 'brave', name: 'Brave', dir: path.join(L, 'BraveSoftware', 'Brave-Browser', 'User Data') },
      { id: 'vivaldi', name: 'Vivaldi', dir: path.join(L, 'Vivaldi', 'User Data') },
      { id: 'opera', name: 'Opera', dir: path.join(R, 'Opera Software', 'Opera Stable'), single: true }
    ];
  }
  const C = path.join(os.homedir(), '.config');
  return [
    { id: 'chrome', name: 'Google Chrome', dir: path.join(C, 'google-chrome') },
    { id: 'edge', name: 'Microsoft Edge', dir: path.join(C, 'microsoft-edge') },
    { id: 'brave', name: 'Brave', dir: path.join(C, 'BraveSoftware', 'Brave-Browser') }
  ];
}

const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const exists = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

function profilesOf(b) {
  if (b.single) return exists(path.join(b.dir, 'Bookmarks')) || exists(path.join(b.dir, 'History')) ? [{ dir: '', name: b.name }] : [];
  const ls = readJSON(path.join(b.dir, 'Local State'));
  const info = (ls && ls.profile && ls.profile.info_cache) || {};
  let dirs = Object.keys(info);
  if (!dirs.length) { try { dirs = fs.readdirSync(b.dir).filter((d) => d === 'Default' || /^Profile \d+$/.test(d)); } catch { dirs = []; } }
  return dirs.filter((d) => exists(path.join(b.dir, d, 'Bookmarks')) || exists(path.join(b.dir, d, 'History')))
    .map((d) => ({ dir: d, name: (info[d] && (info[d].name || info[d].gaia_name)) || d }));
}

function detect() {
  const out = [];
  for (const b of browsers()) {
    const profiles = profilesOf(b).map((p) => {
      const pd = path.join(b.dir, p.dir);
      return { ...p, bm: exists(path.join(pd, 'Bookmarks')), hist: exists(path.join(pd, 'History')), pw: exists(path.join(pd, 'Login Data')) };
    });
    if (profiles.length) out.push({ id: b.id, name: b.name, profiles });
  }
  return out;
}

function profDir(bid, pdir) {
  const b = browsers().find((x) => x.id === bid);
  if (!b) throw new Error('nobrowser');
  if (pdir && !(pdir === 'Default' || /^Profile \d+$/.test(pdir) || profilesOf(b).some((p) => p.dir === pdir))) throw new Error('noprofile');
  return { b, dir: path.join(b.dir, pdir || '') };
}

// المفضلة: شريط المفضلة → شريط سفر (أو مجلد باسم المتصفح إن كان شريطك ممتلئًا)، والمفضلة الأخرى → «مفضلة أخرى»
function bookmarks(bid, pdir, { barHasItems }) {
  const { b, dir } = profDir(bid, pdir);
  const j = readJSON(path.join(dir, 'Bookmarks'));
  if (!j || !j.roots) return [];
  const out = [];
  const walk = (node, parent) => {
    for (const c of node.children || []) {
      if (c.type === 'folder') {
        const id = crypto.randomUUID();
        out.push({ id, title: String(c.name || '').slice(0, 300) || '…', type: 'folder', parent });
        walk(c, id);
      } else if (c.type === 'url' && /^https?:\/\//i.test(c.url || '')) {
        out.push({ id: crypto.randomUUID(), title: String(c.name || '').slice(0, 300), url: String(c.url).slice(0, 4096), parent });
      }
    }
  };
  let barParent = 'bar';
  if (barHasItems && j.roots.bookmark_bar && (j.roots.bookmark_bar.children || []).length) {
    barParent = crypto.randomUUID();
    out.push({ id: barParent, title: b.name, type: 'folder', parent: 'bar' });
  }
  if (j.roots.bookmark_bar) walk(j.roots.bookmark_bar, barParent);
  if (j.roots.other) walk(j.roots.other, 'other');
  if (j.roots.synced) walk(j.roots.synced, 'other');
  return out;
}

function withCopy(file, fn) {
  const tmp = path.join(os.tmpdir(), 'safar-imp-' + crypto.randomBytes(6).toString('hex'));
  fs.copyFileSync(file, tmp);
  try { return fn(tmp); } finally { try { fs.rmSync(tmp, { force: true }); } catch { /* تجاهل */ } }
}
function sqlite() { return require('node:sqlite').DatabaseSync; }

// السجل: الوقت في Chrome بالميكروثانية منذ 1601
function history(bid, pdir, limit = 3000) {
  const { dir } = profDir(bid, pdir);
  const f = path.join(dir, 'History'); if (!exists(f)) return [];
  return withCopy(f, (tmp) => {
    const DB = sqlite(); const db = new DB(tmp, { readOnly: true });
    try {
      const rows = db.prepare('SELECT url, title, last_visit_time / 1000 AS t FROM urls WHERE hidden = 0 ORDER BY last_visit_time DESC LIMIT ?').all(limit);
      return rows.filter((r) => /^https?:\/\//i.test(r.url || '')).map((r) => ({ url: String(r.url).slice(0, 4096), title: String(r.title || '').slice(0, 300), t: Math.round(Number(r.t) - 11644473600000) || Date.now() }));
    } finally { db.close(); }
  });
}

function dpapiUnprotect(buf) {
  return new Promise((res) => {
    if (process.platform !== 'win32') return res(null);
    const ps = `Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String('${buf.toString('base64')}'); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect($b,$null,'CurrentUser'))`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { windowsHide: true, timeout: 20000 }, (err, out) => {
      if (err) return res(null);
      try { const k = Buffer.from(String(out).trim(), 'base64'); res(k.length === 32 ? k : null); } catch { res(null); }
    });
  });
}

// v10: المقدمة (3 بايت) + nonce (12) + النص المشفّر + وسم GCM (16)
function decryptV10(p, key) {
  try {
    const iv = p.slice(3, 15); const tag = p.slice(p.length - 16); const data = p.slice(15, p.length - 16);
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString('utf8');
  } catch { return null; }
}

async function passwords(bid, pdir) {
  const { b, dir } = profDir(bid, pdir);
  const f = path.join(dir, 'Login Data'); if (!exists(f)) return { list: [], locked: 0 };
  const ls = readJSON(path.join(b.dir, 'Local State'));
  let key = null;
  const ek = ls && ls.os_crypt && ls.os_crypt.encrypted_key;
  if (ek) { const raw = Buffer.from(ek, 'base64'); if (raw.slice(0, 5).toString() === 'DPAPI') key = await dpapiUnprotect(raw.slice(5)); }
  const rows = withCopy(f, (tmp) => {
    const DB = sqlite(); const db = new DB(tmp, { readOnly: true });
    try { return db.prepare('SELECT origin_url AS u, username_value AS n, password_value AS p FROM logins WHERE blacklisted_by_user = 0').all(); } finally { db.close(); }
  });
  const list = []; let locked = 0;
  for (const r of rows) {
    if (!/^https?:\/\//i.test(r.u || '')) continue;
    const p = Buffer.from(r.p || []);
    const pre = p.slice(0, 3).toString();
    let pass = null;
    if ((pre === 'v10' || pre === 'v11') && key) pass = decryptV10(p, key);
    if (pass === null) { if (p.length) locked++; continue; }
    list.push({ site: r.u, user: String(r.n || ''), password: pass });
  }
  return { list, locked };
}

// CSV كلمات السر (Chrome/Edge/Brave: name,url,username,password,note — Firefox: url,username,password,…)
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
  if (!rows.length) return [];
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const iu = h.findIndex((x) => x === 'url' || x === 'origin' || x === 'website' || x === 'login_uri');
  const in_ = h.findIndex((x) => x === 'username' || x === 'login' || x === 'user' || x === 'login_username');
  const ip = h.findIndex((x) => x === 'password' || x === 'login_password');
  if (iu < 0 || ip < 0) return [];
  return rows.slice(1).map((r) => ({ site: (r[iu] || '').trim(), user: in_ >= 0 ? (r[in_] || '') : '', password: r[ip] || '' }))
    .filter((x) => x.site && x.password && /^(https?:\/\/)?[^\s/]+\.[^\s]+/i.test(x.site));
}

module.exports = { detect, bookmarks, history, passwords, parseCsv, decryptV10 };
