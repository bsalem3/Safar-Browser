'use strict';
/* التحديث التلقائي لسفر من GitHub Releases
   - يقرأ آخر إصدار منشور (لا المسودات ولا التجريبية) من واجهة GitHub العامة
   - ينزّل مثبّت سفر في الخلفية ويتحقق من بصمة SHA-256 التي يحسبها GitHub للملف
   - يُطبَّق التحديث عند إعادة التشغيل أو عند إغلاق المتصفح (كما في Chrome)، بتشغيل المثبّت بصمت */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ASSET_RE = /^Safar[-. ]Setup[-. ]v?(\d+(?:\.\d+){1,3})\.exe$/i;

function cmpVer(a, b) {
  const pa = String(a).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function create({ net, app, repo, apiBase, onState }) {
  const api = (apiBase || 'https://api.github.com').replace(/\/$/, '');
  const dir = path.join(app.getPath('temp'), 'safar-update');
  let st = { state: 'idle', version: '', notes: '', size: 0, got: 0, error: '', checked: 0, file: '' };
  let busy = null;
  const set = (p) => { st = { ...st, ...p }; try { onState && onState(st); } catch { /* تجاهل */ } };

  async function getJSON(url) {
    const r = await net.fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Safar-Updater' }, cache: 'no-store' });
    if (r.status === 404) throw new Error('norelease');
    if (!r.ok) throw new Error('http' + r.status);
    return r.json();
  }

  async function latest() {
    const rel = await getJSON(`${api}/repos/${repo}/releases/latest`);
    const version = String(rel.tag_name || rel.name || '').replace(/^v/i, '');
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const exe = assets.find((a) => ASSET_RE.test(a.name || ''));
    if (!version || !exe) throw new Error('noasset');
    let sha = /^sha256:([0-9a-f]{64})$/i.exec(exe.digest || '');
    sha = sha ? sha[1].toLowerCase() : '';
    if (!sha) {   // إصدارات قديمة بلا بصمة من GitHub: ملف .sha256 مرفق بجانب المثبّت
      const side = assets.find((a) => (a.name || '').toLowerCase() === (exe.name + '.sha256').toLowerCase());
      if (side) {
        const r = await net.fetch(side.browser_download_url, { headers: { 'User-Agent': 'Safar-Updater' } });
        const m = r.ok && /\b([0-9a-f]{64})\b/i.exec(await r.text());
        if (m) sha = m[1].toLowerCase();
      }
    }
    if (!sha) throw new Error('nohash');   // لا نثبّت ملفًا لا نستطيع التحقق منه
    return { version, notes: String(rel.body || '').slice(0, 4000), url: exe.browser_download_url, name: exe.name, size: exe.size || 0, sha };
  }

  async function download(info) {
    fs.mkdirSync(dir, { recursive: true });
    const final = path.join(dir, `Safar-Setup-${info.version}.exe`);
    // موجود من قبل وسليم؟
    if (fs.existsSync(final) && await fileSha(final) === info.sha) return final;
    for (const f of fs.readdirSync(dir)) { try { fs.rmSync(path.join(dir, f), { force: true }); } catch { /* تجاهل */ } }
    const part = final + '.part';
    const r = await net.fetch(info.url, { headers: { 'User-Agent': 'Safar-Updater' } });
    if (!r.ok || !r.body) throw new Error('http' + r.status);
    const total = Number(r.headers.get('content-length')) || info.size || 0;
    const h = crypto.createHash('sha256');
    const out = fs.createWriteStream(part);
    let got = 0; let last = 0;
    const reader = r.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        h.update(buf); got += buf.length;
        if (!out.write(buf)) await new Promise((res) => out.once('drain', res));
        const now = Date.now();
        if (now - last > 400) { last = now; set({ got, size: total }); }
      }
    } finally { await new Promise((res) => out.end(res)); }
    if (h.digest('hex') !== info.sha) { fs.rmSync(part, { force: true }); throw new Error('badhash'); }
    fs.renameSync(part, final);
    return final;
  }

  function fileSha(f) {
    return new Promise((res) => {
      const h = crypto.createHash('sha256');
      fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', () => res(''));
    });
  }

  // check(download): يتحقق، ثم ينزّل إن طُلب. لا يُشغَّل أكثر من فحص في وقت واحد
  function check(withDownload = true) {
    if (busy) return busy;
    busy = (async () => {
      if (st.state === 'ready' && fs.existsSync(st.file)) return st;
      set({ state: 'checking', error: '' });
      try {
        const info = await latest();
        if (cmpVer(info.version, app.getVersion()) <= 0) { set({ state: 'latest', version: info.version, checked: Date.now() }); return st; }
        set({ state: withDownload ? 'downloading' : 'available', version: info.version, notes: info.notes, size: info.size, got: 0, checked: Date.now() });
        if (!withDownload) return st;
        const file = await download(info);
        set({ state: 'ready', file, got: info.size });
      } catch (e) {
        set({ state: 'error', error: String((e && e.message) || e).slice(0, 80), checked: Date.now() });
      }
      return st;
    })().finally(() => { busy = null; });
    return busy;
  }

  /* تشغيل المثبّت بصمت. /UPDATE: ينتظر خروج سفر قبل نسخ الملفات. /RELAUNCH: يفتح سفر بعد الانتهاء */
  function launchInstaller(relaunch) {
    if (st.state !== 'ready' || !st.file || !fs.existsSync(st.file)) return false;
    const args = ['/S', '/UPDATE'];
    if (relaunch) args.push('/RELAUNCH');
    try {
      const p = spawn(st.file, args, { detached: true, stdio: 'ignore', windowsHide: false });
      p.unref();
      set({ state: 'installing' });
      return true;
    } catch { return false; }
  }

  return { check, launchInstaller, get state() { return st; } };
}

module.exports = { create, cmpVer, ASSET_RE };
