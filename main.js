'use strict';
const {
  app, BrowserWindow, ipcMain, session, safeStorage, dialog, Menu, clipboard, ClipboardItem, webContents, net, shell, screen, protocol, nativeImage
} = require('electron');
protocol.registerSchemesAsPrivileged([{ scheme: 'safar-source', privileges: { standard: true, secure: true } }]);
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const spell = require('./spell');
const os = require('os');
const backup = require('./backup');
const ext = require('./ext');
const hello = require('./hello');
const pwlock = require('./pwlock');
const { spawn } = require('child_process');
const mediaDl = require('./media');

app.setName('Safar');
if (process.platform === 'win32') app.setAppUserModelId('com.safar.browser');

// وكيل مستخدم نظيف: مواقع مثل Google وCloudflare ترفض تسجيل الدخول إذا ظهر فيه «Electron» أو اسم التطبيق
const chromeMajor = process.versions.chrome.split('.')[0];
const osUA = process.platform === 'win32' ? 'Windows NT 10.0; Win64; x64'
  : process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7' : 'X11; Linux x86_64';
const CLEAN_UA = `Mozilla/5.0 (${osUA}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`;
app.userAgentFallback = CLEAN_UA;
const FIREFOX_UA = process.platform === 'win32' ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:144.0) Gecko/20100101 Firefox/144.0'
  : process.platform === 'darwin' ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0'
  : 'Mozilla/5.0 (X11; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0';
const platformName = process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux';
const winBuild = Number((os.release().split('.')[2]) || 0);
const platformVersion = process.platform === 'win32' ? (winBuild >= 22000 ? '15.0.0' : '10.0.0') : '15.0.0';
const fullVer = process.versions.chrome;
// ترويسات Client Hints كما يرسلها Chrome (غيابها يفضح أن وكيل المستخدم مُعدَّل ويُسبب رفض Google)
const CH_BRANDS = `"Not?A_Brand";v="99", "Chromium";v="${chromeMajor}", "Google Chrome";v="${chromeMajor}"`;
const CH_FULL = `"Not?A_Brand";v="99.0.0.0", "Chromium";v="${fullVer}", "Google Chrome";v="${fullVer}"`;
const CH_HIGH = {
  'sec-ch-ua-full-version-list': CH_FULL, 'sec-ch-ua-platform-version': `"${platformVersion}"`,
  'sec-ch-ua-arch': process.arch === 'arm64' ? '"arm"' : '"x86"', 'sec-ch-ua-bitness': '"64"',
  'sec-ch-ua-model': '""', 'sec-ch-ua-full-version': `"${fullVer}"`, 'sec-ch-ua-wow64': '?0'
};
const hintName = (n) => n.split('-').map((x) => (x === 'ch' ? 'CH' : x === 'ua' ? 'UA' : x === 'wow64' ? 'WoW64' : x[0].toUpperCase() + x.slice(1))).join('-');
const requestedHints = new Map();   // origin -> مجموعة التلميحات التي طلبها الموقع عبر Accept-CH

/* ───────────── التخزين المحلي (على جهازك فقط) ───────────── */
const dir = app.getPath('userData');
const FILES = {
  settings: path.join(dir, 'settings.json'),
  bookmarks: path.join(dir, 'bookmarks.json'),
  history: path.join(dir, 'history.json'),
  passwords: path.join(dir, 'passwords.bin'),
  session: path.join(dir, 'session.json'),
  downloads: path.join(dir, 'downloads.json'),
  pwlock: path.join(dir, 'pwlock.json'),
  favicons: path.join(dir, 'favicons.json'),
  window: path.join(dir, 'window.json'),
  sitePerms: path.join(dir, 'site-perms.json')
};

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value));   // بلا مسافات: ملفات أصغر وكتابة أسرع
  fs.renameSync(tmp, file);
}

const DEFAULTS = {
  language: 'ar',
  theme: 'system',
  colorTheme: 'default',
  accentColor: '',
  homepage: 'newtab',          // newtab | custom
  homeUrl: '',
  startup: 'newtab',           // newtab | restore
  searchEngine: 'duckduckgo',
  showBookmarksBar: false,
  defaultZoom: 100,
  askDownloadLocation: true,
  blockTrackers: true,
  httpsOnly: true,
  sendGpc: true,
  blockThirdPartyCookies: true,
  stripReferrer: true,
  protectWebRTC: true,
  saveHistory: true,
  clearOnExit: false,
  perm: { geolocation: false, media: false, notifications: false, clipboard: false },
  savePasswords: true,
  neverSave: [],
  fetchFavicons: true,
  pwMethod: 'auto',
  pwLockMinutes: 5,
  pwFillAuth: false,
  googleMode: 'chrome',
  fastStart: false,
  hardwareAcceleration: true,
  autoUpdate: true,
  safeBrowsing: true,
  memorySaver: true,
  trackerAllow: [],
  permDefault: { geolocation: 'ask', camera: 'ask', microphone: 'ask', notifications: 'ask' },
  memorySaverMin: 30,
  restoreOnce: false,
  idmLite: false,
  defaultAsk: true,
  defaultRegExe: '',
  idmPath: '',
  fastStartAsked: false,
  backupLast: 0,
  spellcheck: true,
  spellLangs: ['ar', 'en']
};

let settings = { ...DEFAULTS, ...readJSON(FILES.settings, {}) };
settings.perm = { ...DEFAULTS.perm, ...(settings.perm || {}) };
settings.permDefault = { ...DEFAULTS.permDefault, ...(settings.permDefault || {}) };

/* ───────────── تسريع الرسوميات (يُقرَّر قبل جاهزية التطبيق؛ تغييره يتطلب إعادة التشغيل) ───────────── */
const GPU_AT_BOOT = settings.hardwareAcceleration !== false;
if (!GPU_AT_BOOT) app.disableHardwareAcceleration();
else {
  app.commandLine.appendSwitch('enable-gpu-rasterization');   // رسم الصفحات على كرت الشاشة
  app.commandLine.appendSwitch('enable-zero-copy');           // نقل الصور إلى الذاكرة الرسومية دون نسخ إضافي
}

/* ───────────── قائمة المتتبعات (محلية، بلا أي اتصال خارجي) ───────────── */
const TRACKERS = new Set([
  'doubleclick.net', 'google-analytics.com', 'googletagmanager.com', 'googletagservices.com',
  'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'connect.facebook.net',
  'scorecardresearch.com', 'quantserve.com', 'hotjar.com', 'hotjar.io', 'mixpanel.com',
  'segment.io', 'segment.com', 'amplitude.com', 'fullstory.com', 'clarity.ms', 'criteo.com',
  'criteo.net', 'taboola.com', 'outbrain.com', 'adnxs.com', 'rubiconproject.com', 'pubmatic.com',
  'openx.net', 'casalemedia.com', 'adsrvr.org', 'bluekai.com', 'krxd.net', 'demdex.net',
  'omtrdc.net', '2o7.net', 'chartbeat.com', 'chartbeat.net', 'nr-data.net', 'mathtag.com',
  'moatads.com', 'adform.net', 'smartadserver.com', 'yieldmo.com', 'tiqcdn.com',
  'ads-twitter.com', 'analytics.twitter.com', 'ads.linkedin.com', 'px.ads.linkedin.com',
  'snap.licdn.com', 'analytics.tiktok.com', 'bat.bing.com', 'ads.yahoo.com',
  'analytics.yahoo.com', 'ct.pinterest.com', 'mc.yandex.ru', 'an.yandex.ru', 'hs-analytics.net',
  'crazyegg.com', 'mouseflow.com', 'luckyorange.com', 'inspectlet.com', 'appsflyer.com',
  'adition.com', 'bidswitch.net', 'contextweb.com', 'lijit.com', 'sharethrough.com',
  'teads.tv', 'zemanta.com', 'revcontent.com', 'mgid.com', 'adcolony.com', 'applovin.com',
  'media.net', 'serving-sys.com', 'turn.com', 'agkn.com', 'exelator.com', 'rlcdn.com',
  'tapad.com', 'liadm.com', 'id5-sync.com', 'permutive.com', 'optimizely.com', 'vwo.com',
  'statcounter.com', 'addthis.com', 'sharethis.com', 'disqusads.com'
]);

function isTracker(host) {
  const p = host.toLowerCase().split('.');
  for (let i = 0; i < p.length - 1; i++) if (TRACKERS.has(p.slice(i).join('.'))) return true;
  return false;
}
// إيقاف حجب المتتبّعات لموقع معيّن (من قائمة الدرع). يُحكم بالموقع المفتوح في التبويب لا بنطاق الطلب
const siteKey = (h) => String(h || '').toLowerCase().replace(/^www\./, '');
function trackerAllowedFor(d) {
  const list = settings.trackerAllow; if (!list || !list.length) return false;
  let top = '';
  try {
    if (d.resourceType === 'mainFrame') top = new URL(d.url).hostname;
    else { const wc = d.webContentsId && webContents.fromId(d.webContentsId); top = wc ? new URL(wc.getURL()).hostname : ''; }
  } catch { return false; }
  return !!top && list.includes(siteKey(top));
}
function isLocalHost(h) {
  return h === 'localhost' || h.endsWith('.local') || /^(127\.|10\.|192\.168\.|169\.254\.)/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === '[::1]' || /^\d+\.\d+\.\d+\.\d+$/.test(h);
}
function siteOf(host) {
  const p = host.toLowerCase().split('.');
  if (p.length <= 2) return host;
  const sld = ['co', 'com', 'org', 'net', 'gov', 'edu', 'ac'];
  return (p[p.length - 1].length === 2 && sld.includes(p[p.length - 2]))
    ? p.slice(-3).join('.') : p.slice(-2).join('.');
}
// مجموعات نطاقات تابعة لجهة واحدة، ومزوّدو دخول/تحقق يحتاجون ملفات تعريف الارتباط داخل الإطارات
const RELATED = [
  ['claude.ai', 'anthropic.com', 'claude.com', 'claudeusercontent.com'],
  ['google.com', 'gstatic.com', 'googleusercontent.com', 'googleapis.com', 'youtube.com', 'gmail.com'],
  ['microsoft.com', 'live.com', 'microsoftonline.com', 'office.com', 'msauth.net', 'msftauth.net'],
  ['apple.com', 'icloud.com', 'cdn-apple.com'],
  ['facebook.com', 'fbcdn.net', 'instagram.com'],
  ['kick.com', 'kick.stream'], ['x.com', 'twitter.com', 'twimg.com'],
  ['github.com', 'githubassets.com', 'githubusercontent.com'], ['discord.com', 'discordapp.com']
];
const EXEMPT_HOSTS = ['accounts.google.com', 'accounts.youtube.com', 'challenges.cloudflare.com', 'hcaptcha.com',
  'recaptcha.net', 'www.google.com', 'login.microsoftonline.com', 'login.live.com', 'appleid.apple.com',
  'idmsa.apple.com', 'auth0.com', 'okta.com', 'js.stripe.com', 'm.stripe.network', 'hooks.stripe.com',
  'arkoselabs.com', 'funcaptcha.com', 'paypal.com'];
const groupOf = (site) => RELATED.findIndex((g) => g.includes(site));
function sameParty(a, b) {
  const sa = siteOf(a); const sb = siteOf(b);
  if (sa === sb) return true;
  const ga = groupOf(sa);
  return ga >= 0 && ga === groupOf(sb);
}
const isExemptHost = (h) => EXEMPT_HOSTS.some((x) => h === x || h.endsWith('.' + x));
function thirdPartyCookiesBlocked(topHost, reqHost) {
  if (!settings.blockThirdPartyCookies) return false;
  if (sameParty(topHost, reqHost)) return false;
  if (isExemptHost(reqHost) || isExemptHost(topHost)) return false;
  return true;
}
const httpAllow = new Set();               // مواقع سمح لها المستخدم بـ HTTP لجلسة واحدة

/* ───────────── عدّاد المتتبعات المحظورة لكل تبويب ───────────── */
const blocked = new Map();
const timers = new Map();
function pushBlocked(id) {
  if (timers.has(id)) return;
  timers.set(id, setTimeout(() => {
    timers.delete(id);
    const wc = webContents.fromId(id);
    if (wc && wc.hostWebContents) wc.hostWebContents.send('blocked', { id, count: blocked.get(id) || 0 });
  }, 150));
}
/* وسائط الصفحة (فيديو/صوت) القابلة للتنزيل: نُبلغ الواجهة بعددها لتُظهر زر التنزيل */
const mediaTimers = new Map();
function notifyMedia(id, pageUrl) {
  if (!id) return;
  clearTimeout(mediaTimers.get(id));
  mediaTimers.set(id, setTimeout(() => {
    mediaTimers.delete(id);
    const wc = webContents.fromId(id);
    if (wc && !wc.isDestroyed() && wc.hostWebContents) wc.hostWebContents.send('media-changed', { id, count: mediaDl.count(id, pageUrl || wc.getURL()) });
  }, 250));
}
function countBlocked(id) {
  if (!id) return;
  blocked.set(id, (blocked.get(id) || 0) + 1);
  pushBlocked(id);
}

/* ───────────── الخصوصية على مستوى الجلسة ───────────── */
/* ───────────── سجل التنزيلات ───────────── */
let downloads = readJSON(FILES.downloads, []).map((d) => (d.state === 'progress' ? { ...d, state: 'cancelled', paused: false, speed: 0 } : d));
let dlSaveTimer = null; let dlNotifyTimer = null;
const dlSave = () => { clearTimeout(dlSaveTimer); dlSaveTimer = setTimeout(() => writeJSON(FILES.downloads, downloads), 600); };
function dlNotify() {
  if (dlNotifyTimer) return;
  dlNotifyTimer = setTimeout(() => {
    dlNotifyTimer = null;
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('downloads-changed');
  }, 350);
}

/* ───────────── أيقونات المواقع (favicon) لمفضلتك فقط ───────────── */
let favicons = readJSON(FILES.favicons, {});          // origin -> { d: dataURL أو '' للفشل, t: وقت }
let favTimer = null;
const favSave = () => { clearTimeout(favTimer); favTimer = setTimeout(() => writeJSON(FILES.favicons, favicons), 800); };
const favOrigin = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch { return ''; } };
const FAV_RETRY = 7 * 24 * 3600 * 1000;
const favView = () => { const o = {}; for (const [k, v] of Object.entries(favicons)) if (v && v.d) o[k] = v.d; return o; };

async function favFetch(iconUrl) {
  if (/^data:image\//i.test(iconUrl)) return iconUrl.length < 150000 ? iconUrl : '';
  if (!/^https?:\/\//i.test(iconUrl)) return '';
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 6000);
    const r = await session.fromPartition('persist:safar').fetch(iconUrl, { redirect: 'follow', signal: ctl.signal });
    clearTimeout(tm);
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!r.ok || !/^image\/(png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon|svg\+xml|bmp)$/.test(type)) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 120 * 1024) return '';
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch { return ''; }
}


// chrome.proxy: يحوّل إعدادات الإضافة إلى إعدادات وكيل Electron ويطبّقها على جلسة التصفح
function proxyToElectron(v) {
  const mode = v && v.mode;
  if (!mode || mode === 'system') return { mode: 'system' };
  if (mode === 'direct') return { mode: 'direct' };
  if (mode === 'auto_detect') return { mode: 'auto_detect' };
  if (mode === 'pac_script') {
    const ps = v.pacScript || {};
    let url = ps.url || '';
    if (!url && ps.data) url = 'data:application/x-ns-proxy-autoconfig;base64,' + Buffer.from(String(ps.data), 'utf8').toString('base64');   // ملفات file:// لا يقرؤها محرك الشبكة
    return url ? { mode: 'pac_script', pacScript: url } : { mode: 'direct' };
  }
  if (mode === 'fixed_servers') {
    const r = v.rules || {};
    const one = (x) => x && x.host ? `${(x.scheme && x.scheme !== 'http') ? x.scheme + '://' : ''}${x.host}${x.port ? ':' + x.port : ''}` : '';
    let rules = '';
    if (r.singleProxy) rules = one(r.singleProxy);
    else {
      const parts = [];
      if (r.proxyForHttp) parts.push('http=' + one(r.proxyForHttp));
      if (r.proxyForHttps) parts.push('https=' + one(r.proxyForHttps));
      if (r.proxyForFtp) parts.push('ftp=' + one(r.proxyForFtp));
      if (r.fallbackProxy) parts.push(one(r.fallbackProxy));
      rules = parts.join(';');
    }
    if (!rules) return { mode: 'direct' };
    return { mode: 'fixed_servers', proxyRules: rules, proxyBypassRules: (r.bypassList || []).join(',') };
  }
  return { mode: 'system' };
}
async function applyProxy(cfg) {
  try { await mainSes().setProxy(cfg ? proxyToElectron(cfg) : { mode: 'system' }); await mainSes().closeAllConnections(); } catch { /* تجاهل */ }
}
const offDocs = new Map();   // مستندات offscreen: معرّف الإضافة -> نافذة مخفية
let compat = null;   // طبقة توافق الإضافات (تُنشأ بعد تعريف سجل الإضافات)
const wired = new WeakSet();
/* ───────────── الحماية من المواقع الخطرة (قوائم محلية) ───────────── */
const safeHits = new Map();   // معرّف الصفحة -> آخر رابط حُجب فيها (لعرض صفحة التحذير)
const safeAllow = new Set();  // مواقع اختار المستخدم المتابعة إليها (لهذه الجلسة فقط، كما في Chrome)
let safe = null;
function isTabWc(id) {
  if (!id) return false;
  try { const c = webContents.fromId(id); return !!c && c.getType() === 'webview'; } catch { return false; }
}
/* مراحل webRequest الإضافية (اكتمال/خطأ/تحويل/بدء الاستجابة) تكلّف استدعاءً لكل طلب؛ لا نستمع لها إلا إن كانت إضافة تحتاجها */
const WR_STAGES = ['onCompleted', 'onErrorOccurred', 'onBeforeRedirect', 'onResponseStarted'];
let wrStagesOn = false;
function syncWrStages() {
  const want = !!compat && compat.hasWebRequest();
  if (want === wrStagesOn) return;
  wrStagesOn = want;
  const ses = mainSes();
  for (const ev of WR_STAGES) ses.webRequest[ev](want ? (d) => { if (compat) compat.webRequest(ev, d, { responseHeaders: d.responseHeaders }); } : null);
}
function setupSession(ses) {
  if (wired.has(ses)) return;
  wired.add(ses);
  try { ses.setSpellCheckerEnabled(false); } catch { /* مصحح Chromium معطّل: نستخدم المصحح المحلي */ }
  try { ses.protocol.handle('safar-source', (req) => { const h = srcPages.get(new URL(req.url).pathname.replace(/^\//, '')); return new Response(h || 'expired', { status: h ? 200 : 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }); }); } catch { /* تجاهل */ }
  ses.setUserAgent(CLEAN_UA);

  ses.webRequest.onBeforeRequest((d, cb) => {
    let u;
    try { u = new URL(d.url); } catch { return cb({}); }
    // صفحة ملف محلي لا تقرأ ملفات أخرى بـ fetch/XHR (كما في Chrome). العرض والصور والسكربتات المرتبطة مسموحة
    if (u.protocol === 'file:') return cb({ cancel: (d.resourceType === 'xhr' || d.resourceType === 'subFrame') && isTabWc(d.webContentsId) });
    if (!/^(https?|wss?):$/.test(u.protocol)) return cb({});
    if (settings.safeBrowsing && safe) {
      const kind = !safeAllow.has(u.hostname) && safe.check(u.hostname);
      if (kind) {
        if (d.resourceType === 'mainFrame') {
          safeHits.set(d.webContentsId, { url: d.url, kind, t: Date.now() });
          // الإلغاء قبل الاتصال لا يُطلق دائمًا did-fail-load في الصفحة، فنبلغ الواجهة مباشرة لتعرض صفحة التحذير
          try { const wc = webContents.fromId(d.webContentsId); const w = wc && hostOf(wc); if (w && !w.isDestroyed()) w.webContents.send('safe-blocked', { id: d.webContentsId, url: d.url, kind }); } catch { /* تجاهل */ }
        }
        else countBlocked(d.webContentsId);
        return cb({ cancel: true });
      }
    }
    if (settings.blockTrackers && isTracker(u.hostname) && !trackerAllowedFor(d)) {
      countBlocked(d.webContentsId);
      return cb({ cancel: true });
    }
    if (compat && ses === mainSes()) {
      const r = compat.dnrEvaluate(d);
      if (r && r.cancel) { countBlocked(d.webContentsId); return cb({ cancel: true }); }
      if (r && r.redirectURL) return cb({ redirectURL: r.redirectURL });
      compat.webRequest('onBeforeRequest', d);
    }
    if (settings.httpsOnly && u.protocol === 'http:' && d.resourceType === 'mainFrame' &&
        u.port === '' && !isLocalHost(u.hostname) && !httpAllow.has(u.hostname)) {
      u.protocol = 'https:';
      return cb({ redirectURL: u.toString() });
    }
    cb({});
  });

  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    const h = d.requestHeaders;
    // طلبات الإضافات إلى برامج محلية (127.0.0.1) تحمل معرّفها في Chrome، فبرامج مثل IDM تتحقق منه.
    // لا نغيّرها لغير ذلك (قد يُفسد CORS)، ولا لقناة التوافق نفسها
    if (compat && ses === mainSes()) {
      const ok = Object.keys(h).find((k) => k.toLowerCase() === 'origin');
      if (ok && h[ok].startsWith('chrome-extension://')) {
        try {
          const t = new URL(d.url);
          if (/^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/.test(t.hostname) && Number(t.port) !== compat.port) { const o = compat.chromeOrigin(h[ok]); if (o) h[ok] = o; }
        } catch { /* تجاهل */ }
      }
    }
    if (settings.sendGpc) { h['Sec-GPC'] = '1'; h['DNT'] = '1'; }
    try {
      // الطلب الرئيسي يُقرَّر بحسب وجهته هو، وطلبات المحتوى بحسب الصفحة المفتوحة
      const top = d.resourceType === 'mainFrame' ? new URL(d.url).hostname : (d.webContents ? new URL(d.webContents.getURL()).hostname : '');
      const ff = settings.googleMode === 'firefox' && top === 'accounts.google.com';
      for (const k of Object.keys(h)) if (/^sec-ch-ua/i.test(k)) delete h[k];
      if (ff) h['User-Agent'] = FIREFOX_UA;                       // هوية Firefox متسقة (بلا Client Hints)
      else if (d.url.startsWith('https:') || settings.googleMode === 'firefox') {
        if (settings.googleMode === 'firefox') h['User-Agent'] = CLEAN_UA;   // لا يتسرب وكيل Firefox خارج صفحة Google
        if (!d.url.startsWith('https:')) return cb({ requestHeaders: h });
        h['Sec-CH-UA'] = CH_BRANDS; h['Sec-CH-UA-Mobile'] = '?0'; h['Sec-CH-UA-Platform'] = `"${platformName}"`;
        const want = requestedHints.get(new URL(d.url).origin);
        if (want) for (const n of want) if (CH_HIGH[n]) h[hintName(n)] = CH_HIGH[n];
      }
    } catch { /* تجاهل */ }
    try {
      const t = new URL(d.url);
      if (settings.stripReferrer && h['Referer']) {
        const r = new URL(h['Referer']);
        if (r.origin !== t.origin) h['Referer'] = r.origin + '/';
      }
      if (settings.blockThirdPartyCookies && d.resourceType !== 'mainFrame' && d.webContents) {
        const top = new URL(d.webContents.getURL());
        if (thirdPartyCookiesBlocked(top.hostname, t.hostname)) delete h['Cookie'];
      }
    } catch { /* تجاهل */ }
    if (compat && ses === mainSes()) {
      compat.applyHeaderMods(d.id, h, 'req');
      compat.webRequest('onBeforeSendHeaders', d, { requestHeaders: h });
      compat.webRequest('onSendHeaders', d, { requestHeaders: h });
    }
    cb({ requestHeaders: h });
  });

  ses.webRequest.onHeadersReceived((d, cb) => {
    const h = d.responseHeaders;
    try {
      const k = h && Object.keys(h).find((x) => x.toLowerCase() === 'accept-ch');
      if (k) requestedHints.set(new URL(d.url).origin, new Set(String(h[k].join(',')).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)));
    } catch { /* تجاهل */ }
    try {
      if (settings.blockThirdPartyCookies && d.resourceType !== 'mainFrame' && d.webContents && h) {
        const top = new URL(d.webContents.getURL());
        const t = new URL(d.url);
        if (thirdPartyCookiesBlocked(top.hostname, t.hostname)) {
          for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') delete h[k];
        }
      }
    } catch { /* تجاهل */ }
    if (compat && ses === mainSes() && h) {
      compat.applyHeaderMods(d.id, h, 'res');
      compat.webRequest('onHeadersReceived', d, { responseHeaders: h });
    }
    try { if (mediaDl.onHeaders(d)) notifyMedia(d.webContentsId); } catch { /* تجاهل */ }
    cb({ responseHeaders: h });
  });

  const allowed = (perm) => {
    switch (perm) {
      case 'clipboard-read': return settings.perm.clipboard;
      case 'clipboard-sanitized-write':
      case 'fullscreen':
      case 'pointerLock': return true;
      default: return false;
    }
  };
  // التقاط صوت تبويب: يصل الطلب باسم التبويب الهدف (display-capture)، فنسمح فقط بعد أن تحصل إضافة مرخّصة على معرّف مصدر لهذا التبويب
  const extMedia = (wc, perm) => (perm === 'media' || perm === 'display-capture') && ses === mainSes() && !!compat && !!compat.capAllowed && compat.capAllowed(wc);
  // الموقع والكاميرا والميكروفون والإشعارات: لكل موقع اختياره، والافتراضي «اسأل» بشريط سماح/حظر
  ses.setPermissionRequestHandler((wc, perm, cb, details) => {
    if (allowed(perm) || extMedia(wc, perm)) return cb(true);
    const kinds = permKinds(perm, details);
    if (!kinds) return cb(false);
    permRequest(ses, wc, kinds, (details && details.requestingUrl) || (wc && wc.getURL()) || '', cb);
  });
  ses.setPermissionCheckHandler((wc, perm, origin, details) => {
    if (allowed(perm) || extMedia(wc, perm)) return true;
    const kinds = permKinds(perm, details && details.mediaType ? { mediaTypes: [details.mediaType] } : details);
    if (!kinds) return false;
    const host = siteKey(hostOfUrl((details && details.requestingUrl) || origin || (wc && wc.getURL()) || ''));
    if (!host) return false;
    // Electron لا يعرف حالة «اسأل»: «ممنوع» يجعل المواقع لا تطلب أصلًا. فنعدّ «اسأل» مسموحًا هنا للموقع والكاميرا والميكروفون،
    // والطلب الفعلي يمر بشريط سماح/حظر. الإشعارات تبقى «ممنوعة» حتى تسمح بها (وإلا لظهرت دون سؤال)
    return kinds.every((k) => { const v = permGet(ses, host, k); return v === 'allow' || (v === 'ask' && k !== 'notifications'); });
  });


  ses.on('will-download', (ev, item, srcWc) => {
    // وضع IDM الخفيف: كل تنزيل يُرسل إلى IDM مباشرة (بلا إضافة ولا مراقبة للطلبات)
    let srcUrl = ''; try { srcUrl = srcWc && !srcWc.isDestroyed() ? srcWc.getURL() : ''; } catch { /* تجاهل */ }
    if (settings.idmLite && sendToIdm(item.getURL(), { referer: srcUrl, name: item.getFilename(), session: ses })) {
      const n = item.getFilename();
      item.cancel();
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('download', { name: n, state: 'idm' });
      return;
    }
    if (compat && ses === mainSes()) {
      compat.onDownload(item);
      const nm = compat.takeSuggestedName();
      if (nm) item.setSavePath(path.join(app.getPath('downloads'), nm));
      else if (compat.hasDownloadListener()) item.setSavePath(path.join(app.getPath('downloads'), item.getFilename()));   // بلا نافذة حفظ كي تتمكن الإضافة من الإلغاء
    }
    if (!settings.askDownloadLocation) {
      item.setSavePath(path.join(app.getPath('downloads'), item.getFilename()));
    }
    const name = item.getFilename();
    const track = ses === session.fromPartition('persist:safar');   // لا يُسجَّل شيء من النوافذ الخاصة
    const rec = { id: crypto.randomUUID(), name, url: '', path: item.getSavePath() || '', total: item.getTotalBytes(),
      received: 0, state: 'progress', t: Date.now() };
    try { const u = new URL(item.getURL()); if (/^https?:$/.test(u.protocol)) rec.url = u.origin; } catch { /* تجاهل */ }
    if (track) { downloads.unshift(rec); if (downloads.length > 300) downloads.length = 300; dlSave(); dlNotify(); }
    dlItems.set(rec.id, item);
    let lastB = 0; let lastT = Date.now();
    item.on('updated', (e2, st) => {
      if (!track) return;
      rec.path = item.getSavePath() || rec.path; rec.received = item.getReceivedBytes(); rec.total = item.getTotalBytes();
      // انقطاع قابل للاستئناف: يبقى التنزيل متوقفًا ويمكن استئنافه بدل اعتباره فاشلًا
      rec.state = st === 'interrupted' && !item.canResume() ? 'failed' : 'progress';
      rec.paused = item.isPaused() || st === 'interrupted';
      const now = Date.now(); const dt = now - lastT;
      if (rec.paused) rec.speed = 0;
      else if (dt >= 400) { const sp = ((rec.received - lastB) * 1000) / dt; rec.speed = rec.speed ? rec.speed * 0.6 + sp * 0.4 : sp; lastB = rec.received; lastT = now; }
      dlNotify();
    });
    item.once('done', (e2, state) => {
      dlItems.delete(rec.id); rec.paused = false; rec.speed = 0;
      if (state === 'cancelled' && item.__extCancel) {
        if (track) { downloads = downloads.filter((x) => x !== rec); dlSave(); dlNotify(); }
        for (const w of BrowserWindow.getAllWindows()) w.webContents.send('download', { name, state: 'ext' });
        return;
      }
      if (track) {
        rec.path = item.getSavePath() || rec.path; rec.received = item.getReceivedBytes();
        rec.state = state === 'completed' ? 'completed' : state === 'cancelled' ? 'cancelled' : 'failed';
        dlSave(); dlNotify();
      }
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send('download', { name, state });
    });
  });
}
app.on('session-created', setupSession);

/* ───────────── أحداث محتوى الصفحات ───────────── */
const L = {
  ar: { back: 'رجوع', forward: 'للأمام', reload: 'تحديث', undo: 'تراجع', redo: 'إعادة', copy: 'نسخ', cut: 'قص',
    paste: 'لصق', pastePlain: 'لصق كنص عادي', del: 'حذف', selectAll: 'تحديد الكل',
    openTab: 'فتح الرابط في تبويب جديد', copyLink: 'نسخ عنوان الرابط', saveImage: 'حفظ الصورة',
    copyImage: 'نسخ عنوان الصورة', inspect: 'فحص العنصر', search: 'بحث عن «{q}»', print: 'طباعة',
    pip: 'صورة داخل صورة', shot: 'لقطة شاشة…', mediaDl: 'تنزيل الفيديو أو الصوت…', idm: 'تنزيل بواسطة IDM', openSplit: 'فتح الرابط في عرض مقسّم', addDict: 'إضافة «{w}» إلى القاموس', noSugg: 'لا توجد اقتراحات',  viewSource: 'عرض مصدر الصفحة', saveAs: 'حفظ باسم…', qrPage: 'إنشاء رمز QR لهذه الصفحة', qrLink: 'إنشاء رمز QR لهذا الرابط', saved: 'حفظ الصفحة',  copyImg: 'نسخ الصورة', openImg: 'فتح الصورة في تبويب جديد', pasteGo: 'لصق وانتقل إلى', pasteSearch: 'لصق وابحث عن' },
  en: { back: 'Back', forward: 'Forward', reload: 'Reload', undo: 'Undo', redo: 'Redo', copy: 'Copy', cut: 'Cut',
    paste: 'Paste', pastePlain: 'Paste as plain text', del: 'Delete', selectAll: 'Select all',
    openTab: 'Open link in new tab', copyLink: 'Copy link address', saveImage: 'Save image',
    copyImage: 'Copy image address', inspect: 'Inspect element', search: 'Search for “{q}”', print: 'Print',
    pip: 'Picture in picture', shot: 'Screenshot…', mediaDl: 'Download video or audio…', idm: 'Download with IDM', openSplit: 'Open link in split view', addDict: 'Add “{w}” to dictionary', noSugg: 'No suggestions',  viewSource: 'View page source', saveAs: 'Save as…', qrPage: 'Create QR code for this page', qrLink: 'Create QR code for this link', saved: 'Save page',  copyImg: 'Copy image', openImg: 'Open image in new tab', pasteGo: 'Paste and go to', pasteSearch: 'Paste and search for' }
};
const ENGINE_URLS = {
  duckduckgo: 'https://duckduckgo.com/?q=%s', brave: 'https://search.brave.com/search?q=%s',
  startpage: 'https://www.startpage.com/do/search?q=%s', qwant: 'https://www.qwant.com/?q=%s',
  ecosia: 'https://www.ecosia.org/search?q=%s', google: 'https://www.google.com/search?q=%s',
  bing: 'https://www.bing.com/search?q=%s'
};
const chromeIds = new Set();   // معرّفات واجهات المتصفح (وليس صفحات الويب)

// عناصر التحرير: تراجع، قص، نسخ، لصق، حذف، تحديد الكل
function editItems(l, p) {
  const f = p.editFlags || {};
  const items = [];
  if (p.isEditable) {
    items.push({ role: 'undo', label: l.undo, enabled: f.canUndo !== false }, { role: 'redo', label: l.redo, enabled: f.canRedo !== false },
      { type: 'separator' },
      { role: 'cut', label: l.cut, enabled: !!f.canCut }, { role: 'copy', label: l.copy, enabled: !!f.canCopy },
      { role: 'paste', label: l.paste, enabled: !!f.canPaste },
      { role: 'pasteAndMatchStyle', label: l.pastePlain, enabled: !!f.canPaste },
      { role: 'delete', label: l.del, enabled: !!f.canDelete }, { type: 'separator' },
      { role: 'selectAll', label: l.selectAll, enabled: !!f.canSelectAll });
  } else if (p.selectionText) {
    items.push({ role: 'copy', label: l.copy }, { role: 'selectAll', label: l.selectAll });
  }
  return items;
}

// ملء الشاشة: تبديل موحّد بلا ضغطات مكرّرة، ويضمن تغطية الشاشة كلها ثم العودة لحالة النافذة السابقة
const fsPrev = new Map(); const fsLast = new Map();
function setFull(win, want, force) {
  if (!win || win.isDestroyed()) return;
  const now = Date.now();
  if (!force && now - (fsLast.get(win.id) || 0) < 450) return;
  fsLast.set(win.id, now);
  const on = want === undefined ? !win.isFullScreen() : !!want;
  if (on === win.isFullScreen()) return;
  if (on) {
    fsPrev.set(win.id, { max: win.isMaximized() });
    win.setFullScreen(true);
    const fit = () => {
      if (win.isDestroyed() || !win.isFullScreen()) return;
      const d = screen.getDisplayMatching(win.getBounds()).bounds; const b = win.getBounds();
      if (b.x !== d.x || b.y !== d.y || b.width !== d.width || b.height !== d.height) win.setBounds(d);
    };
    setTimeout(fit, 250); setTimeout(fit, 800);
  } else {
    win.setFullScreen(false);
    const p = fsPrev.get(win.id); fsPrev.delete(win.id);
    if (p && p.max) setTimeout(() => { if (!win.isDestroyed() && !win.isFullScreen() && !win.isMaximized()) win.maximize(); }, 200);
  }
}
// تلوين HTML بنمط Chrome: وسوم، أسماء السمات، قيمها، تعليقات. يعيد مصفوفة أسطر جاهزة (الوسوم الممتدة لعدة أسطر تُغلق وتُفتح عند كل سطر)
function highlightSource(text) {
  const segs = [];   // [class, text]
  const push = (c, t) => { if (t) segs.push([c, t]); };
  const tagRe = /<!--[\s\S]*?-->|<![a-zA-Z][^>]*>|<\/?[a-zA-Z][^\s>\/]*(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
  let last = 0; let m;
  while ((m = tagRe.exec(text))) {
    push('', text.slice(last, m.index)); last = tagRe.lastIndex;
    const t = m[0];
    if (t.startsWith('<!--')) { push('c', t); continue; }
    if (t.startsWith('<!')) { push('d', t); continue; }
    const h = /^(<\/?)([^\s>\/]+)/.exec(t);
    push('t', h[1] + h[2]);
    let rest = t.slice(h[0].length);
    const attr = /^(\s+)([^\s=>\/]+)(?:(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]*))?|^(\s*\/?>)|^([\s\S])/;
    let a;
    while (rest && (a = attr.exec(rest))) {
      if (a[2] !== undefined) { push('', a[1]); push('a', a[2]); if (a[3] !== undefined) { push('', a[3]); push('v', a[4]); } }
      else if (a[5] !== undefined) push('t', a[5]);
      else push('', a[6]);
      rest = rest.slice(a[0].length);
    }
    const nm = h[2].toLowerCase();
    if (h[1] === '<' && (nm === 'script' || nm === 'style') && !/\/>$/.test(t)) {
      const end = text.toLowerCase().indexOf('</' + nm, last);
      if (end > last) { push('', text.slice(last, end)); last = end; tagRe.lastIndex = end; }
    }
  }
  push('', text.slice(last));
  const lines = []; let cur = '';
  for (const [c, t] of segs) {
    const parts = t.split(/\r?\n/);
    parts.forEach((p, i) => {
      if (i > 0) { lines.push(cur); cur = ''; }
      if (p) cur += c ? `<span class="${c}">${htmlEsc(p)}</span>` : htmlEsc(p);
    });
  }
  lines.push(cur);
  return lines;
}
// عرض المصدر: نجلب النص الخام بجلسة المتصفح ونعرضه في صفحة بأرقام أسطر
const srcPages = new Map(); let srcSeq = 0;
const htmlEsc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function viewSource(contents, win) {
  const u = contents.getURL();
  if (!win || !/^https?:/i.test(u)) return;
  let text = '';
  try {
    const r = await contents.session.fetch(u, { headers: { 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8' } });
    text = await r.text();
  } catch (e) { text = '/* ' + (e && e.message || e) + ' */'; }
  if (text.length > 6 * 1024 * 1024) text = text.slice(0, 6 * 1024 * 1024) + '\n… (truncated)';
  const body = highlightSource(text).map((l) => `<span class="l">${l || ' '}</span>`).join('');
  const html = `<!doctype html><html dir="ltr" data-th="${settings.theme === 'dark' ? 'dark' : settings.theme === 'light' ? 'light' : ''}"><head><meta charset="utf-8"><title>view-source:${htmlEsc(u)}</title><style>
:root{color-scheme:light dark;--bg:#fff;--fg:#202124;--gut:#f1f3f4;--gn:#80868b;--tag:#881280;--an:#994500;--av:#1a1aa6;--cm:#236e25;--dt:#808080}
@media (prefers-color-scheme:dark){:root:not([data-th=light]){--bg:#1c1c1c;--fg:#d4d4d4;--gut:#262626;--gn:#858585;--tag:#5db0d7;--an:#9bbbdc;--av:#f29766;--cm:#6a9955;--dt:#8b8b8b}}
:root[data-th=dark]{--bg:#1c1c1c;--fg:#d4d4d4;--gut:#262626;--gn:#858585;--tag:#5db0d7;--an:#9bbbdc;--av:#f29766;--cm:#6a9955;--dt:#8b8b8b;color-scheme:dark}:root[data-th=light]{color-scheme:light}
html,body{margin:0;background:var(--bg);color:var(--fg)}
body{font:13px/1.5 Consolas,'Cascadia Mono','DejaVu Sans Mono',Menlo,monospace}
.top{padding:4px 12px;font:12px system-ui,sans-serif;color:var(--gn);display:flex;gap:10px;align-items:center;border-bottom:1px solid #8883}
.top label{cursor:pointer;user-select:none} .top b{font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
pre{margin:0;padding:0;counter-reset:n;white-space:pre;tab-size:4;min-height:calc(100vh - 28px);font:inherit}
pre.wrap{white-space:pre-wrap;word-break:break-all}
.l{display:block;counter-increment:n;padding-left:58px;position:relative;min-height:1.5em}
.l::before{content:counter(n);position:absolute;left:0;top:0;bottom:0;width:40px;padding-right:8px;text-align:right;color:var(--gn);background:var(--gut);user-select:none;font-size:11px;line-height:1.5em;box-sizing:content-box}
.t{color:var(--tag)} .a{color:var(--an)} .v{color:var(--av)} .c{color:var(--cm)} .d{color:var(--dt)}
</style></head><body><div class="top"><label><input type="checkbox" onchange="document.querySelector('pre').classList.toggle('wrap',this.checked)"> Line wrap</label><b>view-source:${htmlEsc(u)}</b></div><pre>${body}</pre></body></html>`;
  const id = 's' + (++srcSeq) + '-' + crypto.randomBytes(4).toString('hex');
  srcPages.set(id, html);
  if (srcPages.size > 15) srcPages.delete(srcPages.keys().next().value);
  win.webContents.send('open-url', 'safar-source://view/' + id);
}
function showQr(url, win) { if (win && /^https?:/i.test(url || '')) win.webContents.send('show-qr', url); }
async function savePageAs(contents, win) {
  try {
    const l = L[settings.language] || L.ar;
    const title = String(contents.getTitle() || 'page').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || 'page';
    const r = await dialog.showSaveDialog(win || undefined, { title: l.saved, defaultPath: path.join(app.getPath('downloads'), title + '.html'),
      filters: [{ name: 'HTML', extensions: ['html', 'htm'] }, { name: 'MHTML', extensions: ['mhtml'] }] });
    if (r.canceled || !r.filePath) return;
    await contents.savePage(r.filePath, /\.mhtml$/i.test(r.filePath) ? 'MHTML' : 'HTMLComplete');
    if (win) win.webContents.send('toast', l.saved + ': ' + path.basename(r.filePath));
  } catch (e) { /* فشل الحفظ */ }
}

const hostOf = (c) => (c.getType() === 'webview' ? BrowserWindow.fromWebContents(c.hostWebContents)
  : BrowserWindow.fromWebContents(c));

function shortcutFor(input) {
  const ctrl = input.control || input.meta;
  const k = (input.key || '').toLowerCase();
  if (ctrl && !input.alt && !input.shift) {
    return ({ t: 'new-tab', w: 'close-tab', l: 'focus-address', r: 'reload', d: 'bookmark', f: 'find',
      h: 'history', ',': 'settings', '=': 'zoom-in', '+': 'zoom-in', '-': 'zoom-out', '0': 'zoom-reset',
      tab: 'next-tab', p: 'print', j: 'downloads', s: 'save-page', u: 'view-source' })[k] || null;
  }
  if (ctrl && input.shift && !input.alt) {
    return ({ b: 'toggle-bookmarks-bar', n: 'new-private', t: 'reopen-tab', s: 'screenshot', tab: 'prev-tab', delete: 'clear-data' })[k] || null;
  }
  if (input.alt && !ctrl) {
    return ({ arrowleft: 'back', arrowright: 'forward', home: 'home', p: 'pip' })[k] || null;
  }
  if (k === 'escape' && input.shift && !ctrl && !input.alt) return 'task-manager';
  if (k === 'f5') return 'reload';
  if (k === 'f12') return 'devtools';
  if (k === 'f11') return 'fullscreen';
  if (k === 'escape') return 'escape';
  return null;
}

app.on('web-contents-created', (e, contents) => {
  contents.on('before-input-event', (ev, input) => {
    if (!(contents.getType() === 'webview' || chromeIds.has(contents.id))) return;
    if (input.type !== 'keyDown') return;
    const a = shortcutFor(input);
    if (!a) return;
    if (a !== 'escape') ev.preventDefault();
    const win = hostOf(contents);
    if (a === 'fullscreen') { if (!input.isAutoRepeat) setFull(win); return; }
    if ((a === 'save-page' || a === 'view-source') && contents.getType() === 'webview') { if (a === 'save-page') savePageAs(contents, win); else viewSource(contents, win); return; }
    if (a === 'save-page' || a === 'view-source') return;
    if (win) win.webContents.send('shortcut', a);
  });

  if (contents.getType() !== 'webview') return;

  contents.setWebRTCIPHandlingPolicy(settings.protectWebRTC ? 'disable_non_proxied_udp' : 'default');
  if (compat) compat.hookTab(contents);

  // الروابط العادية → تبويب جديد. نوافذ window.open المنبثقة (مثل تسجيل الدخول بحساب خارجي)
  // تُفتح كنافذة حقيقية كي يعمل window.opener وتمرير النتيجة للصفحة الأصلية.
  contents.setWindowOpenHandler(({ url, disposition }) => {
    const win = hostOf(contents);
    if (disposition === 'new-window') {
      return { action: 'allow', overrideBrowserWindowOptions: {
        width: 520, height: 720, autoHideMenuBar: true, title: 'Safar',
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
      } };
    }
    if (win && /^https?:/i.test(url)) win.webContents.send(disposition === 'background-tab' ? 'open-url-bg' : 'open-url', url);   // النقر بالعجلة أو Ctrl+نقر: تبويب في الخلفية
    return { action: 'deny' };
  });

  // وكيل المستخدم على مستوى الصفحة: Firefox فقط عند صفحة تسجيل الدخول في Google (إن فُعّل الوضع البديل)
  const applyPersona = (u) => {
    try {
      const want = settings.googleMode === 'firefox' && new URL(u).hostname === 'accounts.google.com' ? FIREFOX_UA : CLEAN_UA;
      if (contents.getUserAgent() !== want) contents.setUserAgent(want);
    } catch { /* تجاهل */ }
  };
  contents.on('did-redirect-navigation', (ev, url, inPlace, isMain) => { if (ev.isMainFrame ?? isMain) applyPersona(ev.url ?? url); });
  contents.on('did-start-navigation', (ev, url, inPlace, isMain) => {
    const main = ev.isMainFrame ?? isMain;
    if (main) applyPersona(ev.url ?? url);
    const same = ev.isSameDocument ?? inPlace;
    if (main && !same) { blocked.set(contents.id, 0); pushBlocked(contents.id); mediaDl.reset(contents.id); permCancelFor(contents.id); }
    if (main) notifyMedia(contents.id, ev.url ?? url);
  });
  contents.on('did-navigate', (ev, url) => notifyMedia(contents.id, (ev && ev.url) || url));
  contents.on('did-navigate-in-page', (ev, url, isMain) => { if ((ev && ev.isMainFrame) ?? isMain) notifyMedia(contents.id, (ev && ev.url) || url); });
  contents.on('destroyed', () => { permCancelFor(contents.id); safeHits.delete(contents.id); certErrs.delete(contents.id); blocked.delete(contents.id); mediaDl.reset(contents.id); });
  contents.on('audio-state-changed', (ev) => {   // أيقونة الصوت على التبويب
    const win = hostOf(contents);
    if (win && !win.isDestroyed()) win.webContents.send('tab-audio', { id: contents.id, audible: !!(ev && ev.audible) });
  });

  contents.on('context-menu', (ev, p) => {
    const l = L[settings.language] || L.ar;
    const win = hostOf(contents);
    const tpl = [];
    const idmUrl = p.linkURL || (['video', 'audio', 'image'].includes(p.mediaType) ? p.srcURL : '');
    if (settings.idmLite && /^https?:/i.test(idmUrl || '') && idmExe()) tpl.push({ label: l.idm, click: () => sendToIdm(idmUrl, { referer: contents.getURL(), session: contents.session }) }, { type: 'separator' });
    if (p.mediaType === 'video') tpl.push({ label: l.pip, accelerator: 'Alt+P', click: () => pipToggle(contents).then((r) => { if (r !== 'ok' && r !== 'closed' && win) win.webContents.send('pip-result', r); }) });
    if (p.mediaType === 'video' || p.mediaType === 'audio') tpl.push({ label: l.mediaDl, click: () => win && win.webContents.send('media-open', { id: contents.id }) }, { type: 'separator' });
    if (p.linkURL) {
      tpl.push(
        { label: l.openTab, click: () => win && win.webContents.send('open-url', p.linkURL) },
        { label: l.openSplit, click: () => win && win.webContents.send('open-split', p.linkURL) },
        { label: l.copyLink, click: () => clipboard.writeText(p.linkURL) },
        { type: 'separator' });
    }
    if (p.mediaType === 'image' && p.srcURL) {
      tpl.push(
        { label: l.copyImg, click: () => contents.copyImageAt(p.x, p.y) },
        { label: l.openImg, click: () => win && /^https?:/i.test(p.srcURL) && win.webContents.send('open-url', p.srcURL) },
        { label: l.saveImage, click: () => contents.downloadURL(p.srcURL) },
        { label: l.copyImage, click: () => clipboard.writeText(p.srcURL) },
        { type: 'separator' });
    }
    const badWord = p.isEditable && settings.spellcheck ? spellHit.get(contents.id) : null;
    if (badWord) {
      let sg = []; try { sg = spell.suggest(badWord, spellLangs()); } catch { /* تجاهل */ }
      if (sg.length) for (const x of sg.slice(0, 5)) tpl.push({ label: x, click: () => contents.send('spell:replace', x) });
      else tpl.push({ label: l.noSugg, enabled: false });
      tpl.push({ label: l.addDict.replace('{w}', badWord.length > 20 ? badWord.slice(0, 20) + '…' : badWord), click: () => { spell.addWord(badWord); spellReset(); } }, { type: 'separator' });
    }
    const edit = editItems(l, p);
    if (edit.length) tpl.push(...edit);
    if (!p.isEditable && p.selectionText) {
      const q = p.selectionText.trim().slice(0, 80);
      const eng = ENGINE_URLS[settings.searchEngine] || ENGINE_URLS.duckduckgo;
      tpl.push({ type: 'separator' }, { label: l.search.replace('{q}', q.length > 28 ? q.slice(0, 28) + '…' : q),
        click: () => win && win.webContents.send('open-url', eng.replace('%s', encodeURIComponent(q))) });
    }
    if (!p.isEditable && !p.selectionText) {
      const nh = contents.navigationHistory;
      tpl.push(
        { label: l.back, enabled: nh.canGoBack(), click: () => nh.goBack() },
        { label: l.forward, enabled: nh.canGoForward(), click: () => nh.goForward() },
        { label: l.reload, click: () => contents.reload() },
        { label: l.print, click: () => contents.print() },
        { type: 'separator' },
        { label: l.saveAs, accelerator: 'CmdOrCtrl+S', click: () => savePageAs(contents, win) },
        { label: l.viewSource, accelerator: 'CmdOrCtrl+U', click: () => viewSource(contents, win) },
        { label: l.qrPage, click: () => showQr(contents.getURL(), win) },
        { label: l.shot, accelerator: 'CmdOrCtrl+Shift+S', click: () => win && win.webContents.send('shortcut', 'screenshot') },
        { label: l.mediaDl, click: () => win && win.webContents.send('media-open', { id: contents.id }) });
    }
    if (p.linkURL && /^https?:/i.test(p.linkURL)) tpl.push({ label: l.qrLink, click: () => showQr(p.linkURL, win) });
    const extItems = compat ? compat.menuTemplate(p, contents) : [];
    if (extItems.length) tpl.push({ type: 'separator' }, ...extItems);
    tpl.push({ type: 'separator' }, { label: l.inspect, click: () => contents.inspectElement(p.x, p.y) });
    Menu.buildFromTemplate(tpl).popup({ window: win || undefined });
  });
});

/* ───────────── النوافذ ───────────── */
/* ───────────── تذكّر حجم النافذة وموضعها (تكبير/شاشة كاملة) ───────────── */
function savedWinState() {
  const st = readJSON(FILES.window, null);
  const b = st && st.bounds;
  if (!b || ![b.x, b.y, b.width, b.height].every(Number.isFinite)) return null;
  // يجب أن يقع جزء ظاهر من النافذة على إحدى الشاشات الحالية (قد تكون الشاشة التي أُغلقت عليها فُصلت)
  const visible = screen.getAllDisplays().some((d) => {
    const w = d.workArea;
    return Math.min(b.x + b.width, w.x + w.width) - Math.max(b.x, w.x) >= 120 && Math.min(b.y + b.height, w.y + w.height) - Math.max(b.y, w.y) >= 80;
  });
  if (!visible) return { maximized: !!st.maximized, fullscreen: !!st.fullscreen };
  return { bounds: { x: Math.round(b.x), y: Math.round(b.y), width: Math.max(760, Math.round(b.width)), height: Math.max(480, Math.round(b.height)) },
    maximized: !!st.maximized, fullscreen: !!st.fullscreen };
}

function createWindow(isPrivate = false) {
  const others = BrowserWindow.getAllWindows().filter((w) => chromeIds.has(w.webContents.id)).length;
  const st = isPrivate ? null : savedWinState();
  const bounds = st && st.bounds ? { ...st.bounds } : {};
  if (others && bounds.x !== undefined) { bounds.x += 30 * others; bounds.y += 30 * others; }   // نافذة إضافية: إزاحة خفيفة
  const win = new BrowserWindow({
    width: 1280, height: 820, ...bounds, minWidth: 760, minHeight: 480, show: false,
    backgroundColor: isPrivate ? '#120d1f' : '#0a111a',
    title: 'Safar',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#e6ebf1', symbolColor: '#13202d', height: 42 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webviewTag: true, spellcheck: true
    }
  });

  chromeIds.add(win.webContents.id);
  win.__safarPrivate = !!isPrivate;
  const chromeWcId = win.webContents.id;
  win.on('closed', () => {
    chromeIds.delete(chromeWcId);
    const left = BrowserWindow.getAllWindows().some((w) => !w.isDestroyed() && chromeIds.has(w.webContents.id));
    if (left) return;
    // آخر نافذة أُغلقت: النوافذ المساعدة المخفية (مستندات الإضافات الخفية، نوافذها المنبثقة) لا يجب أن تُبقي سفر يعمل
    for (const w of BrowserWindow.getAllWindows()) { try { if (!w.isDestroyed()) w.destroy(); } catch { /* تجاهل */ } }
  });
  win.webContents.on('context-menu', (ev, p) => {
    const items = editItems(L[settings.language] || L.ar, p);
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });

  win.webContents.on('will-attach-webview', (ev, prefs, params) => {
    delete prefs.preloadURL;
    prefs.preload = path.join(__dirname, 'webview-preload.js');   // مسار ثابت من التطبيق، لا من الصفحة
    prefs.nodeIntegration = false; prefs.contextIsolation = true;
    prefs.sandbox = true; prefs.webSecurity = true; prefs.allowRunningInsecureContent = false;
    prefs.spellcheck = false;   // التسطير والتصحيح يتولاهما المصحح المحلي في webview-preload.js
    const part = params.partition || '';
    if (part !== 'persist:safar' && !part.startsWith('safar-private-')) params.partition = 'persist:safar';
    if (params.src && !/^(https?:|file:|about:blank|safar-source:)/i.test(params.src)) ev.preventDefault();
    // تبويب معلّق يعود: نستعيد سجل تنقّله كاملًا (رجوع/تقدّم وموضع التمرير) بدل تحميل الصفحة وحدها
    const rm = /^about:blank#safar-restore-([0-9a-f]{16})$/.exec(params.src || '');
    if (rm && histStash.has(rm[1])) { params.src = ''; (win.__rq = win.__rq || []).push(rm[1]); }
  });
  win.webContents.on('did-attach-webview', (ev, g) => {
    const tok = win.__rq && win.__rq.shift(); if (!tok) return;
    const h = histStash.get(tok); histStash.delete(tok);
    if (h) g.navigationHistory.restore(h).catch(() => { if (h.entries[h.index]) g.loadURL(h.entries[h.index].url).catch(() => {}); });
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (ev) => ev.preventDefault());

  win.loadFile(path.join(__dirname, 'src', 'index.html'), {
    query: { private: isPrivate ? '1' : '0', pid: crypto.randomBytes(6).toString('hex') }
  });
  win.once('ready-to-show', () => {
    if (st && !others) { if (st.fullscreen) win.setFullScreen(true); else if (st.maximized) win.maximize(); }
    win.show();
  });
  win.on('enter-full-screen', () => win.webContents.send('fullscreen-changed', true));
  win.on('leave-full-screen', () => win.webContents.send('fullscreen-changed', false));
  if (!isPrivate) {
    let t = null;
    const save = () => {
      if (win.isDestroyed() || win.isMinimized()) return;
      try { writeJSON(FILES.window, { bounds: win.getNormalBounds(), maximized: win.isMaximized(), fullscreen: win.isFullScreen() }); } catch { /* تجاهل */ }
    };
    const soon = () => { clearTimeout(t); t = setTimeout(save, 500); };
    for (const ev of ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, soon);
    win.on('close', () => { clearTimeout(t); save(); });
  }
  return win;
}

/* ───────────── IPC ───────────── */
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => fn(e, ...a));

// المصحح الإملائي (محلي بالكامل): الصفحات تسأل عن الكلمات الخاطئة عبر هذه القناة
spell.initUser(path.join(dir, 'userdict.json'));
const spellLangs = () => (Array.isArray(settings.spellLangs) ? settings.spellLangs : ['ar', 'en']).filter((l) => l === 'ar' || spell.LATIN.includes(l));
ipcMain.handle('spell:check', (e, words) => {
  if (!settings.spellcheck) return null;
  if (!Array.isArray(words)) return [];
  try { return spell.check(words.slice(0, 400).map((w) => String(w).slice(0, 64)), spellLangs()); } catch { return []; }
});
const spellReset = () => { for (const c of webContents.getAllWebContents()) if (!c.isDestroyed() && c.getType() === 'webview') c.send('spell:reset'); };
const spellHit = new Map();   // معرّف صفحة -> الكلمة الخاطئة تحت المؤشر
ipcMain.on('spell:hit', (e, w) => { spellHit.set(e.sender.id, typeof w === 'string' ? w : null); e.returnValue = true; });
handle('spell:list', () => spell.userList());
handle('spell:remove', (e, w) => { spell.removeWord(String(w)); spellReset(); return spell.userList(); });
handle('spell:clear', () => { spell.clearWords(); spellReset(); return []; });

handle('settings:get', () => settings);
const PW_KEYS = ['pwMethod', 'pwLockMinutes', 'pwFillAuth'];
handle('settings:set', (e, patch) => {
  if (patch && PW_KEYS.some((k) => k in patch)) {
    // تغيير إعدادات الحماية يتطلب أن تكون كلمات السر مفتوحة، ولا يُسمح بـ «كلمة رئيسية فقط» قبل إنشائها
    patch = { ...patch };
    if (!pwUnlocked()) for (const k of PW_KEYS) delete patch[k];
    if (patch.pwMethod === 'master' && !readJSON(FILES.pwlock, null)) delete patch.pwMethod;
    if (patch.pwMethod && !['auto', 'master'].includes(patch.pwMethod)) delete patch.pwMethod;
    if ('pwLockMinutes' in patch) patch.pwLockMinutes = [1, 5, 15, 30].includes(Number(patch.pwLockMinutes)) ? Number(patch.pwLockMinutes) : 5;
  }
  for (const k of Object.keys(patch || {})) if (k in DEFAULTS) settings[k] = patch[k];
  settings.perm = { ...DEFAULTS.perm, ...(settings.perm || {}) };
  settings.permDefault = { ...DEFAULTS.permDefault, ...(settings.permDefault || {}) };
  writeJSON(FILES.settings, settings);
  if (patch && 'fastStart' in patch) applyFastStart();
  if (patch && 'idmLite' in patch) idmLiteApply(!!patch.idmLite).catch(() => {});
  if (patch && 'autoUpdate' in patch) updSchedule(true);
  if (patch && 'safeBrowsing' in patch) safeSchedule(true);
  if (patch && ('spellcheck' in patch || 'spellLangs' in patch)) spellReset();
  for (const wc of webContents.getAllWebContents()) {
    if (wc.getType() === 'webview') {
      wc.setWebRTCIPHandlingPolicy(settings.protectWebRTC ? 'disable_non_proxied_udp' : 'default');
    }
  }
  for (const w of BrowserWindow.getAllWindows()) if (w.webContents !== e.sender) w.webContents.send('settings-changed', settings);
  return settings;
});

// المفضلة
handle('bm:get', () => readJSON(FILES.bookmarks, []));
function bmSave(list) {
  const next = Array.isArray(list) ? list : [];
  const prev = readJSON(FILES.bookmarks, []);
  const pm = new Map(prev.map((b) => [b.id, b]));
  const now = Date.now();
  const strip = (b) => JSON.stringify({ id: b.id, title: b.title, url: b.url, type: b.type, parent: b.parent });
  for (const b of next) {
    const old = pm.get(b.id);
    b.u = old && strip(old) === strip(b) ? (old.u || now) : now;
  }
  writeJSON(FILES.bookmarks, next);
  return true;
}
handle('bm:set', (e, list) => bmSave(list));
// تنسيق Chrome (Netscape HTML) والـ JSON الخاص بنا، مع المجلدات
const escHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function bmToHtml(list) {
  const kids = (pid) => list.filter((b) => (b.parent || 'bar') === pid);
  const walk = (pid, ind) => kids(pid).map((b) => b.type === 'folder'
    ? `${ind}<DT><H3>${escHtml(b.title)}</H3>\n${ind}<DL><p>\n${walk(b.id, ind + '    ')}${ind}</DL><p>\n`
    : `${ind}<DT><A HREF="${escHtml(b.url)}">${escHtml(b.title)}</A>\n`).join('');
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n`
    + `    <DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>\n    <DL><p>\n${walk('bar', '        ')}    </DL><p>\n`
    + `    <DT><H3>Other bookmarks</H3>\n    <DL><p>\n${walk('other', '        ')}    </DL><p>\n</DL><p>\n`;
}
function bmFromHtml(html) {
  const out = []; const stack = []; let pendingFolder = null;
  const un = (v) => String(v).replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const re = /<DT><H3([^>]*)>([\s\S]*?)<\/H3>|<DT><A\s+([^>]*)>([\s\S]*?)<\/A>|<DL>|<\/DL>/gi;
  let m;
  while ((m = re.exec(html))) {
    const t0 = m[0].toUpperCase();
    if (m[0].toUpperCase().startsWith('<DT><H3')) {
      const title = un(m[2]).trim();
      const attrs = m[1] || '';
      const top = stack.length === 0 || (stack.length === 1 && stack[0].top);
      if (/PERSONAL_TOOLBAR_FOLDER/i.test(attrs)) pendingFolder = { top: true, id: 'bar' };
      else if (stack.length === 1 && stack[0].root && /other|أخرى/i.test(title) && !/PERSONAL/i.test(attrs)) pendingFolder = { top: true, id: 'other' };
      else pendingFolder = { id: crypto.randomUUID(), title };
      void top;
    } else if (t0 === '<DL>') {
      if (pendingFolder) { stack.push(pendingFolder); pendingFolder = null; } else stack.push({ root: true, id: 'bar' });
    } else if (t0 === '</DL>') {
      stack.pop();
    } else if (m[3] !== undefined) {
      const h = /HREF="([^"]*)"/i.exec(m[3]);
      const url = h ? un(h[1]) : '';
      if (/^https?:\/\//i.test(url)) out.push({ id: crypto.randomUUID(), title: un(m[4]).trim().slice(0, 200) || url, url, parent: (stack[stack.length - 1] || { id: 'bar' }).id });
    }
    if (pendingFolder && !pendingFolder.top && !out.some((o) => o.id === pendingFolder.id)) {
      out.push({ id: pendingFolder.id, title: pendingFolder.title.slice(0, 200), type: 'folder', parent: (stack[stack.length - 1] || { id: 'bar' }).id });
    }
  }
  return out;
}
const bmClean = (b) => ({ id: String(b.id), title: String(b.title || b.url || '').slice(0, 200), ...(b.type === 'folder' ? { type: 'folder' } : { url: String(b.url) }), ...(b.parent && b.parent !== 'bar' ? { parent: String(b.parent) } : {}) });
const bmValid = (b) => b && b.id && (b.type === 'folder' || /^https?:\/\//i.test(b.url));
handle('bm:export', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: 'safar-bookmarks.html', filters: [{ name: 'HTML (Chrome)', extensions: ['html'] }, { name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return false;
  const list = readJSON(FILES.bookmarks, []);
  fs.writeFileSync(r.filePath, /\.json$/i.test(r.filePath) ? JSON.stringify(list, null, 2) : bmToHtml(list));
  return true;
});
handle('bm:import', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Bookmarks', extensions: ['html', 'htm', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const txt = fs.readFileSync(r.filePaths[0], 'utf8');
    if (/\.html?$/i.test(r.filePaths[0])) return bmFromHtml(txt);
    const data = JSON.parse(txt);
    if (!Array.isArray(data)) return null;
    const idm = new Map(data.filter((b) => b && b.type === 'folder' && b.id).map((b) => [String(b.id), crypto.randomUUID()]));
    return data.filter((b) => bmValid({ ...b, id: b && (b.id || 'x') })).map((b) => {
      const c = bmClean({ ...b, id: crypto.randomUUID() });
      if (b.type === 'folder') c.id = idm.get(String(b.id)) || c.id;
      if (b.parent && b.parent !== 'bar') { if (b.parent === 'other') c.parent = 'other'; else if (idm.has(String(b.parent))) c.parent = idm.get(String(b.parent)); else delete c.parent; }
      return c;
    });
  } catch { return null; }
});

// السجل
let history = readJSON(FILES.history, []);
let histTimer = null;
const flushHistory = () => { clearTimeout(histTimer); histTimer = setTimeout(() => writeJSON(FILES.history, history), 800); };
handle('hist:get', () => history.slice(0, 500));
function histAdd(h) {
  if (!h || !/^https?:\/\//i.test(h.url)) return false;
  const title = String(h.title || '').slice(0, 300);
  if (history[0] && history[0].url === h.url) { if (title) history[0].title = title; history[0].t = Date.now(); }
  else history.unshift({ id: crypto.randomUUID(), url: h.url, title, t: Date.now() });
  if (history.length > 3000) history.length = 3000;
  flushHistory();
  if (compat && history[0] && history[0].url === h.url) compat.fan('history.onVisited', [{ id: history[0].id, url: history[0].url, title: history[0].title || '', lastVisitTime: history[0].t, visitCount: 1, typedCount: 0 }], 'history');
  return true;
}
handle('hist:add', (e, h) => histAdd(h));
handle('hist:remove', (e, id) => { history = history.filter((x) => x.id !== id); flushHistory(); return true; });
handle('hist:clear', () => { history = []; writeJSON(FILES.history, history); return true; });

// كلمات السر — مشفّرة عبر نظام التشغيل (DPAPI على ويندوز)
const pwOk = () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } };
function pwLoad() {
  if (!pwOk() || !fs.existsSync(FILES.passwords)) return [];
  try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(FILES.passwords))); } catch { return []; }
}
function pwStore(list) { fs.writeFileSync(FILES.passwords, safeStorage.encryptString(JSON.stringify(list))); }
const hostFromSite = (v) => {
  const x = String(v || '').trim().toLowerCase();
  try { return new URL(/^https?:\/\//.test(x) ? x : 'https://' + x).hostname.replace(/^www\./, ''); } catch { return x; }
};
const hostMatches = (entrySite, host) => {
  const a = hostFromSite(entrySite); const b = String(host || '').replace(/^www\./, '').toLowerCase();
  return !!a && !!b && (a === b || b.endsWith('.' + a) || a.endsWith('.' + b));
};
/* ───────────── حماية كلمات السر: Windows Hello أو كلمة مرور رئيسية ───────────── */
let unlockedUntil = 0;
const pwLimiter = pwlock.limiter();
let helloCache = { v: null, t: 0 };
const pwUnlocked = () => Date.now() < unlockedUntil;
const pwTouch = () => { unlockedUntil = Date.now() + (settings.pwLockMinutes || 5) * 60000; };
async function helloAvail() {
  if (helloCache.v && Date.now() - helloCache.t < 5 * 60000) return helloCache.v;
  const v = await hello.availability();
  helloCache = { v, t: Date.now() };
  return v;
}
async function pwStatus() {
  const helloOk = (await helloAvail()) === 'Available';
  const hasMaster = !!readJSON(FILES.pwlock, null);
  const method = settings.pwMethod === 'master' ? 'master' : (helloOk ? 'hello' : 'master');
  return { method, helloAvailable: helloOk, hasMaster, unlocked: pwUnlocked(), needsSetup: method === 'master' && !hasMaster,
    pref: settings.pwMethod, lockMinutes: settings.pwLockMinutes, fillAuth: !!settings.pwFillAuth, windows: process.platform === 'win32' };
}
handle('pw:status', () => pwStatus());
handle('pw:lock', () => { unlockedUntil = 0; return true; });
handle('pw:unlock', async (e, o = {}) => {
  const st = await pwStatus();
  if (o.via === 'hello') {
    if (st.method !== 'hello') return { ok: false, error: 'method' };
    const r = await hello.verify(settings.language === 'ar' ? 'سفر: تحقق من هويتك لعرض كلمات السر' : 'Safar: verify your identity to view passwords');
    if (r === 'Verified') { pwTouch(); return { ok: true }; }
    return { ok: false, error: r };
  }
  const rec = readJSON(FILES.pwlock, null);
  if (!rec) return { ok: false, error: 'nomaster' };
  const w = pwLimiter.wait();
  if (w > 0) return { ok: false, error: 'wait', wait: w };
  if (pwlock.verify(String(o.password || ''), rec)) { pwLimiter.ok(); pwTouch(); return { ok: true }; }
  pwLimiter.fail();
  return { ok: false, error: 'wrong', wait: pwLimiter.wait() };
});
handle('pw:setMaster', async (e, o = {}) => {
  const pass = String(o.password || '');
  if (pass.length < 8) return { ok: false, error: 'short' };
  const rec = readJSON(FILES.pwlock, null);
  if (rec) {
    const w = pwLimiter.wait(); if (w > 0) return { ok: false, error: 'wait', wait: w };
    if (!pwlock.verify(String(o.current || ''), rec)) { pwLimiter.fail(); return { ok: false, error: 'wrong' }; }
    pwLimiter.ok();
  } else if (!pwUnlocked() && (await pwStatus()).method !== 'master') return { ok: false, error: 'locked' };
  writeJSON(FILES.pwlock, pwlock.make(pass));
  pwTouch();
  return { ok: true };
});

handle('pw:available', () => pwOk());
handle('pw:list', () => { if (!pwUnlocked()) return null; pwTouch(); return pwLoad().map(({ id, site, user }) => ({ id, site, user })); });
handle('pw:get', (e, id, purpose) => {
  const free = purpose === 'fill' && !settings.pwFillAuth;
  if (!free) { if (!pwUnlocked()) return null; pwTouch(); }
  return (pwLoad().find((x) => x.id === id) || {}).password || '';
});
handle('pw:match', (e, host) => pwLoad().filter((x) => hostMatches(x.site, host)).map(({ id, site, user }) => ({ id, site, user })));
handle('pw:check', (e, { site, user, password }) => {
  if (!pwOk()) return { status: 'none' };
  const found = pwLoad().find((x) => hostMatches(x.site, site) && String(x.user).toLowerCase() === String(user || '').toLowerCase());
  if (!found) return { status: 'new' };
  return found.password === password ? { status: 'same', id: found.id } : { status: 'update', id: found.id };
});
handle('pw:save', (e, entry) => {
  if (!pwOk() || !entry) return false;
  if (entry.id && !entry.silent && !pwUnlocked()) return false;   // تعديل سجل موجود يتطلب فتح الحماية (إلا التحديث بعد تسجيل دخول فعلي)
  const list = pwLoad();
  const rec = { id: entry.id || crypto.randomUUID(), site: String(entry.site || '').slice(0, 300),
    user: String(entry.user || '').slice(0, 300), password: String(entry.password || '').slice(0, 1000), u: Date.now() };
  const i = list.findIndex((x) => x.id === rec.id);
  if (i >= 0) list[i] = rec; else list.push(rec);
  pwStore(list);
  return true;
});
handle('pw:delete', (e, id) => {
  if (!pwOk() || !pwUnlocked()) return false;
  pwTouch();
  pwStore(pwLoad().filter((x) => x.id !== id));
  return true;
});

/* ───────────── الاستيراد من متصفح آخر ───────────── */
const importer = require('./importer');
function pwMerge(items) {
  const list = pwLoad(); let n = 0;
  const key = (x) => hostFromSite(x.site) + '|' + String(x.user || '').toLowerCase();
  const have = new Map(list.map((x) => [key(x), x]));
  for (const it of items) {
    const rec = { site: String(it.site || '').slice(0, 300), user: String(it.user || '').slice(0, 300), password: String(it.password || '').slice(0, 1000) };
    if (!rec.site || !rec.password) continue;
    const old = have.get(key(rec));
    if (old) { if (old.password !== rec.password) { old.password = rec.password; old.u = Date.now(); n++; } continue; }
    const r = { id: crypto.randomUUID(), ...rec, u: Date.now() }; list.push(r); have.set(key(r), r); n++;
  }
  if (n) pwStore(list);
  return n;
}
handle('import:detect', () => { try { return importer.detect(); } catch { return []; } });
handle('import:run', async (e, o = {}) => {
  const res = {};
  const bid = String(o.browser || ''); const pdir = String(o.profile || '');
  try {
    if (o.bm) res.bookmarks = importer.bookmarks(bid, pdir, { barHasItems: readJSON(FILES.bookmarks, []).some((b) => (b.parent || 'bar') === 'bar') });
    if (o.hist) {
      const inc = importer.history(bid, pdir);
      const seen = new Set(history.map((h) => h.url)); let n = 0;
      for (const h of inc) if (!seen.has(h.url)) { seen.add(h.url); history.push({ id: crypto.randomUUID(), url: h.url, title: h.title, t: h.t }); n++; }
      history.sort((a, b) => b.t - a.t); if (history.length > 3000) history.length = 3000;
      writeJSON(FILES.history, history); res.history = n;
    }
    if (o.pw) {
      if (!pwOk() || !pwUnlocked()) res.pwLocked = true;
      else { const r = await importer.passwords(bid, pdir); pwTouch(); res.passwords = pwMerge(r.list); res.pwSkipped = r.locked; }
    }
  } catch (err) { res.error = String((err && err.message) || err).slice(0, 120); }
  return res;
});
handle('pw:importCsv', async (e) => {
  if (!pwOk() || !pwUnlocked()) return { error: 'locked' };
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  try {
    const items = importer.parseCsv(fs.readFileSync(r.filePaths[0], 'utf8'));
    pwTouch();
    return { passwords: pwMerge(items), found: items.length };
  } catch { return { error: 'read' }; }
});

// مسح البيانات
async function clearAll(opts = { history: true, cookies: true, cache: true }) {
  const ses = session.fromPartition('persist:safar');
  if (opts.cookies) await ses.clearStorageData();
  if (opts.cache) { await ses.clearCache(); await ses.clearCodeCaches({}); }
  if (opts.history) { history = []; writeJSON(FILES.history, history); downloads = downloads.filter((x) => x.state === 'progress'); dlSave(); }
}
handle('data:clear', async (e, opts) => { await clearAll(opts); return true; });

// الجلسة
handle('session:get', () => readJSON(FILES.session, []));
handle('session:save', (e, urls) => {
  const ok = (u) => typeof u === 'string' && /^(https?|file):\/\//i.test(u) && u.length < 8192;
  const clean = (Array.isArray(urls) ? urls : []).map((x) => (typeof x === 'string' ? x : x && ok(x.url) ? { url: x.url, pinned: !!x.pinned } : null))
    .filter((x) => x && ok(typeof x === 'string' ? x : x.url)).slice(0, 40);
  writeJSON(FILES.session, clean);
  return true;
});

handle('https:allow', (e, host) => { httpAllow.add(String(host)); return true; });
handle('win:private', () => { createWindow(true); return true; });
handle('app:gpuInfo', () => {
  let st = {}; try { st = app.getGPUFeatureStatus() || {}; } catch { /* تجاهل */ }
  return { boot: GPU_AT_BOOT, active: GPU_AT_BOOT && /^enabled/.test(String(st.gpu_compositing || '')), video: /^enabled/.test(String(st.video_decode || '')) };
});
/* ───────────── صورة داخل صورة ───────────── */
// يختار الفيديو الذي يعمل الآن (أو الأكبر)، ويبدّل: إن كانت النافذة العائمة مفتوحة تُغلق
const PIP_SCRIPT = `(async () => {
  try {
    if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return 'closed'; }
    const vs = [...document.querySelectorAll('video')].filter((v) => v.readyState > 0 || v.currentSrc);
    if (!vs.length) return 'none';
    const area = (v) => { const r = v.getBoundingClientRect(); return r.width * r.height; };
    const v = vs.filter((x) => !x.paused).sort((a, b) => area(b) - area(a))[0] || vs.sort((a, b) => area(b) - area(a))[0];
    if (v.disablePictureInPicture || !document.pictureInPictureEnabled) return 'blocked';
    await v.requestPictureInPicture();
    return 'ok';
  } catch (e) { return /NotAllowed|Security|disabled/i.test(String(e && e.name) + String(e && e.message)) ? 'blocked' : 'err'; }
})()`;
async function pipToggle(wc) {
  if (!wc || wc.isDestroyed()) return 'none';
  const frames = [wc.mainFrame, ...wc.mainFrame.framesInSubtree.filter((f) => f !== wc.mainFrame)];
  let best = 'none';
  for (const f of frames) {
    let r = 'none';
    try { r = await Promise.race([f.executeJavaScript(PIP_SCRIPT, true), new Promise((res) => setTimeout(() => res('err'), 3000))]); } catch { r = 'err'; }
    if (r === 'ok' || r === 'closed') return r;
    if (r === 'blocked' || (r === 'err' && best === 'none')) best = r;
  }
  return best;
}
handle('pip:toggle', async (e, id) => { const wc = mediaWc(id); return wc && wc.getType() === 'webview' ? pipToggle(wc) : 'none'; });

/* ───────────── لقطة شاشة للصفحة (الجزء الظاهر أو الصفحة كاملة) ───────────── */
const shots = new Map();   // رمز -> { png, host }
const SHOT_MAX = 16384;
// الصفحة كاملة: تمرير الصفحة قطعة قطعة والتقاط كل جزء ثم لصقها فوق بعض (كما تفعل إضافات Chrome)
// العناصر الثابتة (الشريط العلوي اللاصق مثلًا) تُخفى بعد الجزء الأول كي لا تتكرر
const SHOT_PREP = `(() => {
  const d = document.documentElement;
  const st = { x: scrollX, y: scrollY, sb: d.style.scrollBehavior };
  d.style.scrollBehavior = 'auto';
  const fixed = [];
  for (const el of document.querySelectorAll('body *')) {
    const p = getComputedStyle(el).position;
    if (p === 'fixed' || p === 'sticky') fixed.push(el);
    if (fixed.length > 200) break;
  }
  window.__safarShot = { st, fixed, vis: fixed.map((e) => e.style.visibility) };
  return { h: Math.max(d.scrollHeight, document.body ? document.body.scrollHeight : 0), vh: innerHeight, vw: innerWidth };
})()`;
const SHOT_HIDE = `(() => { const s = window.__safarShot; if (s) for (const e of s.fixed) e.style.visibility = 'hidden'; return 1; })()`;
const SHOT_DONE = `(() => { const s = window.__safarShot; if (!s) return 0; s.fixed.forEach((e, i) => { e.style.visibility = s.vis[i]; });
  window.scrollTo(s.st.x, s.st.y); document.documentElement.style.scrollBehavior = s.st.sb; delete window.__safarShot; return 1; })()`;
const nextFrame = (wc) => wc.executeJavaScript('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))))').catch(() => {});
async function captureFull(wc) {
  const cssKey = await wc.insertCSS('html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }').catch(() => null);   // بلا شريط تمرير في كل جزء
  const info = await wc.executeJavaScript(SHOT_PREP);
  try {
    if (!info || !info.vh || info.h <= info.vh + 2) return null;   // لا يوجد ما يُمرَّر: الجزء الظاهر يكفي
    let first = null; let sf = 1; let W = 0; let total = 0; let H = 0; let out = null;
    for (let pos = 0, n = 0; ; n++) {
      const y = Math.min(pos, Math.max(0, (total || info.h) - info.vh));
      await wc.executeJavaScript(`window.scrollTo(0, ${y}); ${n > 0 ? SHOT_HIDE : '1'}`);
      await nextFrame(wc);
      const real = await wc.executeJavaScript('scrollY');
      const img = await wc.capturePage();
      const sz = img.getSize();
      if (!first) {
        first = img; W = sz.width; sf = sz.width / info.vw;
        total = Math.min(info.h, Math.floor(SHOT_MAX / sf));
        H = Math.round(total * sf);
        out = Buffer.alloc(W * H * 4);
      }
      if (sz.width !== W) break;   // تغيّر حجم النافذة أثناء الالتقاط
      const bmp = img.toBitmap();
      const dy = Math.round(real * sf);
      const rows = Math.min(sz.height, H - dy);
      if (rows > 0) bmp.copy(out, dy * W * 4, 0, rows * W * 4);
      if (real + info.vh >= total - 1 || n > 80) break;
      pos = real + info.vh;
    }
    const png = nativeImage.createFromBitmap(out, { width: W, height: H, scaleFactor: 1 }).toPNG();
    return { png, truncated: info.h > total };
  } finally { await wc.executeJavaScript(SHOT_DONE).catch(() => {}); if (cssKey) wc.removeInsertedCSS(cssKey).catch(() => {}); }
}
handle('shot:take', async (e, id, mode) => {
  const wc = mediaWc(id); if (!wc || wc.getType() !== 'webview') return null;
  let png = null; let truncated = false;
  try {
    if (mode === 'full') { const r = await captureFull(wc); if (r) ({ png, truncated } = r); else mode = 'visible'; }
  } catch { png = null; }
  if (!png) { try { png = (await wc.capturePage()).toPNG(); } catch { return null; } mode = mode === 'full' ? 'visible-fallback' : 'visible'; }
  const img = nativeImage.createFromBuffer(png); const sz = img.getSize();
  if (!sz.width || !sz.height) return null;
  for (const k of [...shots.keys()].slice(0, Math.max(0, shots.size - 4))) shots.delete(k);   // آخر خمس لقطات فقط في الذاكرة
  const tok = crypto.randomBytes(8).toString('hex');
  let host = 'page'; try { host = new URL(wc.getURL()).hostname.replace(/^www\./, '') || 'page'; } catch { /* تجاهل */ }
  shots.set(tok, { png, host, priv: wc.session !== mainSes() });
  const thumb = sz.width > 900 ? img.resize({ width: 900 }) : img;
  return { tok, w: sz.width, h: sz.height, truncated, fallback: mode === 'visible-fallback', preview: thumb.toDataURL() };
});
handle('shot:copy', async (e, tok) => {
  const s = shots.get(String(tok)); if (!s) return false;
  try {
    if (typeof clipboard.writeImage === 'function') clipboard.writeImage(nativeImage.createFromBuffer(s.png));
    else await clipboard.write([new ClipboardItem({ 'image/png': new Blob([s.png], { type: 'image/png' }) })]);   // واجهة الحافظة الحديثة في Electron
    return true;
  } catch { return false; }
});
handle('shot:save', (e, tok) => {
  const s = shots.get(String(tok)); if (!s) return null;
  const d = new Date(); const p2 = (n) => String(n).padStart(2, '0');
  const base = `${s.host.replace(/[^\w.-]+/g, '_')} ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}`;
  const dir = app.getPath('downloads'); let f = path.join(dir, base + '.png'); let i = 2;
  while (fs.existsSync(f)) f = path.join(dir, `${base} (${i++}).png`);
  fs.writeFileSync(f, s.png);
  if (!s.priv) {   // لا يُسجَّل شيء من النوافذ الخاصة
    downloads.unshift({ id: crypto.randomUUID(), name: path.basename(f), url: '', path: f, total: s.png.length, received: s.png.length, state: 'completed', t: Date.now() });
    if (downloads.length > 300) downloads.length = 300; dlSave(); dlNotify();
  }
  return { path: f, name: path.basename(f) };
});

// «فتح في نافذة جديدة» من قائمة التبويب
handle('win:newWithUrls', (e, urls) => {
  const ok = (Array.isArray(urls) ? urls : []).filter((u) => typeof u === 'string' && /^(https?|file):\/\//i.test(u) && u.length < 8192).slice(0, 20);
  if (!ok.length) return false;
  startUrls.push(...ok); createWindow(false);
  return true;
});
handle('app:quit', () => { app.quit(); return true; });
handle('app:relaunch', () => { app.relaunch({ args: process.argv.slice(1).filter((a) => a !== '--background') }); app.quit(); return true; });
handle('win:overlay', (e, { color, symbol }) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  try { if (win && win.setTitleBarOverlay) win.setTitleBarOverlay({ color, symbolColor: symbol, height: 42 }); } catch { /* غير مدعوم */ }
  return true;
});
handle('app:version', () => app.getVersion());
handle('win:setFullscreen', (e, on) => { setFull(BrowserWindow.fromWebContents(e.sender), !!on, true); return true; });
handle('win:isFullscreen', (e) => { const w = BrowserWindow.fromWebContents(e.sender); return !!(w && w.isFullScreen()); });
const looksUrl = (x) => /^https?:\/\/\S+$/i.test(x) || /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(:\d+)?([/?#]\S*)?$/u.test(x) || /^localhost(:\d+)?([/?#]\S*)?$/i.test(x);
handle('omni:menu', async (e, o = {}) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const l = L[settings.language] || L.ar;
  let text = '';
  try { text = String(await clipboard.readText() || ''); } catch { /* الحافظة غير متاحة */ }   // الحافظة غير متزامنة في Electron الحديث
  const clip = (text.split(/\r?\n/).find((x) => x.trim()) || '').trim();
  const prev = clip.length > 36 ? clip.slice(0, 36) + '…' : clip;
  const items = [{ role: 'undo', label: l.undo }, { role: 'redo', label: l.redo }, { type: 'separator' },
    { role: 'cut', label: l.cut, enabled: !!o.hasSel }, { role: 'copy', label: l.copy, enabled: !!o.hasSel },
    { role: 'paste', label: l.paste, enabled: !!text }];
  if (clip) items.push({ label: `${looksUrl(clip) ? l.pasteGo : l.pasteSearch} «${prev}»`, click: () => win && win.webContents.send('paste-go', clip) });
  items.push({ role: 'delete', label: l.del, enabled: !!o.hasSel }, { type: 'separator' }, { role: 'selectAll', label: l.selectAll });
  Menu.buildFromTemplate(items).popup({ window: win });
  return true;
});
handle('win:fullscreen', (e) => { setFull(BrowserWindow.fromWebContents(e.sender)); return true; });

/* ───────────── الإضافات (Chrome extensions) ───────────── */
const EXT_DIR = path.join(dir, 'extensions');
const EXT_FILE = path.join(dir, 'extensions.json');
let extReg = readJSON(EXT_FILE, []);
const saveExt = () => writeJSON(EXT_FILE, extReg);
const mainSes = () => session.fromPartition('persist:safar');
const extApi = () => mainSes().extensions || mainSes();
compat = require('./ext-compat').create({
  dir, getReg: () => extReg, mainSes, siteOf, countBlocked,
  proxy: {
    file: path.join(dir, 'proxy.json'),
    apply(cfg) { return applyProxy(cfg); }
  },
  offscreen: {
    create(rid, rel) {
      const entry = extReg.find((x) => x.runtimeId === rid); if (!entry) throw new Error('Extension not found');
      const url = extPageUrl(entry, rel); if (!url) throw new Error('Invalid offscreen document URL');
      const old = offDocs.get(rid); if (old && !old.isDestroyed()) { if (old.__safarUrl === url) return; throw new Error('Only a single offscreen document may be created.'); }
      const w = new BrowserWindow({ show: false, width: 800, height: 600, skipTaskbar: true, webPreferences: { session: mainSes(), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
      try { compat.hookPage(w.webContents); } catch { /* تجاهل */ }
      w.on('closed', () => { if (offDocs.get(rid) === w) offDocs.delete(rid); });
      w.__safarUrl = url;
      offDocs.set(rid, w);
      w.loadURL(url).catch(() => {});
    },
    close(rid) { const w = offDocs.get(rid); if (w && !w.isDestroyed()) w.destroy(); offDocs.delete(rid); },
    has(rid) { const w = offDocs.get(rid); return !!(w && !w.isDestroyed()); },
    url(rid) { const w = offDocs.get(rid); try { return w && !w.isDestroyed() ? (w.webContents.getURL() || w.__safarUrl || '') : ''; } catch { return ''; } }
  },
  stores: {
    getBookmarks: () => readJSON(FILES.bookmarks, []),
    setBookmarks: (l) => { bmSave(l); for (const w of BrowserWindow.getAllWindows()) if (chromeIds.has(w.webContents.id)) w.webContents.send('data-changed', settings); },
    getHistory: () => history,
    addHistory: histAdd,
    removeHistoryUrl: (u) => { history = history.filter((x) => x.url !== u); flushHistory(); },
    clearHistory: () => { history = []; writeJSON(FILES.history, history); }
  },
  readManifest: ext.readManifest,
  rendererSend: (ch, payload) => { for (const w of BrowserWindow.getAllWindows()) if (chromeIds.has(w.webContents.id)) w.webContents.send(ch, payload); }
});

async function extLoad(entry) {
  try {
    try { compat.prepare(entry); } catch { /* تُحمَّل بدون طبقة التوافق */ }
    const e = await extApi().loadExtension(entry.path);
    entry.runtimeId = e.id;
    entry.error = '';
    compat.register(entry);
  } catch (err) { entry.error = String((err && err.message) || err).slice(0, 200); }
}
async function extUnload(entry) {
  try { compat.unregister(entry); if (entry.runtimeId) await extApi().removeExtension(entry.runtimeId); } catch { /* غير محمّلة */ }
  entry.runtimeId = '';
}
const extView = () => extReg.map((e) => {
  const m = ext.readManifest(e.path) || {};
  const act = m.action || m.browser_action || {};
  return { key: e.key, name: e.name, version: e.version, enabled: e.enabled, error: e.error || '', storeId: e.storeId || '',
    pinned: e.pinned !== false, popup: !!act.default_popup, hasOptions: !!((m.options_ui && m.options_ui.page) || m.options_page),
    icon: ext.pickIcon(e.path, m), unsupported: ext.unsupportedPerms(m),
    hasAction: !!(m.action || m.browser_action || m.page_action), ...(e.runtimeId ? (() => {
      const v = compat.actionView(e.runtimeId, compat.activeId());
      return { popup: !!v.popup, badge: { text: v.badgeText, bg: v.badgeBg, fg: v.badgeFg }, title: v.title, iconOverride: v.icon, actionEnabled: v.enabled };
    })() : {}) };
});

async function extRegister(srcDir, storeId = '') {
  const m = ext.readManifest(srcDir);
  if (!m) throw new Error('manifest');
  const key = crypto.randomBytes(8).toString('hex');
  const dest = path.join(EXT_DIR, key);
  fs.mkdirSync(EXT_DIR, { recursive: true });
  fs.cpSync(srcDir, dest, { recursive: true });
  // مجلد منسوخ من Chrome (Extensions\\<المعرّف>\\<الإصدار>): نأخذ المعرّف منه
  if (!storeId) { const mm = /[\\/]([a-p]{32})[\\/][^\\/]+[\\/]?$/.exec(path.resolve(srcDir)); if (mm) storeId = mm[1]; }
  const entry = { key, path: dest, name: ext.displayName(dest, m), version: String(m.version || ''), enabled: true, error: '', storeId, pinned: true };
  await extLoad(entry);
  extReg.push(entry); saveExt();
  return entry;
}

handle('ext:list', () => extView());
handle('ext:addFolder', async (e, given) => {
  let folder = given;
  if (!folder) {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, error: 'cancel' };
    folder = r.filePaths[0];
  }
  try { await extRegister(folder); return { ok: true, list: extView() }; } catch (err) { return { ok: false, error: err.message === 'manifest' ? 'manifest' : 'generic' }; }
});
handle('ext:installStore', async (e, input) => {
  const id = ext.parseStoreId(input);
  if (!id) return { ok: false, error: 'badid' };
  const tmp = path.join(os.tmpdir(), 'safar-ext-' + crypto.randomBytes(6).toString('hex'));
  try {
    const url = 'https://clients2.google.com/service/update2/crx?response=redirect&os=win&arch=x64&os_arch=x86_64&nacl_arch=x86-64&prod=chromium&prodversion=' +
      process.versions.chrome.split('.')[0] + '.0.0.0&acceptformat=crx2,crx3&x=id%3D' + id + '%26uc';
    let buf;
    try {
      const r = await net.fetch(url, { redirect: 'follow' });
      if (!r.ok) throw new Error('http');
      buf = Buffer.from(await r.arrayBuffer());
    } catch { return { ok: false, error: 'download' }; }
    if (buf.length > 60 * 1024 * 1024) return { ok: false, error: 'crx' };
    ext.extractZip(ext.crxToZip(buf), tmp);
    await extRegister(tmp, id);
    return { ok: true, list: extView() };
  } catch (err) {
    return { ok: false, error: err.message === 'manifest' ? 'manifest' : err.message === 'crx' ? 'crx' : 'generic' };
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* تجاهل */ } }
});
handle('ext:diag', (e, key) => { const x = extReg.find((y) => y.key === key); return x && x.runtimeId ? compat.diagFor(x.runtimeId) : []; });
handle('ext:remove', async (e, key) => {
  const i = extReg.findIndex((x) => x.key === key);
  if (i < 0) return extView();
  await extUnload(extReg[i]);
  try { fs.rmSync(extReg[i].path, { recursive: true, force: true }); } catch { /* تجاهل */ }
  extReg.splice(i, 1); saveExt();
  return extView();
});
/* ───────────── وضع IDM الخفيف: سطر أوامر IDMan.exe بدل الإضافة ───────────── */
const IDM_STORE_ID = 'ngpampappnmepgilojfohadhhmbhlaek';
const IDM_CANDIDATES = ['C:\\Program Files (x86)\\Internet Download Manager\\IDMan.exe', 'C:\\Program Files\\Internet Download Manager\\IDMan.exe'];
const idmDetect = () => IDM_CANDIDATES.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || '';
const idmExe = () => { const p = settings.idmPath || idmDetect(); try { return p && fs.existsSync(p) ? p : ''; } catch { return ''; } };
// يُرسل الرابط إلى IDM مع الكوكيز والمُحيل واسم الملف عبر واجهة IDM البرمجية (COM: IDMan.CIDMLinkTransmitter)،
// فتعمل الروابط التي تتطلب تسجيل دخول ويُعرف الحجم والاسم. إن تعذّرت الواجهة: سطر الأوامر /d كما سبق.
// رمز الخروج 2 = واجهة IDM غير متاحة (نرجع لسطر الأوامر)، وغير ذلك لا نعيد الإرسال كي لا تظهر نافذة IDM مرتين
const IDM_PS = 'try { $i = New-Object -ComObject IDMan.CIDMLinkTransmitter } catch { exit 2 }; ' +
  'try { $i.SendLinkToIDM2($env:SAFAR_U, $env:SAFAR_R, $env:SAFAR_C, "", "", "", "", $env:SAFAR_F, 0, $env:SAFAR_A, [Type]::Missing) } ' +
  'catch [System.Management.Automation.MethodException] { $i.SendLinkToIDM($env:SAFAR_U, $env:SAFAR_R, $env:SAFAR_C, "", "", "", "", $env:SAFAR_F, 0) } ' +
  'catch { exit 3 }; exit 0';
function idmCmdLine(exe, url) {
  try { const c = spawn(exe, ['/d', String(url)], { detached: true, stdio: 'ignore' }); c.on('error', () => {}); c.unref(); return true; } catch { return false; }
}
function sendToIdm(url, o = {}) {
  const exe = idmExe();
  if (!exe || !/^https?:\/\//i.test(String(url))) return false;
  (async () => {
    let cookies = '';
    try { const ses = o.session || mainSes(); cookies = (await ses.cookies.get({ url: String(url) })).map((c) => `${c.name}=${c.value}`).join('; '); } catch { /* تجاهل */ }
    if (process.platform !== 'win32') return idmCmdLine(exe, url);
    const env = { ...process.env, SAFAR_U: String(url), SAFAR_R: /^https?:/i.test(o.referer || '') ? o.referer : '', SAFAR_C: cookies, SAFAR_F: String(o.name || ''), SAFAR_A: CLEAN_UA };
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(IDM_PS, 'utf16le').toString('base64')], { env, windowsHide: true, stdio: 'ignore' });
    let done = false;
    const fallback = () => { if (!done) { done = true; idmCmdLine(exe, url); } };
    ps.on('error', fallback);
    ps.on('exit', (code) => { if (code === 2) fallback(); else done = true; });
  })().catch(() => idmCmdLine(exe, url));
  return true;
}
// تفعيل الوضع الخفيف يوقف إضافة IDM (فلا مراقبة للطلبات)، وإيقافه يعيدها كما كانت
async function idmLiteApply(on) {
  const x = extReg.find((y) => y.storeId === IDM_STORE_ID || /IDM Integration/i.test(y.name || ''));
  if (on) {
    if (!settings.idmPath) { const p = idmDetect(); if (p) settings.idmPath = p; }
    if (x && x.enabled) { x.enabled = false; x.idmLiteOff = true; await extUnload(x); saveExt(); }
  } else if (x && x.idmLiteOff) { x.enabled = true; delete x.idmLiteOff; await extLoad(x); saveExt(); }
  writeJSON(FILES.settings, settings);
  rendererRefresh();
}
handle('idm:detect', () => idmDetect());
handle('idm:browse', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'IDMan', extensions: ['exe'] }] });
  return r.canceled || !r.filePaths[0] ? '' : r.filePaths[0];
});
handle('ext:toggle', async (e, { key, enabled }) => {
  const x = extReg.find((y) => y.key === key);
  if (!x) return extView();
  x.enabled = !!enabled;
  if (x.enabled) await extLoad(x); else await extUnload(x);
  saveExt();
  return extView();
});

handle('dl:list', () => downloads.map((d) => ({ ...d, exists: !!d.path && fs.existsSync(d.path) })));
handle('dl:open', async (e, id) => {
  const d = downloads.find((x) => x.id === id);
  if (d && d.path && fs.existsSync(d.path)) await shell.openPath(d.path);
  return true;
});
handle('dl:show', (e, id) => {
  const d = downloads.find((x) => x.id === id);
  if (d && d.path && fs.existsSync(d.path)) shell.showItemInFolder(d.path);
  return true;
});
const dlItems = new Map();   // معرّف السجل -> DownloadItem أثناء التنزيل
handle('dl:pause', (e, id) => {
  const rec = downloads.find((x) => x.id === id); if (!rec || rec.state !== 'progress') return false;
  if (rec.media) return mediaCtl.pause(String(id));
  const it = dlItems.get(id); if (!it) return false;
  try { it.pause(); rec.paused = true; rec.speed = 0; dlNotify(); } catch { /* تجاهل */ }
  return true;
});
handle('dl:resume', (e, id) => {
  const rec = downloads.find((x) => x.id === id); if (!rec || rec.state !== 'progress') return false;
  if (rec.media) { const ok = mediaCtl.resume(String(id)); if (ok) { rec.paused = false; dlNotify(); } return ok; }
  const it = dlItems.get(id); if (!it) return false;
  try { if (it.canResume()) { it.resume(); rec.paused = false; dlNotify(); } } catch { /* تجاهل */ }
  return true;
});
handle('dl:cancel', (e, id) => {
  const rec = downloads.find((x) => x.id === id); if (!rec) return false;
  if (rec.media) return mediaCtl.cancel(String(id));
  const it = dlItems.get(id); if (it) { try { it.cancel(); } catch { /* تجاهل */ } }
  return true;
});
handle('dl:remove', (e, id) => { try { mediaCtl.cancel(String(id)); const it = dlItems.get(id); if (it) it.cancel(); } catch { /* تجاهل */ } downloads = downloads.filter((x) => x.id !== id); dlSave(); return true; });
/* ───────────── تنزيل الفيديو والصوت (yt-dlp + ffmpeg عند الطلب فقط) ───────────── */
const mediaCtl = mediaDl.create({
  app,
  userBin: () => path.join(app.getPath('userData'), 'bin'),
  cookiesFor: (u) => mainSes().cookies.get({ url: u }),
  downloadsDir: () => app.getPath('downloads'),
  userAgent: CLEAN_UA,
  onUpdate: (id, p) => {
    const rec = downloads.find((x) => x.id === id);
    if (rec) {
      if (p.state === 'failed' && p.error) { rec.error = String(p.error).slice(0, 240); delete p.error; }
      Object.assign(rec, p);
      if (rec.state === 'completed' || rec.state === 'failed' || rec.state === 'cancelled') dlSave();
      dlNotify();
    }
    if (p.state === 'completed' || p.state === 'failed') for (const w of BrowserWindow.getAllWindows()) w.webContents.send('download', { name: (rec && rec.name) || p.name || '', state: p.state });
  }
});
app.on('will-quit', () => { try { mediaCtl.cancelAll(); } catch { /* تجاهل */ } applyUpdateOnExit(); });

/* ───────────── التحديث التلقائي (GitHub Releases) ───────────── */
const UPDATE_REPO = 'bsalem3/Safar-Browser';
const UPDATE_ON = (process.platform === 'win32' && app.isPackaged) || !!process.env.SAFAR_UPDATE_API;
const updater = require('./update').create({
  net, app, repo: process.env.SAFAR_UPDATE_REPO || UPDATE_REPO, apiBase: process.env.SAFAR_UPDATE_API,
  onState: (st) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && chromeIds.has(w.webContents.id)) w.webContents.send('update-state', updState(st)); }
});
const updState = (st) => ({ supported: UPDATE_ON, current: app.getVersion(), state: st.state, version: st.version, notes: st.notes, size: st.size, got: st.got, error: st.error, checked: st.checked });
let updTimer = null;
function updSchedule(first) {
  clearTimeout(updTimer);
  if (!UPDATE_ON || !settings.autoUpdate) return;
  updTimer = setTimeout(() => { updater.check(true).finally(() => updSchedule(false)); }, first ? 25000 : 6 * 3600 * 1000);
}
function applyUpdateOnExit() {   // تحديث جاهز + إغلاق المتصفح = تثبيت صامت بلا إعادة فتح
  if (UPDATE_ON && settings.autoUpdate && updater.state.state === 'ready') updater.launchInstaller(false);
}
// ذاكرة التبويب (لبطاقة التبويب): ذاكرة عملية الصفحة. صفحات الموقع نفسه قد تتشارك عملية واحدة
handle('tab:mem', (e, id) => {
  const wc = mediaWc(id); if (!wc || wc.getType() !== 'webview') return null;
  const pid = wc.getOSProcessId(); if (!pid) return null;
  const m = app.getAppMetrics().find((x) => x.pid === pid); if (!m || !m.memory) return null;
  const kb = m.memory.privateBytes || m.memory.workingSetSize || 0;
  const shared = webContents.getAllWebContents().filter((c) => !c.isDestroyed() && c.getType() === 'webview' && c.getOSProcessId() === pid).length;
  return { bytes: kb * 1024, shared };
});
/* ───────────── توفير الذاكرة: سجل تنقّل التبويب قبل تعليقه ───────────── */
const histStash = new Map();
const histOk = (u) => typeof u === 'string' && /^(https?|file):/i.test(u) && u.length < 8192;
handle('tab:histGet', (e, id) => {
  const wc = mediaWc(id); if (!wc || wc.getType() !== 'webview') return null;
  try {
    const nh = wc.navigationHistory; let entries = nh.getAllEntries(); let index = nh.getActiveIndex();
    const keep = entries.map((x, i) => [x, i]).filter(([x]) => histOk(x.url));
    if (!keep.length) return null;
    let ni = keep.findIndex(([, i]) => i === index); if (ni < 0) ni = keep.length - 1;
    entries = keep.map(([x]) => ({ url: x.url, title: String(x.title || '').slice(0, 300), pageState: x.pageState }));
    if (entries.length > 50) { const cut = Math.max(0, Math.min(ni - 25, entries.length - 50)); entries = entries.slice(cut, cut + 50); ni -= cut; }
    index = ni;
    return { entries, index };
  } catch { return null; }
});
handle('tab:histStash', (e, h) => {
  if (!h || !Array.isArray(h.entries) || !h.entries.length || !h.entries.every((x) => x && histOk(x.url))) return null;
  const index = Math.max(0, Math.min(Number(h.index) || 0, h.entries.length - 1));
  const tok = crypto.randomBytes(8).toString('hex');
  histStash.set(tok, { entries: h.entries.slice(0, 50).map((x) => ({ url: x.url, title: String(x.title || ''), ...(typeof x.pageState === 'string' ? { pageState: x.pageState } : {}) })), index });
  setTimeout(() => histStash.delete(tok), 60000);
  return tok;
});

/* ───────────── مدير المهام (Shift+Esc) ───────────── */
handle('tm:list', () => {
  const ms = app.getAppMetrics();
  const byPid = new Map();
  const row = (pid) => { if (!byPid.has(pid)) byPid.set(pid, { pid, kind: '', names: [], ids: [] }); return byPid.get(pid); };
  const extNames = new Map();
  try { const se = mainSes(); for (const x of (se.extensions || se).getAllExtensions()) extNames.set(x.id, x.name); } catch { /* تجاهل */ }
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed()) continue;
    let pid = 0; try { pid = wc.getOSProcessId(); } catch { /* تجاهل */ }
    if (!pid) continue;
    const r = row(pid); const tp = wc.getType(); const u = wc.getURL() || '';
    const ext = /^chrome-extension:\/\/([a-p]{32})/.exec(u);
    if (tp === 'webview') { r.kind = r.kind === 'ext' ? r.kind : 'tab'; r.names.push(wc.getTitle() || u); r.ids.push(wc.id); }
    else if (ext) { r.kind = 'ext'; const n = extNames.get(ext[1]) || ext[1]; if (!r.names.includes(n)) r.names.push(n); }
    else if (chromeIds.has(wc.id)) { if (!r.kind) r.kind = 'ui'; }
  }
  const out = [];
  for (const m of ms) {
    const mem = ((m.memory && (m.memory.privateBytes || m.memory.workingSetSize)) || 0) * 1024;
    const cpu = (m.cpu && m.cpu.percentCPUUsage) || 0;
    const r = byPid.get(m.pid);
    let kind = r && r.kind; let names = r ? r.names : [];
    if (!kind) {
      if (m.type === 'Browser') kind = 'browser';
      else if (m.type === 'GPU') kind = 'gpu';
      else if (m.type === 'Utility') { kind = 'utility'; names = [m.name || m.serviceName || 'Utility']; }
      else kind = 'other';
    }
    out.push({ pid: m.pid, kind, names, mem, cpu, killable: kind === 'tab' });
  }
  const order = { browser: 0, gpu: 1, ui: 2, tab: 3, ext: 4, utility: 5, other: 6 };
  out.sort((a, b) => (order[a.kind] - order[b.kind]) || (b.mem - a.mem));
  return out;
});
handle('tm:kill', (e, pid) => {
  let n = 0;
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed() || wc.getType() !== 'webview') continue;
    try { if (wc.getOSProcessId() === Number(pid)) { wc.forcefullyCrashRenderer(); n++; } } catch { /* تجاهل */ }
  }
  return n;
});

/* ───────────── أذونات المواقع (لكل موقع) ───────────── */
const hostOfUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.hostname : ''; } catch { return ''; } };
let sitePerms = readJSON(FILES.sitePerms, {});
if (!sitePerms || typeof sitePerms !== 'object' || Array.isArray(sitePerms)) sitePerms = {};
const privPerms = new WeakMap();   // النوافذ الخاصة: اختيارات تُنسى بإغلاقها
const PERM_KINDS = ['geolocation', 'camera', 'microphone', 'notifications'];
let permSaveT = null;
const permSave = () => { clearTimeout(permSaveT); permSaveT = setTimeout(() => writeJSON(FILES.sitePerms, sitePerms), 300); };
function permKinds(perm, details) {
  if (perm === 'geolocation') return ['geolocation'];
  if (perm === 'notifications') return ['notifications'];
  if (perm === 'media') {
    const mt = (details && details.mediaTypes) || [];
    const k = []; if (mt.includes('video')) k.push('camera'); if (mt.includes('audio')) k.push('microphone');
    return k.length ? k : ['camera', 'microphone'];
  }
  return null;
}
const isPrivSes = (ses) => ses !== mainSes();
function permGet(ses, host, kind) {
  if (isPrivSes(ses)) { const o = privPerms.get(ses); const r = o && o[host]; if (r && r[kind]) return r[kind]; }
  const r = sitePerms[host]; if (r && r[kind]) return r[kind];
  if (kind === 'sound') return 'allow';
  return settings.permDefault[kind] === 'block' ? 'block' : 'ask';
}
function permNotify(host) { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && chromeIds.has(w.webContents.id)) w.webContents.send('site-perms-changed', { host }); }
function permSet(ses, host, kind, val) {
  if (!host || !['geolocation', 'camera', 'microphone', 'notifications', 'sound'].includes(kind)) return;
  let store = sitePerms;
  if (isPrivSes(ses)) { store = privPerms.get(ses); if (!store) { store = {}; privPerms.set(ses, store); } }
  const r = store[host] || (store[host] = {});
  if (!val || val === 'ask' || (kind === 'sound' && val === 'allow')) delete r[kind]; else r[kind] = val;
  if (!Object.keys(r).filter((k) => k !== 'nd').length) delete store[host];
  if (store === sitePerms) permSave();
  permNotify(host);
}
const permPending = new Map();   // معرّف الطلب -> { wcId, host, kinds, cbs }
let permSeq = 0;
function permRequest(ses, wc, kinds, reqUrl, cb) {
  const host = siteKey(hostOfUrl(reqUrl));
  if (!host || !wc || wc.isDestroyed()) return cb(false);
  const st = kinds.map((k) => permGet(ses, host, k));
  if (st.includes('block')) return cb(false);
  const ask = kinds.filter((k, i) => st[i] !== 'allow');
  if (!ask.length) return cb(true);
  if (wc.getType() !== 'webview') return cb(false);   // نوافذ منبثقة بلا شريط: لا نسمح إلا بما سُمح مسبقًا
  const win = hostOf(wc); if (!win || win.isDestroyed()) return cb(false);
  for (const p of permPending.values()) {   // الطلب نفسه مرة أخرى: ننتظر الجواب نفسه
    if (p.wcId === wc.id && p.host === host && p.kinds.join() === ask.join()) { p.cbs.push(cb); return; }
  }
  const id = ++permSeq;
  const top = siteKey(hostOfUrl(wc.getURL()));
  permPending.set(id, { wcId: wc.id, ses, host, kinds: ask, cbs: [cb] });
  win.webContents.send('perm-ask', { id, wcId: wc.id, host, kinds: ask, embedded: top && top !== host ? top : '' });
}
function permFinish(id, ok) {
  const p = permPending.get(id); if (!p) return null;
  permPending.delete(id);
  for (const f of p.cbs) { try { f(!!ok); } catch { /* تجاهل */ } }
  return p;
}
function permCancelFor(wcId) {
  for (const [id, p] of [...permPending]) if (p.wcId === wcId) {
    permFinish(id, false);
    const wc = webContents.fromId(wcId); const w = wc && !wc.isDestroyed() && hostOf(wc);
    if (w && !w.isDestroyed()) w.webContents.send('perm-cancel', { id });
  }
}
handle('perm:answer', (e, id, ans) => {
  const p = permPending.get(Number(id)); if (!p) return false;
  if (ans === 'allow' || ans === 'block') for (const k of p.kinds) permSet(p.ses, p.host, k, ans);
  else if (p.kinds.includes('notifications') && !isPrivSes(p.ses)) {   // تجاهل طلب الإشعارات مرتين = حظر (كما في Chrome)
    const r = sitePerms[p.host] || (sitePerms[p.host] = {});
    r.nd = (r.nd || 0) + 1;
    if (r.nd >= 2) { r.notifications = 'block'; delete r.nd; permNotify(p.host); }
    permSave();
  }
  permFinish(Number(id), ans === 'allow');
  return true;
});
const wcOf = (id) => { const wc = mediaWc(id); return wc && wc.getType() === 'webview' ? wc : null; };
handle('site:info', async (e, id) => {
  const wc = wcOf(id); if (!wc) return null;
  let u; try { u = new URL(wc.getURL()); } catch { return null; }
  const scheme = u.protocol.replace(':', '');
  if (scheme === 'file') return { scheme, host: '' };
  if (!/^https?$/.test(scheme)) return null;
  const host = siteKey(u.hostname);
  const perms = {}; for (const k of [...PERM_KINDS, 'sound']) perms[k] = permGet(wc.session, host, k);
  const r = (isPrivSes(wc.session) && privPerms.get(wc.session) && privPerms.get(wc.session)[host]) || sitePerms[host] || {};
  let cookies = 0; try { cookies = (await wc.session.cookies.get({ domain: host })).length; } catch { /* تجاهل */ }
  return { scheme, host, perms, custom: Object.keys(r).some((k) => k !== 'nd'), cookies, priv: isPrivSes(wc.session) };
});
handle('site:setPerm', (e, id, kind, val) => {
  const wc = wcOf(id); if (!wc) return false;
  const host = siteKey(hostOfUrl(wc.getURL())); if (!host) return false;
  if (kind === 'sound' ? !['allow', 'mute'].includes(val) : !(PERM_KINDS.includes(kind) && ['ask', 'allow', 'block'].includes(val))) return false;
  permSet(wc.session, host, kind, val);
  return true;
});
handle('site:resetPerms', (e, id) => {
  const wc = wcOf(id); if (!wc) return false;
  const host = siteKey(hostOfUrl(wc.getURL())); if (!host) return false;
  for (const k of [...PERM_KINDS, 'sound']) permSet(wc.session, host, k, null);
  if (sitePerms[host]) { delete sitePerms[host]; permSave(); }
  return true;
});
handle('site:clearData', async (e, id) => {
  const wc = wcOf(id); if (!wc) return false;
  const host = hostOfUrl(wc.getURL()); if (!host) return false;
  const ses = wc.session; const bare = siteKey(host);
  const origins = [...new Set([host, bare, 'www.' + bare])].flatMap((h) => ['https://' + h, 'http://' + h]);
  try { if (ses.clearData) await ses.clearData({ origins }); else for (const o of origins) await ses.clearStorageData({ origin: o }); } catch { /* تجاهل */ }
  try {   // كوكيز النطاقات الفرعية أيضًا (مثل .kick.com)
    for (const c of await ses.cookies.get({ domain: bare })) {
      const d = String(c.domain || '').replace(/^\./, '');
      await ses.cookies.remove(`${c.secure ? 'https' : 'http'}://${d}${c.path || '/'}`, c.name).catch(() => {});
    }
  } catch { /* تجاهل */ }
  return true;
});
handle('site:list', () => Object.entries(sitePerms).map(([host, r]) => ({ host, perms: Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'nd')) }))
  .filter((x) => Object.keys(x.perms).length).sort((a, b) => a.host.localeCompare(b.host)));
handle('site:forget', (e, host) => { const h = siteKey(host); if (sitePerms[h]) { delete sitePerms[h]; permSave(); permNotify(h); } return true; });
handle('site:sound', (e, id) => {   // كتم دائم لموقع + هل له أذونات مسموحة (لنقطة القفل)
  const wc = wcOf(id); if (!wc) return { sound: 'allow', granted: false };
  const host = siteKey(hostOfUrl(wc.getURL()));
  if (!host) return { sound: 'allow', granted: false };
  return { sound: permGet(wc.session, host, 'sound'), granted: PERM_KINDS.some((k) => permGet(wc.session, host, k) === 'allow') };
});

// قائمة الدرع: عدد ما حُجب في الصفحة الحالية، وإيقاف الحماية لموقعها
handle('shield:info', (e, id) => {
  const wc = mediaWc(id);
  let host = ''; try { host = wc ? siteKey(new URL(wc.getURL()).hostname) : ''; } catch { /* تجاهل */ }
  return { host, total: blocked.get(Number(id)) || 0, allowed: !!host && (settings.trackerAllow || []).includes(host), on: !!settings.blockTrackers };
});
handle('shield:allow', (e, host, allow) => {
  const h = siteKey(host); if (!h || h.length > 253) return false;
  const set = new Set(settings.trackerAllow || []);
  if (allow) set.add(h); else set.delete(h);
  settings.trackerAllow = [...set].slice(-2000);
  writeJSON(FILES.settings, settings);
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('settings-changed', settings);
  return true;
});

/* ───────────── شهادات غير موثوقة (مثل صفحة الراوتر): صفحة تحذير مع «المتابعة» كما في Chrome ───────────── */
const certAllow = new Set();   // مواقع اختار المستخدم المتابعة إليها رغم الشهادة (حتى إغلاق سفر)
const certErrs = new Map();    // معرّف الصفحة -> آخر خطأ شهادة للإطار الرئيسي
app.on('certificate-error', (event, wc, url, error, cert, callback, isMainFrame) => {
  let host = ''; try { host = new URL(url).host; } catch { /* تجاهل */ }
  if (host && certAllow.has(host)) { event.preventDefault(); callback(true); return; }
  if (wc && (isMainFrame === undefined || isMainFrame)) {
    certErrs.set(wc.id, { url, host, error: String(error || ''), issuer: (cert && cert.issuerName) || '', subject: (cert && cert.subjectName) || '', expiry: (cert && cert.validExpiry) || 0, t: Date.now() });
  }
  callback(false);
});
handle('cert:why', (e, id, url) => {
  const c = certErrs.get(Number(id)); if (!c || Date.now() - c.t > 120000) return null;
  try { if (url && new URL(url).host !== c.host) return null; } catch { return null; }
  return c;
});
handle('cert:proceed', (e, url) => { try { const u = new URL(url); if (u.protocol !== 'https:') return false; certAllow.add(u.host); return true; } catch { return false; } });
handle('cert:bypassed', () => [...certAllow]);

handle('safe:why', (e, id, url) => {
  const h = safeHits.get(Number(id));
  if (!h || Date.now() - h.t > 120000) return null;
  try { if (url && new URL(url).hostname !== new URL(h.url).hostname) return null; } catch { return null; }
  return { url: h.url, kind: h.kind };
});
handle('safe:proceed', (e, url) => {
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return false; safeAllow.add(u.hostname); return true; } catch { return false; }
});
handle('safe:status', () => ({ on: !!settings.safeBrowsing, ...(safe ? safe.status() : { count: 0, updated: 0 }) }));
handle('safe:refresh', async () => (safe ? { on: !!settings.safeBrowsing, ...(await safe.refresh(true)) } : null));
let safeTimer = null;
function safeSchedule(first) {
  clearTimeout(safeTimer);
  if (!safe || !settings.safeBrowsing) return;
  safeTimer = setTimeout(() => { safe.refresh(false).finally(() => safeSchedule(false)); }, first ? 15000 : 3600 * 1000);
}
handle('update:state', () => updState(updater.state));
handle('update:check', async () => { if (!UPDATE_ON) return updState(updater.state); await updater.check(true); return updState(updater.state); });
handle('update:restart', () => {
  if (!updater.launchInstaller(true)) return false;
  setTimeout(() => app.quit(), 200);
  return true;
});
const httpOnly = (u) => { try { return /^https?:$/.test(new URL(u).protocol) ? u : ''; } catch { return ''; } };
const mediaWc = (id) => { const n = Number(id); if (!Number.isInteger(n) || n <= 0) return null; const w = webContents.fromId(n); return w && !w.isDestroyed() ? w : null; };
/* فحص الصفحة: عناصر الفيديو فيها، أيّها يعمل الآن، عنوانه ورابط صفحته (يعمل في عالم معزول فلا تتدخل الصفحة) */
const MEDIA_SCAN = `(() => {
  const vh = innerHeight, vw = innerWidth;
  const txt = (el) => ((el && (el.innerText || el.textContent)) || '').replace(/\\s+/g, ' ').trim();
  const meta = (n) => { const m = document.querySelector('meta[property="' + n + '"],meta[name="' + n + '"]'); return (m && m.content) || ''; };
  const LINK = 'a[href*="/video/"],a[href*="/videos/"],a[href*="/reel/"],a[href*="/status/"],a[href*="/watch"],a[href*="/shorts/"],a[href*="/p/"],a[href*="/clip/"]';
  const DESC = '[data-e2e*="desc"],[data-e2e*="caption"],[data-testid="tweetText"],figcaption,[class*="caption" i],[class*="description" i],[class*="title" i],h1,h2,h3';
  // مفتاح الفيديو من الرابط: نفس الفيديو بروابط مختلفة (‎&t= أو ‎&list=) يُعدّ رابطًا واحدًا
  const vkey = (h) => { try { const u = new URL(h, location.href); return u.hostname.replace(/^www\\./, '') + u.pathname.replace(/\\/$/, '') + '?' + (u.searchParams.get('v') || ''); } catch { return ''; } };
  const out = [];
  for (const v of document.querySelectorAll('video')) {
    const r = v.getBoundingClientRect();
    const vis = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
    const src = v.currentSrc || v.src || '';
    let link = '', title = '', id = '', user = '', box = v;
    for (let el = v.parentElement, i = 0; el && el !== document.body && i < 40; el = el.parentElement, i++) {
      if (el.querySelectorAll('video').length > 1) break;          // وصلنا إلى حاوية تضم فيديوهات أخرى
      // حاوية فيها روابط لأكثر من فيديو (مثل اقتراحات يوتيوب بجانب المشغّل): لم تعد تخص هذا الفيديو وحده
      const ls = new Set(); let one = '';
      for (const a of el.querySelectorAll(LINK)) { const k = vkey(a.href); if (k) { ls.add(k); one = one || a.href; } if (ls.size > 1) break; }
      if (ls.size > 1) break;
      box = el;
      if (!id && el.id) { const m = el.id.match(/(\\d{15,22})/); if (m) id = m[1]; }
      if (!link && one) link = one;
      if (!title) { for (const d of el.querySelectorAll(DESC)) { const t = txt(d); if (t.length > 2 && t.length < 600) { title = t.slice(0, 150); break; } } }
      if (!user) { const a = el.querySelector('a[href*="/@"]'); const m = a && a.getAttribute('href').match(/@([\\w.-]+)/); if (m) user = m[1]; }
    }
    if (!link && id && /(^|\\.)tiktok\\.com$/.test(location.hostname)) link = 'https://www.tiktok.com/@' + user + '/video/' + id;
    out.push({ src: /^https?:/.test(src) ? src : '', blob: /^blob:/.test(src), playing: !v.paused && !v.ended && v.readyState > 2, vis: Math.round(vis), link, title, dur: Math.round(v.duration || 0) || 0 });
  }
  return { videos: out, title: meta('og:title') || document.title || '' };
})()`;
handle('media:status', () => mediaCtl.available());
handle('media:scan', async (e, wcId) => {
  const wc = mediaWc(wcId); if (!wc) return { videos: [], title: '' };
  try { const r = await Promise.race([wc.executeJavaScriptInIsolatedWorld(1999, [{ code: MEDIA_SCAN }]), new Promise((res) => setTimeout(() => res(null), 3000))]); if (!r || !Array.isArray(r.videos)) return { videos: [], title: '' };
    for (const v of r.videos) { if (v.link && !mediaDl.knownPage(v.link)) v.link = ''; v.title = String(v.title || '').slice(0, 150); }   // روابط صفحات فيديو حقيقية فقط
    return r; } catch { return { videos: [], title: '' }; }
});
handle('media:list', (e, wcId, pageUrl) => mediaDl.list(Number(wcId), httpOnly(pageUrl)));
handle('media:probe', (e, { wcId, url, pageUrl } = {}) => {
  const wc = mediaWc(wcId);
  return mediaCtl.probe(httpOnly(url), { pageUrl: httpOnly(pageUrl), cookiesFor: wc ? (u) => wc.session.cookies.get({ url: u }) : undefined });
});
handle('media:start', async (e, o = {}) => {
  const url = httpOnly(o.url); if (!url) return { ok: false, error: 'badurl' };
  const wc = mediaWc(o.wcId); const id = crypto.randomUUID();
  const priv = !!wc && wc.session !== mainSes();
  const rec = { id, name: String(o.title || '').slice(0, 160) || new URL(url).hostname, url: '', path: '', total: Number(o.expected) || 0, received: 0, state: 'progress', t: Date.now(), media: true, phase: 'download' };
  try { rec.url = new URL(httpOnly(o.pageUrl) || url).origin; } catch { /* تجاهل */ }
  if (!priv) { downloads.unshift(rec); if (downloads.length > 300) downloads.length = 300; dlSave(); dlNotify(); }
  const r = await mediaCtl.start({ id, url, pageUrl: httpOnly(o.pageUrl), name: String(o.title || ''), mode: o.mode === 'audio' ? 'audio' : 'video', height: o.height, expected: o.expected,
    cookiesFor: wc ? (u) => wc.session.cookies.get({ url: u }) : undefined });
  if (!r.ok) { rec.state = 'failed'; rec.error = r.error; dlNotify(); }
  return r;
});
handle('media:cancel', (e, id) => mediaCtl.cancel(String(id)));
handle('media:version', () => mediaCtl.version());
handle('media:update', async () => {
  try {
    const asset = process.platform === 'win32' ? 'yt-dlp.exe' : process.platform === 'darwin' ? 'yt-dlp_macos' : 'yt-dlp_linux';
    const dir = path.join(app.getPath('userData'), 'bin'); fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, 'yt-dlp.new' + (process.platform === 'win32' ? '.exe' : ''));
    const r = await net.fetch('https://github.com/yt-dlp/yt-dlp/releases/latest/download/' + asset);
    if (!r.ok || !r.body) return { ok: false, error: 'http' };
    await require('stream/promises').pipeline(require('stream').Readable.fromWeb(r.body), fs.createWriteStream(tmp));
    if (fs.statSync(tmp).size < 5 * 1024 * 1024) { fs.rmSync(tmp, { force: true }); return { ok: false, error: 'size' }; }
    if (process.platform !== 'win32') fs.chmodSync(tmp, 0o755);
    const target = path.join(dir, 'yt-dlp' + (process.platform === 'win32' ? '.exe' : ''));
    fs.renameSync(tmp, target);
    return { ok: true, version: await mediaCtl.version(true) };
  } catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 160) }; }
});
handle('dl:clear', () => { downloads = downloads.filter((x) => x.state === 'progress'); dlSave(); return true; });

/* نافذة الإضافة المنبثقة (مثل Chrome): تتحجم حسب محتواها وتُغلق بفقدان التركيز */
let popupWin = null;
const activeTabs = new Map();   // معرّف نافذة المتصفح -> معرّف webContents للتبويب النشط
function extPageUrl(entry, rel) {
  try {
    const x = extApi().getExtension(entry.runtimeId);
    if (!x || !rel) return '';
    const base = new URL(x.url);
    const u = new URL(String(rel).replace(/^\/+/, ''), x.url);
    return u.origin === base.origin ? u.toString() : '';
  } catch { return ''; }
}
function closePopup() { try { if (popupWin && !popupWin.isDestroyed()) popupWin.close(); } catch { /* تجاهل */ } popupWin = null; }

async function openExtPopup(parent, entry, rect, rtl) {
  const url = extPageUrl(entry, compat.actionView(entry.runtimeId, compat.activeId()).popup);
  if (!url || !parent) return false;
  closePopup();
  const w = new BrowserWindow({
    width: 360, height: 240, show: false, frame: false, resizable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, parent, backgroundColor: '#ffffff',
    webPreferences: { session: mainSes(), sandbox: true, contextIsolation: true, nodeIntegration: false, enablePreferredSizeMode: true }
  });
  popupWin = w;
  try { compat.hookPage(w.webContents); } catch { /* تجاهل */ }
  w.setMenuBarVisibility(false);
  let shown = false; let focused = false;
  const place = (cw, ch) => {
    const b = parent.getContentBounds();
    const d = screen.getDisplayMatching(b).workArea;
    let x = rtl ? b.x + Math.round(rect.left) : b.x + Math.round(rect.right) - cw;
    let y = b.y + Math.round(rect.bottom) + 6;
    x = Math.max(d.x + 4, Math.min(x, d.x + d.width - cw - 4));
    y = Math.max(d.y + 4, Math.min(y, d.y + d.height - ch - 4));
    w.setBounds({ x, y, width: cw, height: ch });
  };
  const fit = (size) => {
    if (w.isDestroyed()) return;
    const cw = Math.min(800, Math.max(25, Math.ceil(size.width))); const ch = Math.min(600, Math.max(25, Math.ceil(size.height)));
    place(cw, ch);
    if (!shown) { shown = true; w.show(); w.focus(); }
  };
  w.webContents.on('preferred-size-changed', (e, size) => fit(size));
  w.webContents.on('before-input-event', (ev, i) => { if (i.type === 'keyDown' && i.key === 'Escape') w.close(); });
  w.on('focus', () => { focused = true; });
  w.on('blur', () => setTimeout(() => { if (focused && !w.isDestroyed() && !w.isFocused()) w.close(); }, 120));
  w.on('closed', () => { if (popupWin === w) popupWin = null; });
  setTimeout(() => { if (!shown && !w.isDestroyed()) fit({ width: 360, height: 300 }); }, 1800);
  try { await w.loadURL(url); } catch { closePopup(); return false; }
  return true;
}

async function openExtOptions(entry) {
  const m = ext.readManifest(entry.path) || {};
  const url = extPageUrl(entry, (m.options_ui && m.options_ui.page) || m.options_page);
  if (!url) return false;
  const w = new BrowserWindow({ width: 900, height: 720, title: entry.name, autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { session: mainSes(), sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try { await w.loadURL(url); } catch { w.close(); return false; }
  return true;
}

handle('ext:setActive', (e, id) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) { activeTabs.set(w.id, Number(id) || 0); compat.setActive(w.id, Number(id) || 0); } return true; });
handle('ext:click', (e, key) => { const x = extReg.find((y) => y.key === key && y.enabled && y.runtimeId); if (x) compat.clickAction(x.runtimeId); return true; });
// ترتيب الإضافات (شريط الأدوات وقائمة الأحجية بنفس الترتيب)؛ pin اختياري عند السحب إلى الشريط
handle('ext:reorder', (e, { keys, pin } = {}) => {
  if (!Array.isArray(keys)) return extView();
  const pos = new Map(keys.map((k, i) => [String(k), i]));
  extReg.sort((a, b) => (pos.has(a.key) ? pos.get(a.key) : 1e6) - (pos.has(b.key) ? pos.get(b.key) : 1e6));
  if (pin) { const x = extReg.find((y) => y.key === pin); if (x) x.pinned = true; }
  saveExt(); rendererRefresh();
  return extView();
});
handle('ext:pin', (e, { key, pinned }) => {
  const x = extReg.find((y) => y.key === key);
  if (x) { x.pinned = !!pinned; saveExt(); }
  return extView();
});
handle('ext:popup', (e, { key, rect, rtl }) => {
  const x = extReg.find((y) => y.key === key && y.enabled && y.runtimeId);
  return x && rect ? openExtPopup(BrowserWindow.fromWebContents(e.sender), x, rect, !!rtl) : false;
});
handle('ext:options', (e, key) => {
  const x = extReg.find((y) => y.key === key && y.enabled && y.runtimeId);
  return x ? openExtOptions(x) : false;
});

handle('fav:get', () => favView());
// حفظ أيقونة صفحة مفضلة (تُستدعى عند إضافة موقع للمفضلة أو عند إبلاغ الصفحة بأيقونتها)
handle('fav:save', async (e, { pageUrl, iconUrl }) => {
  const origin = favOrigin(pageUrl);
  if (!origin) return null;
  const cur = favicons[origin];
  if (cur && cur.d && Date.now() - cur.t < 24 * 3600 * 1000) return { origin, d: cur.d };
  const d = await favFetch(String(iconUrl || ''));
  if (!d) return cur && cur.d ? { origin, d: cur.d } : null;
  favicons[origin] = { d, t: Date.now() }; favSave();
  return { origin, d };
});
// يُبقي الأيقونات لمواقع المفضلة فقط، ويجلب الناقص من /favicon.ico مرة واحدة لكل موقع
handle('fav:ensure', async (e, { origins, fetch: doFetch }) => {
  const want = new Set((origins || []).map(favOrigin).filter(Boolean));
  for (const k of Object.keys(favicons)) if (!want.has(k)) delete favicons[k];
  if (doFetch !== false) {
    const todo = [...want].filter((o) => !favicons[o] || (!favicons[o].d && Date.now() - favicons[o].t > FAV_RETRY));
    const run = async () => { for (let o = todo.shift(); o; o = todo.shift()) { favicons[o] = { d: await favFetch(o + '/favicon.ico'), t: Date.now() }; } };
    await Promise.all([run(), run(), run(), run()]);
  }
  favSave();
  return favView();
});

/* ───────────── النسخ الاحتياطي المحلي (مشفّر + يتطلب فتح الحماية) ───────────── */
const BK_PARTS = ['settings', 'bookmarks', 'passwords', 'history', 'extensions', 'downloads'];
const pendingBk = new Map();   // token -> { text, data, exp }
const bkLimiter = pwlock.limiter();
const bkGc = () => { const n = Date.now(); for (const [k, v] of pendingBk) if (v.exp < n) pendingBk.delete(k); };
const bkDate = () => new Date().toISOString().slice(0, 10);

function bkCounts() {
  return { settings: Object.keys(settings).length, bookmarks: readJSON(FILES.bookmarks, []).length, passwords: pwOk() ? pwLoad().length : 0,
    history: history.length, extensions: extReg.length, downloads: downloads.length };
}
function bkBuild(parts) {
  const out = { app: 'safar', v: 1, created: Date.now(), version: app.getVersion(), parts: {} };
  if (parts.includes('settings')) { const st = { ...settings }; for (const k of PW_KEYS) delete st[k]; delete st.backupLast; out.parts.settings = st; }
  if (parts.includes('bookmarks')) out.parts.bookmarks = readJSON(FILES.bookmarks, []);
  if (parts.includes('passwords')) { if (!pwOk()) throw new Error('nokey'); out.parts.passwords = pwLoad(); }
  if (parts.includes('history')) out.parts.history = history;
  if (parts.includes('downloads')) out.parts.downloads = downloads;
  if (parts.includes('extensions')) {
    out.parts.extensions = extReg.map((e) => {
      const AdmZip = require('adm-zip'); const zip = new AdmZip(); zip.addLocalFolder(e.path);
      return { key: e.key, name: e.name, version: e.version, enabled: e.enabled, storeId: e.storeId || '', pinned: e.pinned !== false,
        dnr: readJSON(path.join(dir, 'dnr', e.key + '.json'), null), zip: zip.toBuffer().toString('base64') };
    });
  }
  return out;
}
const bkSummary = (d) => Object.entries(d.parts || {}).filter(([k]) => BK_PARTS.includes(k))
  .map(([k, v]) => ({ id: k, count: Array.isArray(v) ? v.length : Object.keys(v || {}).length }));
const unionBy = (cur, inc, key) => { const seen = new Set(cur.map((x) => x[key])); return cur.concat(inc.filter((x) => x && !seen.has(x[key]))); };

async function bkApply(data, parts, replace) {
  const done = {};
  const P = data.parts || {};
  if (parts.includes('settings') && P.settings && typeof P.settings === 'object') {
    for (const [k, v] of Object.entries(P.settings)) if (k in DEFAULTS && !PW_KEYS.includes(k) && k !== 'backupLast') settings[k] = v;
    settings.perm = { ...DEFAULTS.perm, ...(settings.perm || {}) };
    writeJSON(FILES.settings, settings); done.settings = Object.keys(P.settings).length;
  }
  if (parts.includes('bookmarks') && Array.isArray(P.bookmarks)) {
    const inc = P.bookmarks.filter(bmValid).map(bmClean);
    const cur = readJSON(FILES.bookmarks, []);
    bmSave(replace ? inc : unionBy(unionBy(cur, inc, 'id'), [], 'url'));
    done.bookmarks = inc.length;
  }
  if (parts.includes('passwords') && Array.isArray(P.passwords)) {
    if (!pwOk()) throw new Error('nokey');
    const inc = P.passwords.filter((x) => x && x.id && typeof x.password === 'string').map((x) => ({ id: String(x.id), site: String(x.site || ''), user: String(x.user || ''), password: x.password }));
    pwStore(replace ? inc : unionBy(pwLoad(), inc, 'id'));
    done.passwords = inc.length;
  }
  if (parts.includes('history') && Array.isArray(P.history)) {
    const inc = P.history.filter((h) => h && /^https?:\/\//i.test(h.url)).map((h) => ({ id: String(h.id || crypto.randomUUID()), url: String(h.url), title: String(h.title || ''), t: Number(h.t) || 0 }));
    history = (replace ? inc : unionBy(history, inc, 'id')).sort((a, b) => b.t - a.t).slice(0, 3000);
    writeJSON(FILES.history, history); done.history = inc.length;
  }
  if (parts.includes('downloads') && Array.isArray(P.downloads)) {
    const inc = P.downloads.filter((d) => d && d.id).map((d) => ({ ...d, state: d.state === 'progress' ? 'cancelled' : d.state }));
    downloads = (replace ? inc : unionBy(downloads, inc, 'id')).sort((a, b) => b.t - a.t).slice(0, 300);
    writeJSON(FILES.downloads, downloads); done.downloads = inc.length;
  }
  if (parts.includes('extensions') && Array.isArray(P.extensions)) {
    if (replace) for (const e of [...extReg]) { await extUnload(e); try { fs.rmSync(e.path, { recursive: true, force: true }); } catch { /* تجاهل */ } }
    if (replace) extReg = [];
    let n = 0;
    for (const it of P.extensions) {
      if (!it || !/^[a-f0-9]{16}$/.test(String(it.key)) || typeof it.zip !== 'string') continue;
      if (extReg.some((x) => x.key === it.key || (it.storeId && x.storeId === it.storeId))) continue;
      const dest = path.join(EXT_DIR, it.key);
      try {
        fs.rmSync(dest, { recursive: true, force: true });
        ext.extractZip(Buffer.from(it.zip, 'base64'), dest);
        if (it.dnr) { fs.mkdirSync(path.join(dir, 'dnr'), { recursive: true }); writeJSON(path.join(dir, 'dnr', it.key + '.json'), it.dnr); }
        const entry = { key: it.key, path: dest, name: String(it.name || ''), version: String(it.version || ''), enabled: !!it.enabled, error: '', storeId: String(it.storeId || ''), pinned: it.pinned !== false };
        if (entry.enabled) await extLoad(entry);
        extReg.push(entry); n++;
      } catch { try { fs.rmSync(dest, { recursive: true, force: true }); } catch { /* تجاهل */ } }
    }
    saveExt(); done.extensions = n;
  }
  for (const w of BrowserWindow.getAllWindows()) if (chromeIds.has(w.webContents.id)) { w.webContents.send('data-changed', settings); w.webContents.send('ext-changed'); }
  return done;
}

handle('backup:info', () => ({ last: settings.backupLast || 0, counts: bkCounts(), canEncrypt: pwOk() }));
handle('backup:create', async (e, o = {}) => {
  if (!pwUnlocked()) return { ok: false, error: 'locked' };
  const parts = (Array.isArray(o.parts) ? o.parts : []).filter((x) => BK_PARTS.includes(x));
  if (!parts.length) return { ok: false, error: 'none' };
  if (typeof o.password !== 'string' || o.password.length < 8) return { ok: false, error: 'short' };
  if (parts.includes('passwords') && !pwOk()) return { ok: false, error: 'nokey' };
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `safar-backup-${bkDate()}.safarbak`), filters: [{ name: 'Safar backup', extensions: ['safarbak'] }] });
  if (r.canceled || !r.filePath) return { ok: false, error: 'cancel' };
  try {
    const text = backup.encrypt(bkBuild(parts), o.password);
    fs.writeFileSync(r.filePath, text);
    settings.backupLast = Date.now(); writeJSON(FILES.settings, settings);
    pwTouch();
    return { ok: true, path: r.filePath, size: text.length };
  } catch (err) { return { ok: false, error: err.message === 'nokey' ? 'nokey' : 'generic' }; }
});
handle('backup:open', async (e) => {
  if (!pwUnlocked()) return { ok: false, error: 'locked' };
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Safar backup', extensions: ['safarbak'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, error: 'cancel' };
  try {
    if (fs.statSync(r.filePaths[0]).size > 600 * 1024 * 1024) return { ok: false, error: 'format' };
    bkGc();
    const token = crypto.randomBytes(12).toString('hex');
    pendingBk.set(token, { text: fs.readFileSync(r.filePaths[0], 'utf8'), data: null, exp: Date.now() + 10 * 60000 });
    return { ok: true, token, name: path.basename(r.filePaths[0]) };
  } catch { return { ok: false, error: 'generic' }; }
});
handle('backup:inspect', (e, { token, password }) => {
  if (!pwUnlocked()) return { ok: false, error: 'locked' };
  const it = pendingBk.get(token);
  if (!it) return { ok: false, error: 'expired' };
  const w = bkLimiter.wait(); if (w > 0) return { ok: false, error: 'wait', wait: w };
  try {
    const data = backup.decrypt(it.text, String(password || ''));
    if (!data || data.app !== 'safar' || typeof data.parts !== 'object') throw new Error('format');
    bkLimiter.ok(); it.data = data; it.exp = Date.now() + 10 * 60000;
    return { ok: true, created: data.created, version: data.version, parts: bkSummary(data) };
  } catch (err) {
    if (err.message === 'badpass') { bkLimiter.fail(); return { ok: false, error: 'badpass', wait: bkLimiter.wait() }; }
    return { ok: false, error: 'format' };
  }
});
handle('backup:restore', async (e, { token, parts, replace }) => {
  if (!pwUnlocked()) return { ok: false, error: 'locked' };
  const it = pendingBk.get(token);
  if (!it || !it.data) return { ok: false, error: 'expired' };
  const chosen = (Array.isArray(parts) ? parts : []).filter((x) => BK_PARTS.includes(x));
  if (!chosen.length) return { ok: false, error: 'none' };
  try {
    const done = await bkApply(it.data, chosen, !!replace);
    pendingBk.delete(token); pwTouch();
    return { ok: true, done };
  } catch (err) { return { ok: false, error: err.message === 'nokey' ? 'nokey' : 'generic' }; }
});

/* ───────────── تسريع التشغيل: تشغيل مسبق في الخلفية مع ويندوز (بدون أيقونة) ───────────── */
const BACKGROUND = process.argv.includes('--background');
let extLoading = Promise.resolve();

/* ───────────── روابط من سطر الأوامر (عند فتح رابط من برنامج آخر وسفر هو المتصفح الافتراضي) ───────────── */
function argUrls(argv) {
  const out = [];
  const i = argv.indexOf('--single-argument');
  const cand = i >= 0 ? [argv.slice(i + 1).join(' ')] : argv.slice(1).filter((a) => !String(a).startsWith('-'));
  for (const raw of cand) {
    const a = String(raw || '').trim().replace(/^"|"$/g, '');
    if (/^https?:\/\/\S+$/i.test(a) || /^file:\/\/\S+$/i.test(a)) out.push(a);
    else if (a && path.isAbsolute(a) && /\.(html?|xhtml|svg|pdf|txt|xml|json|webp|png|jpe?g|gif|mp4|webm|mp3)$/i.test(a)) {
      try { if (fs.statSync(a).isFile()) out.push(require('url').pathToFileURL(a).href); } catch { /* غير موجود */ }
    }
  }
  return out;
}
let startUrls = argUrls(process.argv);
handle('app:startUrls', () => { const u = startUrls; startUrls = []; return u; });
function openUrlsExternal(urls) {
  const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && chromeIds.has(x.webContents.id) && !x.__safarPrivate);
  if (!w) { startUrls.push(...urls); createWindow(false); return; }
  if (w.isMinimized()) w.restore(); w.show(); w.focus();
  for (const u of urls) w.webContents.send('open-ext-url', u);
}

/* ───────────── المتصفح الافتراضي في ويندوز (كما يفعل Chrome) ─────────────
   1) تسجيل سفر كمتصفح لدى ويندوز (Capabilities + RegisteredApplications + SafarURL) في HKCU
   2) ويندوز لا يسمح لأي برنامج بفرض نفسه افتراضيًا: نفتح صفحة «التطبيقات الافتراضية» على سفر مباشرة والمستخدم يضغط «تعيين كافتراضي» */
const DEF_KEY = 'Software\\Clients\\StartMenuInternet\\Safar';
function regRun(args) {
  return new Promise((res) => {
    let o = '';
    try {
      const c = spawn('reg', args, { windowsHide: true });
      c.stdout.on('data', (d) => { o += d; });
      c.on('error', () => res({ code: -1, out: o })); c.on('close', (code) => res({ code, out: o }));
    } catch { res({ code: -1, out: '' }); }
  });
}
const FILE_EXTS = ['.htm', '.html', '.xhtml', '.pdf', '.svg'];
async function defRegister(force) {
  if (process.platform !== 'win32' || !app.isPackaged) return false;
  const exe = process.execPath;
  const tag = exe + '#2';   // #2: أُضيفت أنواع الملفات (html/pdf)
  if (!force && settings.defaultRegExe === tag) return true;
  const icon = `${exe},0`; const cmd = `"${exe}" --single-argument %1`;
  const ar = 'متصفح سفر: سريع وخاص بواجهة عربية';
  const R = [
    [DEF_KEY, '', 'Safar'], [DEF_KEY + '\\DefaultIcon', '', icon], [DEF_KEY + '\\shell\\open\\command', '', `"${exe}"`],
    [DEF_KEY + '\\Capabilities', 'ApplicationName', 'Safar'], [DEF_KEY + '\\Capabilities', 'ApplicationDescription', ar], [DEF_KEY + '\\Capabilities', 'ApplicationIcon', icon],
    [DEF_KEY + '\\Capabilities\\StartMenu', 'StartMenuInternet', 'Safar'],
    [DEF_KEY + '\\Capabilities\\URLAssociations', 'http', 'SafarURL'], [DEF_KEY + '\\Capabilities\\URLAssociations', 'https', 'SafarURL'],
    ['Software\\RegisteredApplications', 'Safar', DEF_KEY + '\\Capabilities'],
    ['Software\\Classes\\SafarURL', '', 'Safar URL'], ['Software\\Classes\\SafarURL', 'URL Protocol', ''], ['Software\\Classes\\SafarURL', 'FriendlyTypeName', 'Safar URL'],
    ['Software\\Classes\\SafarURL\\Application', 'ApplicationName', 'Safar'], ['Software\\Classes\\SafarURL\\Application', 'ApplicationIcon', icon],
    ['Software\\Classes\\SafarURL\\DefaultIcon', '', icon], ['Software\\Classes\\SafarURL\\shell\\open\\command', '', cmd],
    // الملفات المحلية: صفحات HTML وPDF (تظهر في «فتح باستخدام» وفي التطبيقات الافتراضية)
    ['Software\\Classes\\SafarHTML', '', 'Safar HTML Document'], ['Software\\Classes\\SafarHTML', 'FriendlyTypeName', 'Safar HTML Document'],
    ['Software\\Classes\\SafarHTML\\Application', 'ApplicationName', 'Safar'], ['Software\\Classes\\SafarHTML\\Application', 'ApplicationIcon', icon],
    ['Software\\Classes\\SafarHTML\\DefaultIcon', '', icon], ['Software\\Classes\\SafarHTML\\shell\\open\\command', '', cmd],
    ...FILE_EXTS.flatMap((x) => [[DEF_KEY + '\\Capabilities\\FileAssociations', x, 'SafarHTML'], [`Software\\Classes\\${x}\\OpenWithProgids`, 'SafarHTML', '']])
  ];
  let ok = true;
  for (const [k, v, d] of R) { const r = await regRun(['add', 'HKCU\\' + k, ...(v ? ['/v', v] : ['/ve']), '/t', 'REG_SZ', '/d', d, '/f']); if (r.code !== 0) ok = false; }
  if (ok) { settings.defaultRegExe = tag; writeJSON(FILES.settings, settings); }
  return ok;
}
async function defIsDefault() {
  if (process.platform !== 'win32') return false;
  // ويندوز 11 الحديث يحفظ الاختيار في UserChoiceLatest، والأقدم في UserChoice: نقرأ الاثنين ونأخذ الأحدث وجودًا
  const r = await regRun(['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https', '/s', '/v', 'ProgId']);
  // الصيغة الحديثة: UserChoiceLatest\\ProgId (مفتاح فرعي) وقيمته ProgId
  const latest = /UserChoiceLatest(?:\\ProgId)?\s+ProgId\s+REG_SZ\s+(\S+)/i.exec(r.out.replace(/\r?\n/g, ' '));
  const plain = /\\UserChoice\s+ProgId\s+REG_SZ\s+(\S+)/i.exec(r.out.replace(/\r?\n/g, ' '));
  const pid = (latest && latest[1]) || (plain && plain[1]) || '';
  return /^SafarURL$/i.test(pid);
}
handle('default:status', async () => ({ supported: process.platform === 'win32' && app.isPackaged, isDefault: await defIsDefault() }));
handle('default:make', async () => {
  if (process.platform !== 'win32') return false;
  await defRegister(true);
  // ويندوز 11: صفحة سفر نفسها وفيها زر «تعيين كافتراضي». ويندوز 10: صفحة التطبيقات الافتراضية
  try { await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Safar'); } catch { try { await shell.openExternal('ms-settings:defaultapps'); } catch { /* تجاهل */ } }
  return true;
});

function openMain() {
  const w = BrowserWindow.getAllWindows().find((x) => !x.isDestroyed() && chromeIds.has(x.webContents.id));
  if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); } else createWindow(false);
}
function applyFastStart() {
  try { app.setLoginItemSettings({ openAtLogin: !!settings.fastStart, args: ['--background'] }); } catch { /* غير مدعوم على هذا النظام */ }
}
handle('ext:whenReady', async () => { await Promise.race([extLoading, new Promise((r) => setTimeout(r, 5000))]); return true; });

/* ───────────── دورة حياة التطبيق ───────────── */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (e, argv) => { const urls = argUrls(argv || []); if (urls.length) openUrlsExternal(urls); else openMain(); });
  // وكيل بكلمة مرور (VPN): نسأل الإضافة التي ضبطت الوكيل عن بيانات الاعتماد
  app.on('login', (event, wc, req, info, cb) => {
    if (!info || !info.isProxy || !compat || !compat.hasProxy()) return;
    event.preventDefault();
    compat.proxyAuth({ host: info.host, port: info.port, scheme: info.scheme, realm: info.realm, url: req && req.url })
      .then((c) => (c && c.username !== undefined ? cb(c.username, c.password || '') : cb()))
      .catch(() => cb());
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    applyFastStart();
    if (BACKGROUND && !settings.fastStart) { app.quit(); return; }   // إدخال تشغيل قديم بعد إيقاف الخيار
    await compat.start();
    setInterval(syncWrStages, 3000).unref();   // يتبع تثبيت/إزالة الإضافات التي تراقب الطلبات
    compat.watchCookies();
    try { compat.proxyRestore(true); } catch { /* تجاهل */ }
    try { compat.watchConsole(); } catch { /* تجاهل */ }
    // النافذة أولًا، والإضافات تُحمَّل بالتوازي في الخلفية فلا تؤخر ظهور المتصفح
    if (!BACKGROUND) createWindow(false);
    // قوائم المواقع الخطرة (عشرات آلاف الأسطر): تُقرأ بعد ظهور النافذة فلا تؤخر التشغيل، ثم تُحدَّث بعد 15 ثانية وكل ساعة
    setImmediate(() => { try { safe = require('./safe').create({ net, dir: path.join(app.getPath('userData'), 'safe') }); } catch { safe = null; } safeSchedule(true); });
    setTimeout(() => { defRegister(false).catch(() => {}); }, 8000);   // تسجيل/تحديث سفر لدى ويندوز بهدوء (مرة لكل مسار)
    if (!BACKGROUND) updSchedule(true);   // فحص التحديثات بعد التشغيل بقليل ثم كل 6 ساعات
    extLoading = (async () => {
      await Promise.all(extReg.filter((x) => x.enabled).map(extLoad));
      saveExt();
      try { compat.proxyRestore(false); } catch { /* تجاهل */ }
      compat && rendererRefresh();
    })();
  });
  // إغلاق آخر نافذة (زر X) يُنهي سفر تمامًا. «تسريع التشغيل» يعني فقط تشغيله مسبقًا مع ويندوز
  app.on('window-all-closed', async () => {
    setTimeout(() => app.exit(0), 6000);   // احتياط: لا يبقى أي شيء عالقًا في الخلفية
    applyUpdateOnExit();
    if (settings.clearOnExit) { try { await Promise.race([clearAll(), new Promise((r) => setTimeout(r, 4000))]); } catch { /* تجاهل */ } }
    app.quit();
  });
}
function rendererRefresh() { for (const w of BrowserWindow.getAllWindows()) if (chromeIds.has(w.webContents.id)) w.webContents.send('ext-changed'); }

module.exports = { createWindow };
