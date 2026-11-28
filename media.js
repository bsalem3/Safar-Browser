'use strict';
/* تنزيل الفيديو والصوت من المواقع: كشف الوسائط في الصفحة + yt-dlp وffmpeg (يعملان عند الطلب فقط في عملية منفصلة) */
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const EXE = process.platform === 'win32' ? '.exe' : '';
const MAX_ITEMS = 8;
const MIN_SIZE = 200 * 1024;

/* ───────────── مواقع معروفة: صفحة الفيديو نفسها تُنزَّل عبر yt-dlp ───────────── */
const KNOWN = [
  [/(^|\.)youtube\.com$/, /^\/(watch|shorts\/|live\/|embed\/|clip\/)/],
  [/^youtu\.be$/, /^\/[\w-]{6,}/],
  [/(^|\.)facebook\.com$/, /(\/watch|\/reel\/|\/videos\/|\/share\/[vr]\/|\/story\.php)/],
  [/^fb\.watch$/, /./],
  [/(^|\.)instagram\.com$/, /^\/(reels?|p|tv)\//],
  [/(^|\.)tiktok\.com$/, /(\/video\/|^\/t\/)/],
  [/^(vm|vt)\.tiktok\.com$/, /./],
  [/^(www\.|mobile\.)?(twitter|x)\.com$/, /\/status\/\d+/],
  [/(^|\.)vimeo\.com$/, /^\/(\w+\/)?\d{5,}/],
  [/(^|\.)dailymotion\.com$/, /^\/video\//],
  [/^dai\.ly$/, /./],
  [/(^|\.)twitch\.tv$/, /(\/videos\/|\/clip\/)/],
  [/^clips\.twitch\.tv$/, /./],
  [/(^|\.)reddit\.com$/, /\/comments\//],
  [/(^|\.)soundcloud\.com$/, /^\/[^/]+\/[^/]+/],
  [/(^|\.)bilibili\.com$/, /^\/(video|bangumi)\//],
  [/(^|\.)ok\.ru$/, /^\/video/],
  [/(^|\.)rumble\.com$/, /^\/v[\w-]+/],
  [/(^|\.)streamable\.com$/, /^\/\w+/],
  [/(^|\.)pinterest\.[a-z.]+$/, /^\/pin\//],
  [/(^|\.)vk\.com$/, /(video-?\d+_\d+|\/clip-?\d+)/],
  [/(^|\.)kick\.com$/, /\/(videos|clips)\//],
  [/(^|\.)snapchat\.com$/, /\/(spotlight|t)\//]
];
function knownPage(u) {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return false;
    const h = x.hostname.toLowerCase(); const p = x.pathname + x.search;
    return KNOWN.some(([hr, pr]) => hr.test(h) && pr.test(p));
  } catch { return false; }
}

/* ───────────── كشف الوسائط من ترويسات الاستجابة ───────────── */
const sniffed = new Map();   // معرّف المحتوى -> Map(مفتاح -> عنصر)
const hdr = (h, n) => { if (!h) return ''; const k = Object.keys(h).find((x) => x.toLowerCase() === n); const v = k ? h[k] : ''; return String(Array.isArray(v) ? v[0] : v || ''); };

function onHeaders(d) {
  if (!d || !d.webContentsId || d.resourceType === 'mainFrame') return false;
  if (d.statusCode && (d.statusCode < 200 || d.statusCode >= 300)) return false;
  let u; try { u = new URL(d.url); } catch { return false; }
  if (!/^https?:$/.test(u.protocol)) return false;
  const h = d.responseHeaders; const ct = hdr(h, 'content-type').toLowerCase().split(';')[0].trim();
  const ext = (u.pathname.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || ''; const e = ext.toLowerCase();
  if (/googlevideo\.com$/.test(u.hostname)) return false;                      // يوتيوب: تُعالَج الصفحة نفسها
  if (e === 'ts' || e === 'm4s' || e === 'aac' || e === 'vtt' || e === 'srt' || ct === 'video/mp2t') return false;   // مقاطع بث
  let kind = '';
  if (/mpegurl/.test(ct) || e === 'm3u8') kind = 'hls';
  else if (/dash\+xml/.test(ct) || e === 'mpd') kind = 'dash';
  else if (/^(video|audio)\//.test(ct) || (['mp4', 'webm', 'mkv', 'mov', 'flv', 'm4v', 'mp3', 'm4a', 'ogg', 'opus', 'wav'].includes(e) && /octet-stream|^$/.test(ct))) kind = 'file';
  if (!kind) return false;
  let size = Number(hdr(h, 'content-length')) || 0;
  const cr = hdr(h, 'content-range').match(/\/(\d+)$/); if (cr) size = Number(cr[1]);
  if (kind === 'file' && size && size < MIN_SIZE) return false;
  const key = u.origin + u.pathname;
  let m = sniffed.get(d.webContentsId); if (!m) { m = new Map(); sniffed.set(d.webContentsId, m); }
  const old = m.get(key);
  if (old) { if (size > old.size) old.size = size; return false; }
  // مقاطع DASH منفصلة (صورة بلا صوت أو العكس) كما في إنستغرام وفيسبوك: تُظهر الزر لكن لا تُعرض كملفات
  const frag = /(^|\.)(fbcdn\.net|cdninstagram\.com)$/.test(u.hostname) || u.searchParams.has('bytestart') || u.searchParams.has('byteend');
  m.set(key, { url: d.url, kind, type: ct, size, host: u.hostname, t: Date.now(), frag, audio: /^audio\//.test(ct) || ['mp3', 'm4a', 'ogg', 'opus', 'wav'].includes(e) });
  if (m.size > MAX_ITEMS * 3) m.delete(m.keys().next().value);
  return true;
}
const reset = (id) => { const had = sniffed.has(id) && sniffed.get(id).size > 0; sniffed.delete(id); return had; };
function list(id, pageUrl) {
  const items = [...(sniffed.get(id) || new Map()).values()].filter((x) => !x.frag).sort((a, b) => (b.kind === 'file' ? b.size : 1e12) - (a.kind === 'file' ? a.size : 1e12)).slice(0, MAX_ITEMS);
  return { page: knownPage(pageUrl) ? pageUrl : '', items };
}
const count = (id, pageUrl) => (sniffed.get(id) ? sniffed.get(id).size : 0) + (knownPage(pageUrl) ? 1 : 0);

/* ───────────── مسارات الأدوات ───────────── */
function create({ app, userBin, cookiesFor, downloadsDir, userAgent, onUpdate }) {
  const jobs = new Map();
  const dirs = () => [process.env.SAFAR_BIN_DIR, userBin(), app.isPackaged ? path.join(process.resourcesPath, 'bin') : path.join(__dirname, 'bin'), path.join(process.resourcesPath || '', 'bin')].filter(Boolean);
  const find = (name) => {
    // نسخة محدَّثة يدويًا ونسخة مرفقة مع البرنامج: نختار الأحدث (بعد تحديث البرنامج قد تكون المرفقة أحدث)
    let best = ''; let bt = -1;
    for (const d of dirs()) { const p = path.join(d, name + EXE); try { const t = fs.statSync(p).mtimeMs; if (process.env.SAFAR_BIN_DIR && d === process.env.SAFAR_BIN_DIR) return p; if (t > bt) { best = p; bt = t; } } catch { /* غير موجود */ } }
    return best;
  };
  const ytdlp = () => find('yt-dlp');
  const ffdir = () => { for (const d of dirs()) if (fs.existsSync(path.join(d, 'ffmpeg' + EXE))) return d; return ''; };
  const available = () => ({ ytdlp: !!ytdlp(), ffmpeg: !!ffdir() });

  const baseArgs = (url, ctx, ck) => {
    const a = ['--ignore-config', '--no-warnings', '--no-playlist', '--playlist-items', '1', '--no-cache-dir', '--no-mtime', '--socket-timeout', '30', '--retries', '5', '--fragment-retries', '10'];
    if (userAgent) a.push('--user-agent', userAgent);
    if (ctx && ctx.pageUrl && /^https?:/i.test(ctx.pageUrl)) a.push('--referer', ctx.pageUrl);
    if (ck) a.push('--cookies', ck);
    const ff = ffdir(); if (ff) a.push('--ffmpeg-location', ff);
    a.push('--js-runtimes', 'node:' + process.execPath);
    return a;
  };
  const env = () => ({ ...process.env, ELECTRON_RUN_AS_NODE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', PYTHONUNBUFFERED: '1' });

  const nsLine = (c) => [c.httpOnly ? '#HttpOnly_' + c.domain : c.domain, c.domain.startsWith('.') ? 'TRUE' : 'FALSE', c.path || '/', c.secure ? 'TRUE' : 'FALSE', Math.floor(c.expirationDate || 0), c.name, c.value].join('\t');
  async function cookieFile(urls, fn) {
    try {
      const seen = new Set(); const lines = ['# Netscape HTTP Cookie File'];
      for (const u of urls) { if (!/^https?:/i.test(u || '')) continue; for (const c of await (fn || cookiesFor)(u)) { const k = c.domain + '|' + c.path + '|' + c.name; if (!seen.has(k) && c.domain) { seen.add(k); lines.push(nsLine(c)); } } }
      if (lines.length < 2) return '';
      const f = path.join(os.tmpdir(), 'safar-ck-' + crypto.randomBytes(6).toString('hex') + '.txt');
      fs.writeFileSync(f, lines.join('\n') + '\n', { mode: 0o600 }); return f;
    } catch { return ''; }
  }
  const rmf = (f) => { if (f) try { fs.rmSync(f, { force: true }); } catch { /* تجاهل */ } };
  const killTree = (child) => {
    try {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      else child.kill('SIGKILL');
    } catch { /* تجاهل */ }
  };
  const okUrl = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };

  /* ───────────── فحص الجودات المتاحة ───────────── */
  async function probe(url, ctx) {
    const bin = ytdlp(); if (!bin) return { ok: false, error: 'nobin' };
    if (!okUrl(url)) return { ok: false, error: 'badurl' };
    const ck = await cookieFile([url, ctx && ctx.pageUrl], ctx && ctx.cookiesFor);
    return new Promise((resolve) => {
      const args = [...baseArgs(url, ctx, ck), '--skip-download', '-J', '--', url];
      let out = ''; let err = '';
      const ch = spawn(bin, args, { windowsHide: true, env: env() });
      ch.stdout.setEncoding('utf8'); ch.stderr.setEncoding('utf8');
      const timer = setTimeout(() => { killTree(ch); }, 90000);
      ch.stdout.on('data', (d) => { out += d; if (out.length > 60e6) killTree(ch); });
      ch.stderr.on('data', (d) => { err += d; if (err.length > 20000) err = err.slice(-20000); });
      ch.on('error', () => { clearTimeout(timer); rmf(ck); resolve({ ok: false, error: 'spawn' }); });
      ch.on('close', () => {
        clearTimeout(timer); rmf(ck);
        let info; try { info = JSON.parse(out); } catch { return resolve({ ok: false, error: 'extract', detail: lastError(err) }); }
        if (info && info._type === 'playlist') info = (info.entries || []).find(Boolean) || null;
        if (!info) return resolve({ ok: false, error: 'extract', detail: lastError(err) });
        const fm = (info.formats || []).filter((f) => f && f.vcodec !== 'none' && f.height);
        const aud = (info.formats || []).filter((f) => f && f.vcodec === 'none' && f.acodec !== 'none');
        const sz = (f) => f.filesize || f.filesize_approx || 0;
        const bestA = aud.reduce((m, f) => Math.max(m, sz(f)), 0);
        const byH = new Map();
        for (const f of fm) { const o = byH.get(f.height) || 0; byH.set(f.height, Math.max(o, sz(f))); }
        let heights = [...byH.entries()].sort((a, b) => b[0] - a[0]).map(([h, b]) => ({ h, bytes: b ? b + bestA : 0 }));
        if (heights.length > 7) heights = heights.slice(0, 7);
        const hasAudio = aud.length > 0 || (info.formats || []).some((f) => f && f.acodec && f.acodec !== 'none');
        resolve({ ok: true, title: info.title || '', duration: info.duration || 0, thumb: typeof info.thumbnail === 'string' ? info.thumbnail : '',
          live: !!info.is_live, heights, audioBytes: bestA, hasAudio, hasVideo: fm.length > 0 || !!info.ext && !/^(mp3|m4a|opus|ogg|wav|aac)$/.test(info.ext), site: info.extractor_key || '' });
      });
    });
  }
  function lastError(s) {
    const l = String(s || '').split(/\r?\n/).filter((x) => /ERROR/.test(x)).pop() || '';
    return l.replace(/^.*ERROR:\s*/, '').replace(/\[[^\]]+\]\s*/, '').slice(0, 240);
  }

  /* ───────────── التنزيل ───────────── */
  function outName(dir, name, ext) {
    const nm = String(name || '').replace(/[\\/:*?"<>|%\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 120);
    if (!nm) return '%(title).120B';
    let have = []; try { have = fs.readdirSync(dir); } catch { /* تجاهل */ }
    const taken = (n) => have.some((f) => f === n + '.' + ext);
    let out = nm; for (let i = 2; taken(out) && i < 500; i++) out = `${nm} (${i})`;
    return out;
  }
  async function start(o) {
    const bin = ytdlp(); if (!bin) return { ok: false, error: 'nobin' };
    if (!okUrl(o.url)) return { ok: false, error: 'badurl' };
    const id = o.id || crypto.randomUUID();
    const ck = await cookieFile([o.url, o.pageUrl], o.cookiesFor);
    const dir = downloadsDir(); try { fs.mkdirSync(dir, { recursive: true }); } catch { /* تجاهل */ }
    const ext = o.mode === 'audio' ? 'mp3' : 'mp4';
    const base = outName(dir, o.name, ext);
    const own = base.includes('%(') ? '' : base;          // اسم نحدده نحن: نعرف الملف النهائي ونعرف بقاياه
    let pre = []; try { pre = fs.readdirSync(dir).filter((n) => own && n.startsWith(own + '.')); } catch { /* تجاهل */ }
    // مسار الملف النهائي يُكتب إلى ملف (UTF-8) لا إلى المخرجات: --print يفرض الوضع الصامت فيُخفي التقدم،
    // وترميز مخرجات ويندوز قد يُفسد الأسماء العربية والرموز التعبيرية
    const outFile = path.join(os.tmpdir(), 'safar-out-' + crypto.randomBytes(6).toString('hex') + '.txt');
    const args = [...baseArgs(o.url, o, ck), '--encoding', 'utf-8', '--newline', '--progress', '--windows-filenames', '--trim-filenames', '150', '-N', '4', '-P', dir, '-o', base + '.%(ext)s',
      '--progress-template', 'download:SAFARP|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(info.format_id)s',
      '--print-to-file', 'after_move:%(filepath)s', outFile];
    if (o.mode === 'audio') args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0');
    else {
      const h = Math.max(0, Number(o.height) | 0);
      args.push('-f', 'bv*+ba/b', '-S', (h ? `res:${h},` : '') + 'vcodec:h264,acodec:m4a', '--merge-output-format', 'mp4');
    }
    args.push('--', o.url);
    const job = { id, bin, args, child: null, files: new Set(), final: '', dir, own, ext, pre: new Set(pre), outFile, done: 0, curFmt: '', curTotal: 0, expected: Number(o.expected) || 0, cancelled: false, paused: false, ck };
    jobs.set(id, job);
    run(job);
    return { ok: true, id };
  }
  function run(job) {
    const { id, ck, outFile } = job;
    const upd = (p) => { try { onUpdate(id, p); } catch { /* تجاهل */ } };
    let buf = ''; let errTail = '';
    job.done = 0; job.curFmt = ''; job.curTotal = 0; job.paused = false;
    const ch = spawn(job.bin, job.args, { windowsHide: true, env: env() });
    job.child = ch;
    ch.stdout.setEncoding('utf8'); ch.stderr.setEncoding('utf8');
    const line = (s) => {
      if (s.startsWith('SAFARP|')) {
        const [, dl, tot, est, spd, fmt] = s.split('|'); const n = (x) => { const v = Number(x); return Number.isFinite(v) ? v : 0; };
        if (fmt !== job.curFmt) { job.done += job.curTotal; job.curFmt = fmt; job.curTotal = 0; }
        const t = n(tot) || n(est); if (t) job.curTotal = t;
        const received = job.done + n(dl);
        const total = job.expected > received ? job.expected : (job.done + (t || 0));
        upd({ received, total: total > received ? total : 0, speed: n(spd), phase: 'download', paused: false });
      } else if (/^\[download\] Destination: /.test(s)) job.files.add(s.replace('[download] Destination: ', '').trim());
      else if (/^\[(Merger|ExtractAudio|VideoConvertor|FixupM3u8|FixupM4a|Fixup\w*)\]/.test(s)) { upd({ phase: 'process' }); const m = s.match(/(?:Merging formats into|Destination:) "?(.+?)"?$/); if (m) job.files.add(m[1]); }
    };
    ch.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.search(/\r?\n/)) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i).replace(/^\r?\n/, ''); } });
    ch.stderr.on('data', (d) => { errTail = (errTail + d).slice(-8000); });
    ch.on('error', () => { rmf(ck); rmf(outFile); jobs.delete(id); upd({ state: 'failed', error: 'spawn' }); });
    ch.on('close', (code) => {
      if (buf) line(buf);
      job.child = null;
      // إيقاف مؤقت: تبقى الملفات الجزئية ليُستأنف منها (yt-dlp يكمل من حيث توقف)
      if (job.paused && !job.cancelled) return upd({ paused: true, speed: 0 });
      rmf(ck); jobs.delete(id);
      try { const l = fs.readFileSync(outFile, 'utf8').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).pop(); if (l) job.final = l; } catch { /* تجاهل */ }
      rmf(outFile);
      if (!job.final || !fs.existsSync(job.final)) job.final = guessFinal(job) || job.final;
      if (job.cancelled) { cleanup(job); return upd({ state: 'cancelled', paused: false }); }
      if (code === 0 && job.final && fs.existsSync(job.final)) {
        let size = 0; try { size = fs.statSync(job.final).size; } catch { /* تجاهل */ }
        return upd({ state: 'completed', path: job.final, name: path.basename(job.final), received: size, total: size, paused: false });
      }
      cleanup(job);
      upd({ state: 'failed', error: lastError(errTail) || 'failed', paused: false });
    });
  }
  function pause(id) { const j = jobs.get(id); if (!j || !j.child || j.paused) return false; j.paused = true; killTree(j.child); return true; }
  function resume(id) { const j = jobs.get(id); if (!j || j.child || j.cancelled) return false; run(j); return true; }
  // احتياط: إن لم يصل المسار، نبحث عن الملف الذي سمّيناه نحن
  function guessFinal(job) {
    if (!job.own) return '';
    const want = path.join(job.dir, job.own + '.' + job.ext); if (fs.existsSync(want)) return want;
    let best = ''; let bt = 0;
    try {
      for (const n of fs.readdirSync(job.dir)) {
        if (!n.startsWith(job.own + '.') || job.pre.has(n) || /\.(part|ytdl|temp)|\.part-Frag|\.f[\w-]+\.\w+$/.test(n)) continue;
        const t = fs.statSync(path.join(job.dir, n)).mtimeMs; if (t > bt) { bt = t; best = path.join(job.dir, n); }
      }
    } catch { /* تجاهل */ }
    return best;
  }
  function cleanup(job) {
    // ملفات هذا التنزيل فقط: ما يبدأ باسمه ولم يكن موجودًا قبل بدئه
    if (job.own) {
      try { for (const n of fs.readdirSync(job.dir)) if (n.startsWith(job.own + '.') && !job.pre.has(n)) rmf(path.join(job.dir, n)); } catch { /* تجاهل */ }
    }
    // الملف نفسه وبقاياه المؤقتة (.part و.part-Frag* و.ytdl و.temp)
    for (const f of new Set([...job.files, job.final])) {
      if (!f) continue; rmf(f);
      const dir = path.dirname(f); const base = path.basename(f) + '.';
      let names = []; try { names = fs.readdirSync(dir); } catch { /* تجاهل */ }
      for (const n of names) if (n.startsWith(base) && /\.(part|ytdl|temp)(-Frag\d+)?(\.part)?$|\.part-Frag\d+/.test(n)) rmf(path.join(dir, n));
    }
  }
  function cancel(id) {
    const j = jobs.get(id); if (!j) return false;
    j.cancelled = true;
    if (j.child) killTree(j.child);
    else { jobs.delete(id); rmf(j.ck); rmf(j.outFile); cleanup(j); try { onUpdate(id, { state: 'cancelled', paused: false }); } catch { /* تجاهل */ } }   // كان متوقفًا مؤقتًا
    return true;
  }
  function cancelAll() { for (const id of [...jobs.keys()]) cancel(id); }

  let verCache = null;
  function version(fresh) {
    if (!fresh && verCache) return verCache;
    verCache = versionNow(); verCache.then((v) => { if (!v) verCache = null; });
    return verCache;
  }
  async function versionNow() {
    const bin = ytdlp(); if (!bin) return '';
    return new Promise((res) => { let o = ''; const c = spawn(bin, ['--version'], { windowsHide: true }); c.stdout.setEncoding('utf8'); c.stdout.on('data', (d) => { o += d; }); c.on('error', () => res('')); c.on('close', () => res(o.trim())); });
  }
  return { available, probe, start, cancel, cancelAll, pause, resume, version, ytdlpPath: ytdlp };
}

module.exports = { create, onHeaders, reset, list, count, knownPage };
