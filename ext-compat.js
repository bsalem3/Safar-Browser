'use strict';
/*
 * طبقة توافق إضافات Chrome في العملية الرئيسية.
 * الإضافة تتصل عبر خادم محلي على 127.0.0.1 فقط، ويُتحقق من: سر كل تشغيل + مصدر الطلب (معرّف الإضافة) + أذونات manifest.
 */
const http = require('http');
const crypto = require('crypto');
const net = require('net');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const { app, BrowserWindow, webContents, Notification, nativeImage, shell } = require('electron');

const TEMPLATE = path.join(__dirname, 'ext-polyfill.template.js');
const TYPE_MAP = { mainFrame: 'main_frame', subFrame: 'sub_frame', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font',
  object: 'object', xhr: 'xmlhttprequest', ping: 'ping', cspReport: 'csp_report', media: 'media', webSocket: 'websocket', other: 'other' };

function create(deps) {
  const { dir, offscreen, proxy, mainSes, rendererSend, siteOf, stores } = deps;
  let secret = '';
  let port = 0;
  let server = null;

  const live = new Map();        // runtimeId -> { entry, manifest, perms:Set }
  const ctxs = new Map();        // 'rid|ctx' -> { rid, queue:[], waiter:null, last, listens:Map }
  const menus = new Map();       // rid -> Map(id -> props)
  const actions = new Map();     // rid -> { g:{}, tabs:Map }
  const activeTabs = new Map();  // windowId -> webContents id
  const capGrants = new Map();   // webContents id لتبويب -> وقت انتهاء السماح بالتقاط صوته
  const downloadsById = new Map(); let nextDl = 1;
  const nativeProcs = new Map(); // 'rid:id' -> child
  const lastWake = new Map();
  const dnr = new Map();         // rid -> { rulesets:Map(id->rules[]), enabled:Set, dynamic:[], session:[], index }
  const headerMods = new Map();  // requestId -> { req:[], res:[] }

  /* ───────── مطابقة أنماط Chrome ───────── */
  function matchPattern(pat, url) {
    if (pat === '<all_urls>') return /^(https?|ftp|file|wss?):/i.test(url);
    const m = /^(\*|https?|ftp|file|wss?|urn):\/\/([^/]*)(\/.*)$/.exec(pat);
    if (!m) return false;
    let u; try { u = new URL(url); } catch { return false; }
    if (m[1] === '*') { if (!/^(https?|wss?):$/.test(u.protocol)) return false; } else if (u.protocol !== m[1] + ':') return false;
    const host = m[2];
    if (host !== '*' && m[1] !== 'file') {
      if (host.startsWith('*.')) { const b = host.slice(2); if (!(u.hostname === b || u.hostname.endsWith('.' + b))) return false; }
      else if (u.hostname !== host.split(':')[0]) return false;
    }
    const re = new RegExp('^' + m[3].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
    return re.test(u.pathname + u.search);
  }
  const hostOk = (x, url) => {
    const m = x.manifest;
    const pats = [].concat(m.host_permissions || [], (m.permissions || []).filter((p) => typeof p === 'string' && (p.includes('://') || p === '<all_urls>')));
    return pats.some((p) => matchPattern(p, url));
  };

  /* ───────── تجهيز ملفات الإضافة (حقن طبقة التوافق) ───────── */
  function walkHtml(root, depth, out) {
    if (depth > 5) return;
    let items = [];
    try { items = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
    for (const it of items) {
      if (it.name === 'node_modules' || it.name.startsWith('.')) continue;
      const p = path.join(root, it.name);
      if (it.isDirectory()) walkHtml(p, depth + 1, out);
      else if (/\.html?$/i.test(it.name)) out.push(p);
    }
  }

  const PREP_SCHEMA = 'v7';
  // يعيد تجهيز ملفات الإضافة فقط إذا تغيّر شيء (المنفذ/السر ثابتان بين التشغيلات، فلا كتابة ولا مسح ملفات عند كل إقلاع)
  function prepare(entry) {
    const entryDir = entry.path;
    const poly0 = fs.readFileSync(TEMPLATE, 'utf8').replace('__PORT__', String(port)).replace('__SECRET__', secret);
    const stamp = crypto.createHash('sha1').update(poly0).digest('hex') + ':' + PREP_SCHEMA;
    if (entry.prep === stamp && fs.existsSync(path.join(entryDir, 'safar_polyfill.js')) && fs.existsSync(path.join(entryDir, 'manifest.safar-orig.json'))) {
      return JSON.parse(fs.readFileSync(path.join(entryDir, 'manifest.safar-orig.json'), 'utf8').replace(/^\uFEFF/, ''));
    }
    const m = prepareFull(entryDir, poly0);
    entry.prep = stamp;
    return m;
  }

  function prepareFull(entryDir, poly) {
    const manifestPath = path.join(entryDir, 'manifest.json');
    const origPath = path.join(entryDir, 'manifest.safar-orig.json');
    if (!fs.existsSync(origPath)) fs.copyFileSync(manifestPath, origPath);
    const m = JSON.parse(fs.readFileSync(origPath, 'utf8').replace(/^\uFEFF/, ''));
    // ترحيل: الأسماء القديمة التي تبدأ بـ _ محجوزة للنظام في Chrome
    for (const old of ['__safar_polyfill.js', '__safar_bg.js']) { try { fs.rmSync(path.join(entryDir, old), { force: true }); } catch { /* تجاهل */ } }
    fs.writeFileSync(path.join(entryDir, 'safar_polyfill.js'), poly);

    const bg = m.background || {};
    if (m.manifest_version >= 3 && bg.service_worker) {
      const orig = '/' + String(bg.service_worker).replace(/^\/+/, '');
      const wrapper = bg.type === 'module'
        ? `import '/safar_polyfill.js';\nimport '${orig}';\n`
        : `importScripts('/safar_polyfill.js', '${orig}');\n`;
      fs.writeFileSync(path.join(entryDir, 'safar_bg.js'), wrapper);
      m.background = Object.assign({}, bg, { service_worker: 'safar_bg.js' });
    } else if (Array.isArray(bg.scripts)) {
      m.background = Object.assign({}, bg, { scripts: ['safar_polyfill.js'].concat(bg.scripts) });
    }
    const htmls = []; walkHtml(entryDir, 0, htmls);
    const tag = '<script src="/safar_polyfill.js"></script>';
    const oldTag = '<script src="/__safar_polyfill.js"></script>';
    for (const f of htmls) {
      try {
        if (fs.statSync(f).size > 3 * 1024 * 1024) continue;
        let h = fs.readFileSync(f, 'utf8');
        if (h.includes(oldTag)) { fs.writeFileSync(f, h.split(oldTag).join(tag)); continue; }
        if (h.includes('/safar_polyfill.js')) continue;
        // يُحقن بعد <head> أو <html> أو <!doctype> حتى لا يتغير وضع العرض (quirks mode)
        const at = [/<head[^>]*>/i, /<html[^>]*>/i, /^\s*<!doctype[^>]*>/i].find((re) => re.test(h));
        h = at ? h.replace(at, (x) => x + tag) : tag + h;
        fs.writeFileSync(f, h);
      } catch { /* تجاهل */ }
    }
    // نظام الحجب الأصلي في Chromium لا يُستعمل (طبقتنا هي المسؤولة): نخفي مجموعات القواعد عنه حتى لا يفهرسها ولا يتعارض معها
    if (m.declarative_net_request) { m.safar_dnr = m.declarative_net_request; delete m.declarative_net_request; }
    // سياسة CSP للإضافة قد تمنع الاتصال بقناة التوافق المحلية (connect-src)، فنسمح بعنوانها فقط
    try {
      const origin = `http://127.0.0.1:${port} ws://127.0.0.1:${port}`;
      const patch = (csp) => {
        if (typeof csp !== 'string' || !csp.trim()) return csp;
        const parts = csp.split(';').map((x) => x.trim()).filter(Boolean);
        const find = (n) => parts.findIndex((x) => x.split(/\s+/)[0].toLowerCase() === n);
        let i = find('connect-src');
        if (i >= 0) { if (!parts[i].includes(`ws://127.0.0.1:${port}`)) parts[i] += ' ' + origin; return parts.join('; '); }
        i = find('default-src');
        if (i >= 0) { parts.push('connect-src ' + parts[i].split(/\s+/).slice(1).join(' ') + ' ' + origin); return parts.join('; '); }
        return csp;
      };
      if (typeof m.content_security_policy === 'string') m.content_security_policy = patch(m.content_security_policy);
      else if (m.content_security_policy && typeof m.content_security_policy === 'object' && m.content_security_policy.extension_pages) {
        m.content_security_policy = Object.assign({}, m.content_security_policy, { extension_pages: patch(m.content_security_policy.extension_pages) });
      }
    } catch { /* تجاهل */ }
    fs.writeFileSync(manifestPath, JSON.stringify(m, null, 2));
    return m;
  }

  /* ───────── سجل الإضافات الحيّة ───────── */
  function register(entry) {
    if (!entry.runtimeId) return;
    const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
    const manifest = readJ(path.join(entry.path, 'manifest.safar-orig.json')) || readJ(path.join(entry.path, 'manifest.json')) || {};
    const perms = new Set([].concat(manifest.permissions || [], manifest.optional_permissions || []));
    live.set(entry.runtimeId, { entry, manifest, perms });
    loadStaticRules(entry.runtimeId);
    // runtime.onInstalled / onStartup: لا يُطلقهما Electron، فنحاكيهما كما يفعل Chrome
    try {
      const f = path.join(dir, 'installed.json'); let inst = {};
      try { inst = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* أول مرة */ }
      const rid = entry.runtimeId; const ver = String(manifest.version || ''); const prev = inst[rid];
      if (prev === undefined) { inst[rid] = ver; toExt(rid, 'runtime.onInstalled', [{ reason: 'install' }], 'sw'); }
      else if (prev !== ver) { inst[rid] = ver; toExt(rid, 'runtime.onInstalled', [{ reason: 'update', previousVersion: prev }], 'sw'); }
      else toExt(rid, 'runtime.onStartup', [], 'sw');
      if (prev !== inst[rid]) fs.writeFileSync(f, JSON.stringify(inst));
    } catch { /* تجاهل */ }
  }
  function unregister(entry) {
    const rid = entry.runtimeId;
    try { offscreen.close(rid); } catch { /* تجاهل */ }
    proxyDrop(rid);
    live.delete(rid); menus.delete(rid); actions.delete(rid); dnr.delete(rid); matched.delete(rid); dnrBadge.delete(rid);
    for (const k of [...ctxs.keys()]) if (k.startsWith(rid + '|')) ctxs.delete(k);
    for (const [k, c] of nativeProcs) if (k.startsWith(rid + ':')) { try { c.kill(); } catch { /* تجاهل */ } nativeProcs.delete(k); }
  }

  /* ───────── الأحداث نحو سياقات الإضافة ───────── */
  const getCtx = (rid, ctx) => {
    const key = rid + '|' + ctx;
    if (!ctxs.has(key)) ctxs.set(key, { rid, queue: [], waiter: null, last: Date.now(), listens: new Map() });
    return ctxs.get(key);
  };
  function push(c, k, a) {
    c.queue.push({ k, a, t: Date.now() });
    if (c.queue.length > 4000) c.queue.shift();
    if (c.waiter) { const w = c.waiter; c.waiter = null; w(); }
  }
  function wake(rid) {
    const c = ctxs.get(rid + '|sw');
    if (c && Date.now() - c.last < 35000) return;
    if (Date.now() - (lastWake.get(rid) || 0) < 10000) return;
    lastWake.set(rid, Date.now());
    try { const sw = mainSes().serviceWorkers; if (sw && sw.startWorkerForScope) sw.startWorkerForScope(`chrome-extension://${rid}/`).catch(() => {}); } catch { /* تجاهل */ }
  }
  function fan(key, args, needPerm) {
    for (const [rid, x] of live) {
      if (!x.entry.enabled) continue;
      if (needPerm && !(needPerm === 'tabs' ? (x.perms.has('tabs') || x.perms.has('activeTab') || (x.manifest.host_permissions || []).length) : x.perms.has(needPerm))) continue;
      const mine = [...ctxs.entries()].filter(([k]) => k.startsWith(rid + '|'));
      if (!mine.length) { const c = getCtx(rid, 'sw'); push(c, key, args); wake(rid); continue; }
      let sw = false;
      for (const [k, c] of mine) { push(c, key, args); if (k.endsWith('|sw')) sw = true; }
      if (!sw) push(getCtx(rid, 'sw'), key, args);
      wake(rid);
    }
  }
  function toExt(rid, key, args, ctxName) {
    if (ctxName) { push(getCtx(rid, ctxName), key, args); return; }
    for (const [k, c] of ctxs) if (k.startsWith(rid + '|')) push(c, key, args);
    if (!ctxs.has(rid + '|sw')) push(getCtx(rid, 'sw'), key, args);
    wake(rid);
  }
  setInterval(() => {
    const now = Date.now();
    for (const [k, c] of ctxs) {
      if (!k.endsWith('|sw') && now - c.last > 90000) ctxs.delete(k);
      else c.queue = c.queue.filter((e) => now - e.t < 10 * 60 * 1000);
    }
    for (const [id, v] of headerMods) if (now - v.t > 60000) headerMods.delete(id);
  }, 60000).unref();

  /* ───────── التبويبات ───────── */
  const isMain = (c) => { try { return c.session === mainSes(); } catch { return false; } };
  const webviews = () => webContents.getAllWebContents().filter((w) => !w.isDestroyed() && w.getType() === 'webview' && isMain(w));
  function activeId() {
    const f = BrowserWindow.getFocusedWindow();
    const p = f && (f.getParentWindow() || f);
    return (p && activeTabs.get(p.id)) || [...activeTabs.values()].pop() || 0;
  }
  function tabObj(c) {
    const id = c.id;
    return { id, index: 0, windowId: 1, active: id === activeId(), highlighted: id === activeId(), pinned: false, audible: false, discarded: false,
      autoDiscardable: true, incognito: false, selected: id === activeId(), url: c.getURL(), title: c.getTitle(), favIconUrl: '',
      status: c.isLoading() ? 'loading' : 'complete', groupId: -1 };
  }
  const tabById = (id) => { const c = webContents.fromId(Number(id)); return c && !c.isDestroyed() && isMain(c) ? c : null; };

  function hookTab(c) {
    if (c.getType() !== 'webview') return;
    const id = c.id;
    const ev = (key, extra) => { if (isMain(c)) fan(key, extra, 'tabs'); };
    const nav = (key, extra) => { if (isMain(c)) fan(key, [Object.assign({ tabId: id, frameId: 0, parentFrameId: -1, processId: 0, timeStamp: Date.now() }, extra)], 'webNavigation'); };
    setTimeout(() => { if (!c.isDestroyed() && isMain(c)) fan('tabs.onCreated', [tabObj(c)], 'tabs'); }, 0);
    c.on('did-start-navigation', (e, url, inPlace, isMainFrame) => {
      if (!(e.isMainFrame ?? isMainFrame) || (e.isSameDocument ?? inPlace)) return;
      const u = e.url ?? url;
      nav('webNavigation.onBeforeNavigate', { url: u });
      ev('tabs.onUpdated', [id, { status: 'loading' }, Object.assign(tabObj(c), { status: 'loading' })]);
    });
    c.on('did-navigate', (e, url) => { nav('webNavigation.onCommitted', { url, transitionType: 'link', transitionQualifiers: [] }); ev('tabs.onUpdated', [id, { url }, tabObj(c)]); });
    c.on('did-navigate-in-page', (e, url, isMainFrame) => { if (isMainFrame !== false) { nav('webNavigation.onHistoryStateUpdated', { url, transitionType: 'link', transitionQualifiers: [] }); ev('tabs.onUpdated', [id, { url }, tabObj(c)]); } });
    c.on('dom-ready', () => nav('webNavigation.onDOMContentLoaded', { url: c.getURL() }));
    c.on('did-finish-load', () => { nav('webNavigation.onCompleted', { url: c.getURL() }); ev('tabs.onUpdated', [id, { status: 'complete' }, tabObj(c)]); });
    c.on('did-fail-load', (e, code, desc, url, isMainFrame) => { if (isMainFrame && code !== -3) nav('webNavigation.onErrorOccurred', { url, error: desc }); });
    c.on('page-title-updated', (e, title) => ev('tabs.onUpdated', [id, { title }, tabObj(c)]));
    c.on('page-favicon-updated', (e, favs) => ev('tabs.onUpdated', [id, { favIconUrl: (favs && favs[0]) || '' }, tabObj(c)]));
    c.once('destroyed', () => { fan('tabs.onRemoved', [id, { windowId: 1, isWindowClosing: false }], 'tabs'); });
  }
  function setActive(winId, wcId) {
    const prev = activeTabs.get(winId);
    activeTabs.set(winId, wcId);
    if (wcId && prev !== wcId) fan('tabs.onActivated', [{ tabId: wcId, windowId: 1 }], 'tabs');
  }

  /* ───────── حالة زر الإضافة (الشارة والعنوان والأيقونة) ───────── */
  const actState = (rid) => { if (!actions.has(rid)) actions.set(rid, { g: {}, tabs: new Map() }); return actions.get(rid); };
  let changedTimer = null;
  const changed = () => { clearTimeout(changedTimer); changedTimer = setTimeout(() => rendererSend('ext-changed'), 80); };
  function actionView(rid, tabId) {
    const x = live.get(rid); const st = actions.get(rid);
    const act = (x && (x.manifest.action || x.manifest.browser_action || x.manifest.page_action)) || {};
    const pick = (k) => { const t = st && tabId && st.tabs.get(tabId); return t && k in t ? t[k] : st && k in st.g ? st.g[k] : undefined; };
    return { badgeText: pick('badgeText') || '', badgeBg: pick('badgeBg') || [95, 99, 104, 255], badgeFg: pick('badgeFg') || [255, 255, 255, 255],
      title: pick('title') || act.default_title || '', icon: pick('icon') || '', popup: pick('popup') !== undefined ? pick('popup') : (act.default_popup || ''),
      enabled: pick('enabled') !== false };
  }

  /* ───────── قوائم الزر الأيمن للإضافات ───────── */
  function menuTemplate(p, contents) {
    const out = [];
    const ctxTypes = new Set(['all', 'page']);
    if (p.selectionText) ctxTypes.add('selection');
    if (p.linkURL) ctxTypes.add('link');
    if (p.isEditable) ctxTypes.add('editable');
    if (p.mediaType === 'image') ctxTypes.add('image');
    if (p.mediaType === 'video') ctxTypes.add('video');
    if (p.mediaType === 'audio') ctxTypes.add('audio');
    const pageUrl = contents.getURL();
    for (const [rid, items] of menus) {
      const x = live.get(rid);
      if (!x || !x.entry.enabled) continue;
      const ok = (it) => {
        if (it.visible === false) return false;
        const cx = [].concat(it.contexts || ['page']);
        if (!cx.some((c) => ctxTypes.has(c) && !(c === 'page' && (p.selectionText || p.linkURL || p.mediaType !== 'none') && false))) return false;
        if (it.documentUrlPatterns && !it.documentUrlPatterns.some((pt) => matchPattern(pt, pageUrl))) return false;
        if (it.targetUrlPatterns && !(p.linkURL || p.srcURL) ? false : (it.targetUrlPatterns && !it.targetUrlPatterns.some((pt) => matchPattern(pt, p.linkURL || p.srcURL || '')))) return false;
        return true;
      };
      const label = (it) => String(it.title || '').replace(/%s/g, (p.selectionText || '').slice(0, 30));
      const build = (it) => {
        if (it.type === 'separator') return { type: 'separator' };
        const kids = [...items.values()].filter((k) => k.parentId === it.id && ok(k)).map(build);
        const base = { label: label(it), enabled: it.enabled !== false };
        if (kids.length) return Object.assign(base, { submenu: kids });
        return Object.assign(base, it.type === 'checkbox' || it.type === 'radio' ? { type: it.type, checked: !!it.checked } : {}, {
          click: (mi) => {
            if (it.type === 'checkbox' || it.type === 'radio') it.checked = mi.checked;
            toExt(rid, 'contextMenus.onClicked', [{ menuItemId: it.id, parentMenuItemId: it.parentId, pageUrl, linkUrl: p.linkURL || undefined, srcUrl: p.srcURL || undefined,
              selectionText: p.selectionText || undefined, editable: !!p.isEditable, frameUrl: p.frameURL || undefined, mediaType: p.mediaType !== 'none' ? p.mediaType : undefined,
              checked: !!it.checked, wasChecked: !it.checked }, tabObj(contents)]);
          } });
      };
      const tops = [...items.values()].filter((it) => !it.parentId && ok(it));
      if (!tops.length) continue;
      const nodes = tops.map(build);
      out.push(nodes.length === 1 && nodes[0].type !== 'separator' ? nodes[0] : { label: x.entry.name, submenu: nodes });
    }
    return out;
  }

  /* ───────── DNR: قواعد حظر وتحويل الطلبات ───────── */
  const dnrFile = (key) => path.join(dir, 'dnr', key + '.json');
  function urlFilterRegex(f, cs) {
    let s = String(f); let pre = ''; let post = '';
    if (s.startsWith('||')) { pre = '^[a-z][a-z0-9+.-]*:\\/\\/(?:[^\\/?#]*\\.)?'; s = s.slice(2); }
    else if (s.startsWith('|')) { pre = '^'; s = s.slice(1); }
    if (s.endsWith('|')) { post = '$'; s = s.slice(0, -1); }
    const body = s.replace(/[.+?${}()|[\]\\]/g, '\\$&').replace(/\^/g, '(?:[^\\w\\-.%]|$)').replace(/\*/g, '.*');
    return new RegExp(pre + body + post, cs ? '' : 'i');
  }
  // أطول مقطع حروف/أرقام محاط بفواصل صريحة في النمط: يُستخدم كمفتاح فهرسة سريع (كما في مانعات الإعلانات)
  function safeToken(f) {
    let s = f; if (s.startsWith('||')) s = s.slice(2); else if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    let best = '';
    const re = /[A-Za-z0-9]+/g; let m;
    while ((m = re.exec(s))) {
      const before = m.index > 0 ? s[m.index - 1] : '*'; const after = m.index + m[0].length < s.length ? s[m.index + m[0].length] : '*';
      if (before === '*' || after === '*') continue;
      if (m[0].length >= 3 && m[0].length > best.length) best = m[0];
    }
    return best.toLowerCase();
  }
  function compileRule(r, rs) {
    const c = r.condition || {}; const o = { id: r.id, rs: rs || '_dynamic', priority: r.priority || 1, action: r.action || {}, c, domainKey: '' };
    try {
      if (c.regexFilter) o.re = new RegExp(c.regexFilter, c.isUrlFilterCaseSensitive ? '' : 'i');
      else if (c.urlFilter) {
        o.re = urlFilterRegex(c.urlFilter, c.isUrlFilterCaseSensitive);
        const m = /^\|\|([a-z0-9.-]+)(?:[\^/*?|:]|$)/i.exec(c.urlFilter);
        if (m && !/\*/.test(m[1])) o.domainKey = m[1].toLowerCase();
      }
    } catch { return null; }
    if (!o.domainKey && c.urlFilter && !c.regexFilter) {
      o.token = safeToken(String(c.urlFilter));
      // أطول جزء حرفي في النمط: فحص includes سريع قبل التعبير النمطي (يمنع بطء القواعد العامة)
      let lit = '';
      for (const m of String(c.urlFilter).replace(/^\|\|?/, '').replace(/\|$/, '').split(/[*^]/)) if (m.length > lit.length) lit = m;
      if (lit.length >= 3) { o.litCs = !!c.isUrlFilterCaseSensitive; o.lit = o.litCs ? lit : lit.toLowerCase(); }
    }
    o.types = c.resourceTypes ? new Set(c.resourceTypes) : null;
    o.xtypes = c.excludedResourceTypes ? new Set(c.excludedResourceTypes) : null;
    if (!o.types && !o.xtypes) o.xtypes = new Set(['main_frame']);
    return o;
  }
  function rebuildDnr(rid) {
    const d = dnr.get(rid); if (!d) return;
    const all = [];
    for (const [id, rules] of d.rulesets) if (d.enabled.has(id)) { const off = d.disabled && d.disabled.get(id); for (const r of rules) if (!off || !off.has(r.id)) all.push([r, id]); }
    for (const r of d.dynamic) all.push([r, '_dynamic']);
    for (const r of d.session) all.push([r, '_session']);
    d.index = { byDomain: new Map(), byToken: new Map(), generic: [] };
    d.count = all.length;
    for (const [r, rs] of all) {
      const cr = compileRule(r, rs); if (!cr) continue;
      if (cr.domainKey) { if (!d.index.byDomain.has(cr.domainKey)) d.index.byDomain.set(cr.domainKey, []); d.index.byDomain.get(cr.domainKey).push(cr); }
      else if (cr.token) { if (!d.index.byToken.has(cr.token)) d.index.byToken.set(cr.token, []); d.index.byToken.get(cr.token).push(cr); }
      else d.index.generic.push(cr);
    }
    diagAdd(rid, 'info', `DNR: ${all.length} قاعدة محمّلة (${d.enabled.size} مجموعة ثابتة مفعّلة، ${d.dynamic.length} ديناميكية، ${d.session.length} جلسة)`);
  }
  function loadStaticRules(rid) {
    const x = live.get(rid); if (!x) return;
    const perm = x.perms.has('declarativeNetRequest') || x.perms.has('declarativeNetRequestWithHostAccess') || x.perms.has('declarativeNetRequestFeedback');
    const res = (x.manifest.declarative_net_request || {}).rule_resources || [];
    if (!perm && !res.length) return;
    const d = { rulesets: new Map(), enabled: new Set(), dynamic: [], session: [], index: null };
    for (const rs of res) {
      try {
        const p = path.resolve(x.entry.path, String(rs.path).replace(/^\/+/, ''));
        if (!p.startsWith(path.resolve(x.entry.path) + path.sep)) continue;
        d.rulesets.set(rs.id, JSON.parse(fs.readFileSync(p, 'utf8')));
        if (rs.enabled) d.enabled.add(rs.id);
      } catch { /* قاعدة تالفة */ }
    }
    try { d.dynamic = JSON.parse(fs.readFileSync(dnrFile(x.entry.key), 'utf8')); } catch { /* لا قواعد محفوظة */ }
    dnr.set(rid, d); rebuildDnr(rid);
  }
  function dnrMatch(r, ctx) {
    const c = r.c;
    if (r.lit && !(r.litCs ? ctx.url : ctx.lurl).includes(r.lit)) return false;
    if (r.re && !r.re.test(ctx.url)) return false;
    if (r.types && !r.types.has(ctx.type)) return false;
    if (r.xtypes && r.xtypes.has(ctx.type)) return false;
    if (c.requestMethods && !c.requestMethods.includes(ctx.method)) return false;
    if (c.excludedRequestMethods && c.excludedRequestMethods.includes(ctx.method)) return false;
    const inDom = (list, h) => list.some((d) => h === d || h.endsWith('.' + d));
    if (c.requestDomains && !inDom(c.requestDomains, ctx.host)) return false;
    if (c.excludedRequestDomains && inDom(c.excludedRequestDomains, ctx.host)) return false;
    const init = c.initiatorDomains || c.domains; const xinit = c.excludedInitiatorDomains || c.excludedDomains;
    if (init && !(ctx.initiator && inDom(init, ctx.initiator))) return false;
    if (xinit && ctx.initiator && inDom(xinit, ctx.initiator)) return false;
    if (c.tabIds && !c.tabIds.includes(ctx.tabId)) return false;
    if (c.excludedTabIds && c.excludedTabIds.includes(ctx.tabId)) return false;
    if (c.domainType === 'thirdParty' && !ctx.third) return false;
    if (c.domainType === 'firstParty' && ctx.third) return false;
    return true;
  }
  const allowAll = new Map();    // تبويب -> السماح بكل الطلبات (allowAllRequests)
  const matched = new Map();     // rid -> آخر القواعد المطابقة (لـ getMatchedRules)
  const dnrBadge = new Map();    // rid -> عدّاد لكل تبويب عند تفعيل displayActionCountAsBadgeText
  function recordMatch(best, d, ctx) {
    const rid = best.rid; if (best.action.type === 'allow' || best.action.type === 'allowAllRequests') return;
    let a = matched.get(rid); if (!a) { a = []; matched.set(rid, a); }
    a.push({ rule: { ruleId: best.id, rulesetId: best.rs }, tabId: ctx.tabId || -1, timeStamp: Date.now(), url: d.url, type: ctx.type });
    if (a.length > 2000) a.splice(0, 500);
    const st = dnrBadge.get(rid);
    if (st && ctx.tabId && best.action.type !== 'modifyHeaders') {
      st.set(ctx.tabId, (st.get(ctx.tabId) || 0) + 1);
      const ac = actState(rid); if (!ac.tabs.has(ctx.tabId)) ac.tabs.set(ctx.tabId, {});
      ac.tabs.get(ctx.tabId).badgeText = String(st.get(ctx.tabId)); changed();
    }
    const key = 'declarativeNetRequest.onRuleMatchedDebug';
    for (const [k, c] of ctxs) if (k.startsWith(rid + '|') && c.listens && c.listens.has(key)) {
      toExt(rid, key, [{ request: { url: d.url, tabId: ctx.tabId || -1, type: ctx.type, method: ctx.method.toUpperCase(), frameId: 0, requestId: String(d.id) }, rule: { ruleId: best.id, rulesetId: best.rs } }]);
      break;
    }
  }
  function extPageFor(rid, href) {
    const base = String(href || '').split('#')[0].split('?')[0];
    const pages = webContents.getAllWebContents().filter((w) => { try { return !w.isDestroyed() && extIdOf(w.getURL()) === rid; } catch { return false; } });
    return pages.find((w) => w.getURL().split('#')[0].split('?')[0] === base) || (/^chrome-extension:\/\/[a-p]{32}\/.*\.html?$/i.test(base) ? pages[0] : null) || null;
  }
  const RANK = { allow: 4, allowAllRequests: 4, block: 3, redirect: 2, upgradeScheme: 2, modifyHeaders: 1 };
  function dnrEvaluate(d) {
    if (!dnr.size) return null;
    let u; try { u = new URL(d.url); } catch { return null; }
    if (!/^(https?|wss?):$/.test(u.protocol)) return null;
    let initiator = '';
    try { initiator = new URL((d.resourceType === 'mainFrame' ? d.referrer : (d.webContents && d.webContents.getURL())) || d.referrer || '').hostname; } catch { /* تجاهل */ }
    const host = u.hostname.toLowerCase();
    const ctx = { tabId: d.webContentsId, url: d.url, lurl: d.url.toLowerCase(), host, type: TYPE_MAP[d.resourceType] || 'other', method: String(d.method || 'GET').toLowerCase(), initiator,
      third: !!initiator && siteOf(initiator) !== siteOf(host) };
    const aa = allowAll.get(d.webContentsId);
    if (aa && ctx.type !== 'main_frame' && Date.now() - aa.t < 6 * 3600 * 1000) return null;
    if (ctx.type === 'main_frame') allowAll.delete(d.webContentsId);
    const urlTokens = [...new Set(d.url.slice(0, 2000).toLowerCase().match(/[a-z0-9]+/g) || [])];
    let best = null; const mods = { req: [], res: [] };
    for (const [rid, dd] of dnr) {
      if (!live.get(rid) || !live.get(rid).entry.enabled || !dd.index) continue;
      const cands = [];
      const parts = host.split('.');
      for (let i = 0; i < parts.length; i++) { const l = dd.index.byDomain.get(parts.slice(i).join('.')); if (l) cands.push(l); }
      cands.push(dd.index.generic);
      for (const tk of urlTokens) { const l = dd.index.byToken.get(tk); if (l) cands.push(l); }
      for (const list of cands) for (const r of list) {
        if (!dnrMatch(r, ctx)) continue;
        if (r.action.type === 'modifyHeaders') { mods.req.push(...(r.action.requestHeaders || [])); mods.res.push(...(r.action.responseHeaders || [])); continue; }
        if (!best || r.priority > best.priority || (r.priority === best.priority && (RANK[r.action.type] || 0) > (RANK[best.action.type] || 0))) best = Object.assign({ rid }, r);
      }
    }
    if (mods.req.length || mods.res.length) headerMods.set(d.id, Object.assign(mods, { t: Date.now() }));
    if (best && best.action.type === 'allowAllRequests' && (ctx.type === 'main_frame' || ctx.type === 'sub_frame') && d.webContentsId) allowAll.set(d.webContentsId, { rid: best.rid, t: Date.now(), host });
    if (!best) return null;
    recordMatch(best, d, ctx);
    const a = best.action;
    if (a.type === 'block') return { cancel: true };
    if (a.type === 'upgradeScheme' && u.protocol === 'http:') { u.protocol = 'https:'; return { redirectURL: u.toString() }; }
    if (a.type === 'redirect' && a.redirect) {
      const rd = a.redirect;
      if (rd.url) return { redirectURL: rd.url };
      if (rd.extensionPath) return { redirectURL: `chrome-extension://${best.rid}/${String(rd.extensionPath).replace(/^\/+/, '')}` };
      if (rd.regexSubstitution && best.re) return { redirectURL: d.url.replace(best.re, String(rd.regexSubstitution).replace(/\\(\d)/g, '$$$1')) };
      if (rd.transform) {
        const t = rd.transform; const n = new URL(d.url);
        if (t.scheme) n.protocol = t.scheme + ':'; if (t.host) n.hostname = t.host; if (t.port !== undefined) n.port = t.port;
        if (t.path !== undefined) n.pathname = t.path; if (t.query !== undefined) n.search = t.query; if (t.fragment !== undefined) n.hash = t.fragment;
        if (t.username !== undefined) n.username = t.username; if (t.password !== undefined) n.password = t.password;
        return { redirectURL: n.toString() };
      }
    }
    return null;
  }
  function applyHeaderMods(id, headers, kind) {
    const m = headerMods.get(id); if (!m) return;
    for (const mod of m[kind === 'req' ? 'req' : 'res']) {
      const key = Object.keys(headers).find((k) => k.toLowerCase() === String(mod.header).toLowerCase());
      if (mod.operation === 'remove') { if (key) delete headers[key]; }
      else if (mod.operation === 'set') { if (key) delete headers[key]; headers[mod.header] = kind === 'req' ? mod.value : [mod.value]; }
      else if (mod.operation === 'append') { if (kind === 'req') headers[key || mod.header] = (key ? headers[key] + ', ' : '') + mod.value; else (headers[key || mod.header] = headers[key || mod.header] || []).push(mod.value); }
    }
  }

  /* ───────── webRequest (مراقبة) ───────── */
  const wrFlat = () => { const l = []; for (const c of ctxs.values()) for (const [k, v] of c.listens) if (k.startsWith('webRequest.')) l.push({ c, k, v }); return l; };
  let wrCache = []; let wrAt = 0;
  function hasWebRequest() { if (Date.now() - wrAt > 1000) { wrCache = wrFlat(); wrAt = Date.now(); } return wrCache.length > 0; }
  function webRequest(stage, d, extra) {
    if (stage === 'onHeadersReceived' && d.url) { hdrTime.set(d.url, d.timestamp); if (hdrTime.size > 400) hdrTime.delete(hdrTime.keys().next().value); }
    if (!hasWebRequest()) return;
    const key = 'webRequest.' + stage;
    const type = TYPE_MAP[d.resourceType] || 'other';
    for (const { c, k, v } of wrCache) {
      if (k !== key) continue;
      const f = v.filter || {};
      if (f.urls && f.urls.length && !f.urls.some((p) => matchPattern(p, d.url))) continue;
      if (f.types && f.types.length && !f.types.includes(type)) continue;
      if (f.tabId !== undefined && f.tabId !== d.webContentsId) continue;
      const x = live.get(c.rid); if (!x || !x.entry.enabled || !hostOk(x, d.url)) continue;
      const det = { requestId: String(d.id), url: d.url, method: d.method, frameId: d.resourceType === 'mainFrame' ? 0 : 1, parentFrameId: -1, tabId: d.webContentsId || -1,
        type, timeStamp: d.timestamp, initiator: d.referrer || undefined };
      const spec = v.extra || [];
      if (extra && extra.requestHeaders && (spec.includes('requestHeaders') || spec.includes('extraHeaders'))) det.requestHeaders = Object.entries(extra.requestHeaders).map(([name, value]) => ({ name, value: String(value) }));
      if (extra && extra.responseHeaders && (spec.includes('responseHeaders') || spec.includes('extraHeaders'))) det.responseHeaders = Object.entries(extra.responseHeaders).map(([name, value]) => ({ name, value: [].concat(value).join(', ') }));
      if (d.statusCode) { det.statusCode = d.statusCode; det.statusLine = d.statusLine || ''; }
      if (d.ip) det.ip = d.ip;
      if (d.error) det.error = d.error;
      if (d.fromCache !== undefined) det.fromCache = d.fromCache;
      push(c, key, [det]);
    }
  }

  /* ───────── التنزيلات ───────── */
  // وقت بدء التنزيل كما يراه Chrome: بعد ترويسات استجابته مباشرة (IDM يطابق التنزيل بطلبه بفارق أقل من 50ms)
  const hdrTime = new Map();
  const dlStart = (item) => {
    const s = item.getStartTime() * 1000; const h = hdrTime.get(item.getURL());
    return new Date(h && Math.abs(s - h) < 10000 ? h + 1 : s).toISOString();
  };
  const dlObj = (id, item, state) => ({ id, url: item.getURL(), finalUrl: item.getURL(), referrer: '', filename: item.getSavePath() || item.getFilename(), incognito: false, danger: 'safe',
    mime: item.getMimeType(), startTime: dlStart(item), state: state || 'in_progress', paused: false, canResume: false,
    bytesReceived: item.getReceivedBytes(), totalBytes: item.getTotalBytes(), fileSize: item.getTotalBytes(), exists: true });
  function hasDownloadListener() { for (const c of ctxs.values()) if (c.listens.has('downloads.onCreated') || c.listens.has('downloads.onDeterminingFilename')) return true; return false; }
  // onDeterminingFilename: يتوقف التنزيل حتى تردّ كل الإضافات المستمعة (suggest) أو تلغيه — كما في Chrome
  const dlHold = new Map();
  function holdForNames(id, item) {
    const n = [...ctxs.values()].filter((c) => c.listens.has('downloads.onDeterminingFilename')).length;
    if (!n) return;
    item.__hold = true; try { item.pause(); } catch { /* تجاهل */ }
    const done = () => {
      const h = dlHold.get(id); if (!h) return;
      clearTimeout(h.timer); dlHold.delete(id); item.__hold = false;
      try { if (!item.__extPaused && item.getState() === 'progressing' && item.isPaused()) item.resume(); } catch { /* تجاهل */ }
    };
    dlHold.set(id, { left: n, done, timer: setTimeout(done, 60000) });
    item.once('done', done);
    setImmediate(() => fan('downloads.onDeterminingFilename', [dlObj(id, item)], 'downloads'));
  }
  function onDownload(item) {
    const id = nextDl++;
    downloadsById.set(id, item);
    item.__eid = id;
    if (hasDownloadListener()) {
      fan('downloads.onCreated', [dlObj(id, item)], 'downloads');
      item.on('updated', (e, st) => { if (st === 'interrupted') fan('downloads.onChanged', [{ id, state: { previous: 'in_progress', current: 'interrupted' } }], 'downloads'); });
      item.once('done', (e, st) => fan('downloads.onChanged', [{ id, state: { previous: 'in_progress', current: st === 'completed' ? 'complete' : 'interrupted' } }], 'downloads'));
      holdForNames(id, item);
    }
    return id;
  }

  /* ───────── Native Messaging ───────── */
  // معرّف الإضافة كما في Chrome: من المتجر، أو من المفتاح العام في manifest (تثبيت من مجلد)
  function sidOf(x) {
    let sid = (x && x.entry && x.entry.storeId) || '';
    if (!sid && x && x.manifest && typeof x.manifest.key === 'string') {
      try { sid = crypto.createHash('sha256').update(Buffer.from(x.manifest.key, 'base64')).digest('hex').slice(0, 32).replace(/[0-9a-f]/g, (ch) => String.fromCharCode(97 + parseInt(ch, 16))); } catch { sid = ''; }
    }
    return /^[a-p]{32}$/.test(sid) ? sid : '';
  }
  // ترويسة Origin لطلبات الإضافة (منها WebSocket): بمعرّفها في Chrome، فبرامج مثل IDM تتحقق منه
  function chromeOrigin(origin) {
    const m = /^chrome-extension:\/\/([a-p]{32})\/?$/.exec(String(origin || ''));
    if (!m) return '';
    const x = live.get(m[1]); const sid = x ? sidOf(x) : '';
    return sid && sid !== m[1] ? 'chrome-extension://' + sid : '';
  }
  function findNativeHost(name) {
    const files = [];
    if (process.platform === 'win32') {
      for (const hive of ['HKCU', 'HKLM']) for (const v of ['Google\\Chrome', 'Chromium', 'Microsoft\\Edge', 'BraveSoftware\\Brave-Browser']) {
        try {
          const out = execFileSync('reg', ['query', `${hive}\\Software\\${v}\\NativeMessagingHosts\\${name}`, '/ve'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
          const m = out.match(/REG_SZ\s+(.+?)\s*$/m); if (m) files.push(m[1].trim());
        } catch { /* غير موجود */ }
      }
    } else {
      const h = os.homedir();
      for (const d of [path.join(h, '.config/google-chrome/NativeMessagingHosts'), path.join(h, '.config/chromium/NativeMessagingHosts'),
        '/etc/opt/chrome/native-messaging-hosts', '/etc/chromium/native-messaging-hosts']) files.push(path.join(d, name + '.json'));
    }
    for (const f of files) {
      try {
        const m = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (m.name === name && m.path) return { path: path.resolve(path.dirname(f), m.path), allowed: m.allowed_origins || [] };
      } catch { /* جرّب التالي */ }
    }
    return null;
  }
  function spawnHost(c, name, onMsg, onEnd) {
    const x = live.get(c.rid);
    if (!x) throw new Error('Extension is not active');
    if (!x.perms.has('nativeMessaging')) throw new Error('Permission "nativeMessaging" is required');
    if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(name)) throw new Error('Invalid native host name');
    const host = findNativeHost(name);
    if (!host) throw new Error('Specified native messaging host not found.');
    const sid = sidOf(x);
    const origin = sid ? `chrome-extension://${sid}/` : '';
    if (!origin || !host.allowed.includes(origin)) throw new Error('Access to the specified native messaging host is forbidden.');
    const child = spawn(host.path, [origin], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, shell: /\.(bat|cmd)$/i.test(host.path) });
    let buf = Buffer.alloc(0);
    child.stdout.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 4) {
        const len = buf.readUInt32LE(0);
        if (len > 1024 * 1024) { try { child.kill(); } catch { /* تجاهل */ } return; }
        if (buf.length < 4 + len) break;
        const body = buf.subarray(4, 4 + len); buf = buf.subarray(4 + len);
        try { onMsg(JSON.parse(body.toString('utf8'))); } catch { /* رسالة غير صالحة */ }
      }
    });
    child.on('exit', onEnd); child.on('error', onEnd);
    return child;
  }
  const frame = (msg) => { const j = Buffer.from(JSON.stringify(msg), 'utf8'); const h = Buffer.alloc(4); h.writeUInt32LE(j.length, 0); return Buffer.concat([h, j]); };

  /* ───────── معالجات النداءات ───────── */
  const cookieOut = (c) => ({ name: c.name, value: c.value, domain: c.domain, hostOnly: !!c.hostOnly, path: c.path, secure: !!c.secure, httpOnly: !!c.httpOnly,
    sameSite: c.sameSite || 'unspecified', session: !!c.session, expirationDate: c.expirationDate, storeId: '0' });
  const needPerm = (x, p) => { if (!x.perms.has(p)) throw new Error(`Permission "${p}" is required`); };
  const cookieUrlOk = (x, c) => hostOk(x, `${c.secure ? 'https' : 'http'}://${String(c.domain).replace(/^\./, '')}${c.path || '/'}`);


  /* ───────── مفضلة المتصفح كشجرة Chrome ───────── */
  const bmPid = (b) => (!b.parent || b.parent === 'bar') ? '1' : b.parent === 'other' ? '2' : String(b.parent);
  const bmNodes = () => {
    const cnt = {};
    return stores.getBookmarks().map((b) => {
      const pid = bmPid(b); const index = cnt[pid] || 0; cnt[pid] = index + 1;
      const n = { id: String(b.id), parentId: pid, index, title: b.title || '', dateAdded: b.u || 0 };
      if (b.type === 'folder') n.dateGroupModified = b.u || 0; else n.url = b.url;
      return n;
    });
  };
  const bmKids = (pid) => bmNodes().filter((n) => n.parentId === pid).map((n) => (n.url === undefined ? { ...n, children: bmKids(n.id) } : n));
  const bmTree = () => ({ id: '0', title: '', dateAdded: 0, children: [
    { id: '1', parentId: '0', index: 0, title: 'Bookmarks bar', dateAdded: 0, children: bmKids('1') },
    { id: '2', parentId: '0', index: 1, title: 'Other bookmarks', dateAdded: 0, children: bmKids('2') }] });
  const flatNodes = () => { const t = bmTree(); return [t, ...t.children, ...bmNodes()]; };
  const bmSub = (id) => { const t = bmTree(); if (id === '0') return t; const f = t.children.find((c) => c.id === id); if (f) return f; const n = bmNodes().find((x) => x.id === id); return n ? (n.url === undefined ? { ...n, children: bmKids(n.id) } : n) : null; };

  // مصادقة الوكيل: نسأل الإضافة صاحبة الوكيل عبر webRequest.onAuthRequired ونعيد بيانات الاعتماد
  const authPending = new Map(); const authCache = new Map(); let authSeq = 0;
  function proxyAuth(info) {
    return new Promise((resolve) => {
      if (!proxyState) return resolve(null);
      const rid = proxyState.rid; const x = live.get(rid);
      if (!x || !x.entry.enabled) return resolve(null);
      const ck = `${info.host}:${info.port}`; const hit = authCache.get(ck);
      if (hit && Date.now() - hit.t < 10 * 60000 && !info.retry) return resolve(hit.cred);
      const id = String(++authSeq);
      const t = setTimeout(() => { authPending.delete(id); diagAdd(rid, 'warn', `طلب مصادقة الوكيل ${ck}: لم تردّ الإضافة`); resolve(null); }, 9000);
      authPending.set(id, (r) => { clearTimeout(t); const cred = r && r.authCredentials ? r.authCredentials : null; if (cred) authCache.set(ck, { cred, t: Date.now() }); else diagAdd(rid, 'warn', `طلب مصادقة الوكيل ${ck}: لم تُرسل الإضافة بيانات اعتماد`); resolve(cred); });
      toExt(rid, 'webRequest.onAuthRequired', [{ requestId: 'auth' + id, __authId: id, url: info.url || '', method: 'GET', frameId: 0, parentFrameId: -1, tabId: -1, type: 'main_frame', timeStamp: Date.now(),
        isProxy: true, scheme: info.scheme || 'basic', realm: info.realm || '', challenger: { host: info.host, port: info.port }, responseHeaders: [], statusCode: 407, statusLine: 'HTTP/1.1 407 Proxy Authentication Required' }]);
    });
  }
  function proxyAuthClear() { authCache.clear(); }

  // chrome.proxy: إعداد واحد نشط (آخر إضافة ضبطته)، ويُحفظ بين التشغيلات
  let proxyState = null;   // { rid, value }
  try { proxyState = JSON.parse(fs.readFileSync(proxy.file, 'utf8')); } catch { /* لا إعداد */ }
  const saveProxy = () => { try { if (proxyState) fs.writeFileSync(proxy.file, JSON.stringify(proxyState)); else fs.rmSync(proxy.file, { force: true }); } catch { /* تجاهل */ } };
  function proxyRestore(early) { if (!proxyState) return; if (early || live.has(proxyState.rid)) proxy.apply(proxyState.value); else { proxyState = null; saveProxy(); proxy.apply(null); } }
  function proxyDrop(rid) { if (proxyState && proxyState.rid === rid) { proxyState = null; saveProxy(); proxy.apply(null); } }

  const H = {
    'tabs.activeId': () => activeId(),
    'tabs.list': () => webviews().map(tabObj),
    'tabs.create': (c, [p]) => { rendererSend('ext-tab-cmd', { cmd: 'create', url: p.url || null, active: p.active !== false }); return { id: -1, windowId: 1, index: 0, active: p.active !== false, url: p.url || '', pinned: false, incognito: false, highlighted: false }; },
    'tabs.update': (c, [id, p]) => {
      const t = tabById(id || activeId()); if (!t) throw new Error('No tab with id: ' + id);
      rendererSend('ext-tab-cmd', { cmd: 'update', wcId: t.id, url: p.url, active: p.active });
      return tabObj(t);
    },
    'tabs.remove': (c, [ids]) => { rendererSend('ext-tab-cmd', { cmd: 'remove', wcIds: ids }); },
    'tabs.reload': (c, [id]) => { const t = tabById(id || activeId()); if (t) t.reload(); },
    'tabs.nav': (c, [id, dir2]) => { const t = tabById(id || activeId()); if (t) { if (dir2 === 'back') t.navigationHistory.goBack(); else t.navigationHistory.goForward(); } },
    'tabs.duplicate': (c, [id]) => { const t = tabById(id); if (t) rendererSend('ext-tab-cmd', { cmd: 'create', url: t.getURL(), active: true }); },
    'windows.create': (c, [urls, o]) => { (urls.length ? urls : [null]).forEach((u, i) => rendererSend('ext-tab-cmd', { cmd: 'create', url: u, active: i === 0 && o.focused !== false })); },
    'webNavigation.getFrame': (c, [d]) => { const t = tabById(d.tabId); return t ? { errorOccurred: false, url: t.getURL(), parentFrameId: -1, documentId: '', documentLifecycle: 'active', frameType: 'outermost_frame' } : null; },
    'webNavigation.getAllFrames': (c, [d]) => { const t = tabById(d.tabId); return t ? [{ errorOccurred: false, frameId: 0, parentFrameId: -1, processId: 0, url: t.getURL() }] : null; },

    // كوكيز
    'cookies.get': async (c, [d]) => {
      const x = live.get(c.rid); needPerm(x, 'cookies');
      if (!hostOk(x, d.url)) throw new Error('No host permission for ' + d.url);
      const l = await mainSes().cookies.get({ url: d.url, name: d.name });
      return l[0] ? cookieOut(l[0]) : null;
    },
    'cookies.getAll': async (c, [d]) => {
      const x = live.get(c.rid); needPerm(x, 'cookies');
      const f = {}; for (const k of ['url', 'name', 'domain', 'path', 'secure', 'session']) if (d[k] !== undefined) f[k] = d[k];
      if (d.url && !hostOk(x, d.url)) throw new Error('No host permission for ' + d.url);
      return (await mainSes().cookies.get(f)).filter((k) => cookieUrlOk(x, k)).map(cookieOut);
    },
    'cookies.set': async (c, [d]) => {
      const x = live.get(c.rid); needPerm(x, 'cookies');
      if (!hostOk(x, d.url)) throw new Error('No host permission for ' + d.url);
      const o = { url: d.url, name: d.name || '', value: d.value || '', domain: d.domain, path: d.path, secure: d.secure, httpOnly: d.httpOnly, expirationDate: d.expirationDate };
      if (d.sameSite && d.sameSite !== 'unspecified') o.sameSite = d.sameSite;
      await mainSes().cookies.set(o);
      const l = await mainSes().cookies.get({ url: d.url, name: o.name });
      return l[0] ? cookieOut(l[0]) : null;
    },
    'cookies.remove': async (c, [d]) => {
      const x = live.get(c.rid); needPerm(x, 'cookies');
      if (!hostOk(x, d.url)) throw new Error('No host permission for ' + d.url);
      await mainSes().cookies.remove(d.url, d.name);
      return { url: d.url, name: d.name, storeId: '0' };
    },

    // إشعارات
    'notifications.create': (c, [id, o]) => {
      const x = live.get(c.rid); needPerm(x, 'notifications');
      let body = o.message || '';
      if (o.type === 'list' && Array.isArray(o.items)) body = o.items.map((i) => `${i.title}: ${i.message}`).join('\n');
      const n = new Notification({ title: o.title || x.entry.name, body, silent: !!o.silent,
        icon: o.iconUrl && /^data:/.test(o.iconUrl) ? nativeImage.createFromDataURL(o.iconUrl) : undefined });
      const key = c.rid + ':' + id;
      const old = x.notes && x.notes.get(id); if (old) { try { old.close(); } catch { /* تجاهل */ } }
      x.notes = x.notes || new Map(); x.notes.set(id, n);
      n.on('click', () => toExt(c.rid, 'notifications.onClicked', [id]));
      n.on('close', () => { x.notes.delete(id); toExt(c.rid, 'notifications.onClosed', [id, true]); });
      n.show();
      return key;
    },
    'notifications.clear': (c, [id]) => { const x = live.get(c.rid); const n = x.notes && x.notes.get(id); if (n) { x.notes.delete(id); try { n.close(); } catch { /* تجاهل */ } return true; } return false; },
    'notifications.getAll': (c) => { const x = live.get(c.rid); const r = {}; if (x.notes) for (const k of x.notes.keys()) r[k] = true; return r; },

    // تنزيلات
    'downloads.download': async (c, [o]) => {
      const x = live.get(c.rid); needPerm(x, 'downloads');
      if (!/^https?:\/\//i.test(String(o.url))) throw new Error('Invalid URL');
      const before = nextDl;
      const got = new Promise((res) => {
        const t = setTimeout(() => res(-1), 8000);
        const h = (e, item) => { if (item.__eid && item.__eid >= before) { clearTimeout(t); mainSes().removeListener('will-download', h); res(item.__eid); } };
        mainSes().on('will-download', h);
      });
      if (o.filename) pendingNames.push(String(o.filename).replace(/^.*[\\/]/, ''));
      mainSes().downloadURL(o.url);
      const id = await got;
      if (id < 0) throw new Error('Download failed to start');
      return id;
    },
    'downloads.search': (c, [q]) => {
      const x = live.get(c.rid); needPerm(x, 'downloads');
      const out = [];
      for (const [id, it] of downloadsById) {
        if (q.id !== undefined && q.id !== id) continue;
        if (q.url && q.url !== it.getURL()) continue;
        const st = it.isPaused() ? 'in_progress' : it.getState() === 'completed' ? 'complete' : it.getState() === 'progressing' ? 'in_progress' : 'interrupted';
        if (q.state && q.state !== st) continue;
        out.push(dlObj(id, it, st));
      }
      return out;
    },
    'downloads.pause': (c, [id]) => { const it = downloadsById.get(id); if (!it) throw new Error('Download not found'); it.__extPaused = true; try { it.pause(); } catch { /* تجاهل */ } },
    'downloads.resume': (c, [id]) => { const it = downloadsById.get(id); if (!it) throw new Error('Download not found'); it.__extPaused = false; if (!it.__hold) { try { it.resume(); } catch { /* تجاهل */ } } },
    'downloads.suggest': (c, [id]) => { const h = dlHold.get(id); if (h && --h.left <= 0) h.done(); return null; },
    'downloads.cancel': (c, [id]) => { const it = downloadsById.get(id); if (it) { try { it.__extCancel = true; it.cancel(); } catch { /* تجاهل */ } } },
    'downloads.erase': (c, [q]) => { const ids = []; for (const id of [...downloadsById.keys()]) if (q.id === undefined || q.id === id) { ids.push(id); downloadsById.delete(id); } return ids; },
    'downloads.show': (c, [id]) => { const it = downloadsById.get(id); if (it && it.getSavePath()) shell.showItemInFolder(it.getSavePath()); },
    'downloads.open': (c, [id]) => { const it = downloadsById.get(id); if (it && it.getSavePath()) shell.openPath(it.getSavePath()); },
    'downloads.showDefaultFolder': () => shell.openPath(app.getPath('downloads')),

    // قوائم الزر الأيمن
    'contextMenus.create': (c, [p]) => { if (!menus.has(c.rid)) menus.set(c.rid, new Map()); if (menus.get(c.rid).has(p.id)) throw new Error('Cannot create item with duplicate id ' + p.id); menus.get(c.rid).set(p.id, p); },
    'contextMenus.update': (c, [id, p]) => { const m = menus.get(c.rid); if (!m || !m.has(id)) throw new Error('Cannot find menu item with id ' + id); Object.assign(m.get(id), p); },
    'contextMenus.remove': (c, [id]) => { const m = menus.get(c.rid); if (!m || !m.has(id)) throw new Error('Cannot find menu item with id ' + id); m.delete(id); for (const [k, v] of m) if (v.parentId === id) m.delete(k); },
    'contextMenus.removeAll': (c) => { menus.delete(c.rid); },

    // زر الإضافة
    'action.set': (c, [k, v, tabId]) => {
      const st = actState(c.rid);
      let t = st.g;
      if (tabId) { if (!st.tabs.has(tabId)) st.tabs.set(tabId, {}); t = st.tabs.get(tabId); }
      if (k === 'badgeBg' || k === 'badgeFg') {
        if (typeof v === 'string') { const m = /^#?([0-9a-f]{6})/i.exec(v); v = m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 255] : [95, 99, 104, 255]; }
      }
      t[k] = v; changed();
    },
    'action.get': (c, [k, tabId]) => { const v = actionView(c.rid, tabId); return ({ badgeText: v.badgeText, badgeBg: v.badgeBg, title: v.title, popup: v.popup, enabled: v.enabled })[k]; },
    'action.openPopup': () => { throw new Error('openPopup is not supported'); },

    // DNR
    'dnr.update': (c, [kind, o]) => {
      const x = live.get(c.rid); const d = dnr.get(c.rid);
      if (!x || !d) throw new Error('declarativeNetRequest is not available');
      const list = d[kind === 'dynamic' ? 'dynamic' : 'session'];
      const rm = new Set(o.removeRuleIds || []);
      let next = list.filter((r) => !rm.has(r.id));
      for (const r of o.addRules || []) { if (next.some((e) => e.id === r.id)) throw new Error(`Rule with id ${r.id} does not have a unique ID.`); next.push(r); }
      d[kind === 'dynamic' ? 'dynamic' : 'session'] = next;
      if (kind === 'dynamic') { fs.mkdirSync(path.dirname(dnrFile(x.entry.key)), { recursive: true }); fs.writeFileSync(dnrFile(x.entry.key), JSON.stringify(next)); }
      rebuildDnr(c.rid);
    },
    'dnr.get': (c, [kind]) => { const d = dnr.get(c.rid); return d ? d[kind === 'dynamic' ? 'dynamic' : 'session'] : []; },
    'dnr.rulesets': (c, [o]) => { const d = dnr.get(c.rid); if (!d) return; diagAdd(c.rid, 'info', `DNR rulesets: تفعيل [${(o.enableRulesetIds || []).join(',')}] تعطيل [${(o.disableRulesetIds || []).join(',')}]`); for (const i of o.disableRulesetIds || []) d.enabled.delete(i); for (const i of o.enableRulesetIds || []) if (d.rulesets.has(i)) d.enabled.add(i); rebuildDnr(c.rid); },
    'dnr.matched': (c, [f]) => { f = f || {}; return { rulesMatchedInfo: (matched.get(c.rid) || []).filter((m) => (f.tabId === undefined || m.tabId === f.tabId) && (!f.minTimeStamp || m.timeStamp >= f.minTimeStamp)).map((m) => ({ rule: m.rule, tabId: m.tabId, timeStamp: m.timeStamp })) }; },
    'dnr.badge': (c, [on]) => { if (on) { if (!dnrBadge.has(c.rid)) dnrBadge.set(c.rid, new Map()); } else dnrBadge.delete(c.rid); return null; },
    'dnr.test': (c, [o]) => { const d = dnr.get(c.rid); if (!d || !d.index || !o || !o.url) return { matchedRules: [] }; const u = new URL(o.url); const out = []; const ctx = { tabId: o.tabId, url: o.url, lurl: o.url.toLowerCase(), host: u.hostname, type: o.type || 'other', method: String(o.method || 'get').toLowerCase(), initiator: o.initiator ? new URL(o.initiator).hostname : '', third: !!o.initiator && siteOf(new URL(o.initiator).hostname) !== siteOf(u.hostname) }; for (const l of [...d.index.byDomain.values(), ...d.index.byToken.values(), d.index.generic]) for (const r of l) if (dnrMatch(r, ctx)) out.push({ ruleId: r.id, rulesetId: r.rs }); return { matchedRules: out.slice(0, 50) }; },
    'dnr.staticRules': (c, [o]) => {
      const d = dnr.get(c.rid); if (!d || !o || !d.rulesets.has(o.rulesetId)) throw new Error('Invalid ruleset id: ' + (o && o.rulesetId));
      if (!d.disabled) d.disabled = new Map(); if (!d.disabled.has(o.rulesetId)) d.disabled.set(o.rulesetId, new Set());
      const set = d.disabled.get(o.rulesetId);
      for (const i of o.disableRuleIds || []) set.add(i); for (const i of o.enableRuleIds || []) set.delete(i);
      rebuildDnr(c.rid); return null;
    },
    'dnr.disabledIds': (c, [o]) => { const d = dnr.get(c.rid); const set = d && d.disabled && o && d.disabled.get(o.rulesetId); return set ? [...set] : []; },
    'dnr.available': (c) => { const d = dnr.get(c.rid); let n = 0; if (d) for (const [id, rules] of d.rulesets) if (d.enabled.has(id)) n += rules.length; return Math.max(0, 330000 - n); },
    'dnr.enabledRulesets': (c) => { const d = dnr.get(c.rid); return d ? [...d.enabled] : []; },


    // المفضلة (قائمة مسطحة تظهر تحت «شريط الإشارات»)
    'bookmarks.getTree': (c) => { needPerm(live.get(c.rid), 'bookmarks'); return [bmTree()]; },
    'bookmarks.get': (c, [ids]) => { needPerm(live.get(c.rid), 'bookmarks'); const all = flatNodes(); return ids.map((i) => all.find((n) => n.id === String(i))).filter(Boolean); },
    'webRequest.authResponse': (c, [id, r]) => { const f = authPending.get(String(id)); if (f) { authPending.delete(String(id)); f(r); } return null; },
    'proxy.set': (c, [d]) => { needPerm(live.get(c.rid), 'proxy'); const v = d && d.value; if (!v || !v.mode) throw new Error('Invalid proxy settings'); proxyState = { rid: c.rid, value: v }; saveProxy(); proxyAuthClear(); proxy.apply(v); fan('proxy.settings.onChange', [{ value: v, levelOfControl: 'controlled_by_this_extension' }], 'proxy'); return null; },
    'proxy.get': (c) => { needPerm(live.get(c.rid), 'proxy'); if (proxyState) return { value: proxyState.value, levelOfControl: proxyState.rid === c.rid ? 'controlled_by_this_extension' : 'controlled_by_other_extensions' }; return { value: { mode: 'system' }, levelOfControl: 'controllable_by_this_extension' }; },
    'proxy.clear': (c) => { needPerm(live.get(c.rid), 'proxy'); if (proxyState && proxyState.rid === c.rid) { proxyState = null; saveProxy(); proxy.apply(null); } return null; },
    'offscreen.create': (c, [p]) => { needPerm(live.get(c.rid), 'offscreen'); if (!p || !p.url) throw new Error('url is required'); offscreen.create(c.rid, p.url); return null; },
    'offscreen.close': (c) => { needPerm(live.get(c.rid), 'offscreen'); if (!offscreen.has(c.rid)) throw new Error('No current offscreen document.'); offscreen.close(c.rid); return null; },
    'offscreen.has': (c) => offscreen.has(c.rid),
    'runtime.getContexts': (c, [f]) => {
      f = f || {}; const out = []; const x = live.get(c.rid); const base = `chrome-extension://${c.rid}/`;
      if (offscreen.has(c.rid)) out.push({ contextType: 'OFFSCREEN_DOCUMENT', contextId: 'safar-off-' + c.rid, tabId: -1, windowId: -1, documentId: 'safar-off', documentUrl: offscreen.url ? offscreen.url(c.rid) : '', documentOrigin: base.slice(0, -1), frameId: 0, incognito: false });
      const bg = x && x.manifest.background && x.manifest.background.service_worker;
      if (bg) out.push({ contextType: 'BACKGROUND', contextId: 'safar-sw-' + c.rid, tabId: -1, windowId: -1, documentUrl: base + String(bg).replace(/^\/+/, ''), documentOrigin: base.slice(0, -1), frameId: -1, incognito: false });
      return out.filter((o) => (!f.contextTypes || f.contextTypes.includes(o.contextType)) && (!f.documentUrls || f.documentUrls.includes(o.documentUrl)) && (!f.contextIds || f.contextIds.includes(o.contextId)) && (!f.tabIds || f.tabIds.includes(o.tabId)) && (!f.windowIds || f.windowIds.includes(o.windowId)) && (f.frameIds === undefined || f.frameIds.includes(o.frameId)) && (f.incognito === undefined || f.incognito === o.incognito));
    },
    // التقاط صوت التبويب (مثل Volume Master): نعطي الصفحة معرّف مصدر وسائط تستعمله مع getUserMedia
    'tabCapture.getMediaStreamId': (c, [o, href]) => {
      needPerm(live.get(c.rid), 'tabCapture');
      const tab = tabById((o && o.targetTabId) || activeId()); if (!tab) throw new Error('Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.');
      capGrants.set(tab.id, Date.now() + 20000);
      const req = extPageFor(c.rid, href);
      // الطلب من service worker لا صفحة له: نُرجع معرّفًا مؤقتًا تحوّله الصفحة المستهلكة (offscreen/popup) إلى معرّف حقيقي
      return req ? tab.getMediaSourceId(req) : 'safar-tc:' + tab.id;
    },
    'tabCapture.realId': (c, [tabId, href]) => {
      needPerm(live.get(c.rid), 'tabCapture');
      const tab = tabById(tabId); if (!tab) throw new Error('No tab with id: ' + tabId);
      const req = extPageFor(c.rid, href); if (!req) throw new Error('Cannot find the requesting extension page');
      capGrants.set(tab.id, Date.now() + 20000);
      return tab.getMediaSourceId(req);
    },
    'bookmarks.getChildren': (c, [id]) => { needPerm(live.get(c.rid), 'bookmarks'); id = String(id); return id === '0' ? bmTree().children.map(({ children, ...r }) => r) : bmNodes().filter((n) => n.parentId === id); },
    'bookmarks.getSubTree': (c, [id]) => { needPerm(live.get(c.rid), 'bookmarks'); const r = bmSub(String(id)); if (!r) throw new Error("Can't find bookmark for id."); return [r]; },
    'bookmarks.getRecent': (c, [n]) => { needPerm(live.get(c.rid), 'bookmarks'); return bmNodes().filter((n) => n.url !== undefined).sort((a, b) => b.dateAdded - a.dateAdded).slice(0, n || 10); },
    'bookmarks.search': (c, [q]) => {
      needPerm(live.get(c.rid), 'bookmarks');
      const o = typeof q === 'string' ? { query: q } : (q || {}); const qq = String(o.query || '').toLowerCase();
      return bmNodes().filter((n) => n.url !== undefined && (!qq || (n.title + ' ' + n.url).toLowerCase().includes(qq)) && (!o.url || n.url === o.url) && (!o.title || n.title === o.title));
    },
    'bookmarks.create': (c, [o]) => {
      needPerm(live.get(c.rid), 'bookmarks');
      const isFolder = !o.url; if (!isFolder && !/^https?:\/\//i.test(o.url)) throw new Error('Only http(s) bookmarks are supported');
      const list = stores.getBookmarks(); const pid = String(o.parentId || '1');
      const parent = pid === '1' ? undefined : pid === '2' ? 'other' : pid;
      if (parent && parent !== 'other' && !list.some((x) => x.id === parent && x.type === 'folder')) throw new Error('Parent folder not found');
      const b = { id: crypto.randomUUID(), title: String(o.title || o.url || ''), ...(isFolder ? { type: 'folder' } : { url: o.url }), ...(parent ? { parent } : {}) };
      list.push(b); stores.setBookmarks(list);
      return bmNodes().find((n) => n.id === b.id);
    },
    'bookmarks.update': (c, [id, ch]) => {
      needPerm(live.get(c.rid), 'bookmarks');
      const list = stores.getBookmarks(); const b = list.find((x) => x.id === String(id)); if (!b) throw new Error("Can't find bookmark for id.");
      if (ch.title !== undefined) b.title = String(ch.title);
      if (ch.url !== undefined && b.type !== 'folder' && /^https?:\/\//i.test(ch.url)) b.url = ch.url;
      stores.setBookmarks(list); return bmNodes().find((n) => n.id === b.id);
    },
    'bookmarks.move': (c, [id, d]) => {
      needPerm(live.get(c.rid), 'bookmarks');
      const list = stores.getBookmarks(); const b = list.find((x) => x.id === String(id)); if (!b) throw new Error("Can't find bookmark for id.");
      if (d && d.parentId !== undefined) { const pid = String(d.parentId); if (pid === '1') delete b.parent; else if (pid === '2') b.parent = 'other'; else if (list.some((x) => x.id === pid && x.type === 'folder') && pid !== b.id) b.parent = pid; }
      stores.setBookmarks(list); return bmNodes().find((n) => n.id === b.id);
    },
    'bookmarks.remove': (c, [id]) => {
      needPerm(live.get(c.rid), 'bookmarks');
      const list = stores.getBookmarks(); id = String(id);
      const gone = new Set([id]); let grew = true;
      while (grew) { grew = false; for (const x of list) if (x.parent && gone.has(x.parent) && !gone.has(x.id)) { gone.add(x.id); grew = true; } }
      const n = list.filter((x) => !gone.has(x.id));
      if (n.length === list.length) throw new Error("Can't find bookmark for id."); stores.setBookmarks(n);
    },

    // السجل
    'history.search': (c, [q]) => {
      needPerm(live.get(c.rid), 'history');
      const text = String(q.text || '').toLowerCase(); const from = q.startTime || 0; const to = q.endTime || Infinity;
      return stores.getHistory().filter((h) => h.t >= from && h.t <= to && (!text || (h.url + ' ' + (h.title || '')).toLowerCase().includes(text)))
        .slice(0, q.maxResults || 100).map((h) => ({ id: h.id, url: h.url, title: h.title || '', lastVisitTime: h.t, visitCount: 1, typedCount: 0 }));
    },
    'history.getVisits': (c, [d]) => { needPerm(live.get(c.rid), 'history'); return stores.getHistory().filter((h) => h.url === d.url).map((h) => ({ id: h.id, visitId: h.id, visitTime: h.t, referringVisitId: '0', transition: 'link' })); },
    'history.addUrl': (c, [d]) => { needPerm(live.get(c.rid), 'history'); stores.addHistory({ url: d.url, title: d.title || '' }); },
    'history.deleteUrl': (c, [d]) => { needPerm(live.get(c.rid), 'history'); stores.removeHistoryUrl(d.url); },
    'history.deleteAll': (c) => { needPerm(live.get(c.rid), 'history'); stores.clearHistory(); },

    // رسائل النظام الأصلي
    'native.connect': (c, [id, name]) => {
      const key = c.rid + ':' + id;
      const child = spawnHost(c, name, (m) => toExt(c.rid, 'native.msg.' + id, [m], c.ctx), () => { nativeProcs.delete(key); toExt(c.rid, 'native.end.' + id, [{ name }], c.ctx); });
      nativeProcs.set(key, child);
    },
    'native.send': (c, [id, msg]) => { const ch = nativeProcs.get(c.rid + ':' + id); if (!ch) throw new Error('Native host has exited.'); ch.stdin.write(frame(msg)); },
    'native.close': (c, [id]) => { const ch = nativeProcs.get(c.rid + ':' + id); if (ch) { try { ch.kill(); } catch { /* تجاهل */ } nativeProcs.delete(c.rid + ':' + id); } },
    'native.once': (c, [name, msg]) => new Promise((res, rej) => {
      let done = false; let child;
      const fin = (fn, v) => { if (!done) { done = true; clearTimeout(tm); try { child && child.kill(); } catch { /* تجاهل */ } fn(v); } };
      const tm = setTimeout(() => fin(rej, new Error('Native host did not respond.')), 15000);
      try { child = spawnHost(c, name, (m) => fin(res, m), () => fin(rej, new Error('Native host has exited.'))); child.stdin.write(frame(msg)); } catch (e) { fin(rej, e); }
    })
  };
  const pendingNames = [];

  /* ───────── الخادم المحلي ───────── */
  async function handle(req, res) {
    const origin = req.headers.origin || '';
    const m = /^chrome-extension:\/\/([a-p]{32})$/.exec(origin);
    if (m) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Access-Control-Allow-Headers', 'content-type'); res.setHeader('Vary', 'Origin'); }
    if (req.method === 'OPTIONS') { res.statusCode = m ? 204 : 403; return res.end(); }
    const send = (code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(obj)); };
    if (!m || req.method !== 'POST' || !live.has(m[1])) return send(403, { error: 'forbidden' });
    let body = ''; let size = 0;
    for await (const ch of req) { size += ch.length; if (size > 8 * 1024 * 1024) return send(413, { error: 'too large' }); body += ch; }
    let j; try { j = JSON.parse(body); } catch { return send(400, { error: 'bad request' }); }
    if (!j || j.s !== secret) return send(403, { error: 'forbidden' });
    const rid = m[1]; const ctxName = String(j.ctx || 'p').slice(0, 24);
    const c = { rid, ctx: ctxName };
    const cx = getCtx(rid, ctxName); cx.last = Date.now();
    if (req.url === '/listen') { cx.listens.set(String(j.key), { filter: j.filter, extra: j.extra }); wrAt = 0; return send(200, { result: true }); }
    if (req.url === '/poll') {
      if (!cx.queue.length) {
        if (cx.waiter) { const w = cx.waiter; cx.waiter = null; w(); }
        await new Promise((resolve) => { const t = setTimeout(resolve, 25000); cx.waiter = () => { clearTimeout(t); resolve(); }; });
      }
      // تجميع الأحداث المتلاحقة (مثل webRequest لكل طلب شبكة) في دفعة واحدة بدل اتصال لكل حدث:
      // انتظار قصير جدًا يقلّل عدد الاتصالات من مئات في الثانية إلى نحو 20
      if (cx.queue.length && cx.queue.length < 400) await new Promise((r) => setTimeout(r, 45));
      const evs = cx.queue.splice(0, 1000).map((e) => ({ k: e.k, a: e.a }));
      return send(200, { result: evs });
    }
    if (req.url === '/call') {
      const fn = H[j.m];
      if (!fn) { diagAdd(rid, 'warn', `API ${j.m} غير مدعومة`); return send(200, { error: `API ${j.m} is not supported` }); }
      try { return send(200, { result: (await fn(c, j.a || [])) ?? null }); } catch (e) { diagAdd(rid, 'error', `${j.m}: ${(e && e.message) || e}`); return send(200, { error: String((e && e.message) || e) }); }
    }
    return send(404, { error: 'not found' });
  }

  // سجل أخطاء لكل إضافة (يُعرض في صفحة الإعدادات)
  const diag = new Map();
  function diagAdd(rid, level, msg) {
    if (!rid) return;
    let a = diag.get(rid); if (!a) { a = []; diag.set(rid, a); }
    msg = String(msg).slice(0, 300);
    const last = a[a.length - 1];
    if (last && last.msg === msg) { last.n++; return; }
    a.push({ t: Date.now(), level, msg, n: 1 }); if (a.length > 40) a.shift();
  }
  function diagFor(rid) { return (diag.get(rid) || []).slice(-20); }
  function extIdOf(url) { const m = /^chrome-extension:\/\/([a-p]{32})\//.exec(String(url || '')); return m ? m[1] : ''; }
  function hookPage(wc) {
    try {
      wc.on('console-message', (e, level, message, line, src) => {
        const id = extIdOf(src || wc.getURL());
        if (id && (level === 3 || (typeof level === 'string' && level === 'error')) ) diagAdd(id, 'error', message);
      });
    } catch { /* تجاهل */ }
  }
  function watchConsole() {
    try {
      const sw = mainSes().serviceWorkers;
      sw.on('console-message', (e, d) => {
        const id = extIdOf(d.sourceUrl) || extIdOf(d.source) || '';
        if (id && (d.level === 'error' || d.level === 3 || d.level === 'warning')) diagAdd(id, d.level === 'warning' ? 'warn' : 'error', d.message);
      });
    } catch { /* تجاهل */ }
  }

  /* نفق WebSocket للبرامج المحلية (مثل IDM على 127.0.0.1:1001): يمرّ الاتصال كما هو،
     لكن بترويسة Origin تحمل معرّف الإضافة في Chrome، لأن Electron لا يتيح تعديلها لاتصالات عامل الخدمة */
  const isLoop = (h) => /^(127\.\d+\.\d+\.\d+|0\.\d+\.\d+\.\d+|localhost|\[::1\])$/i.test(h);
  function wsTunnel(req, sock, head) {
    const bye = () => { try { sock.destroy(); } catch { /* تجاهل */ } };
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/__ws' || u.searchParams.get('s') !== secret) return bye();
      const origin = String(req.headers.origin || '');
      const m = /^chrome-extension:\/\/([a-p]{32})$/.exec(origin);
      if (!m || !live.has(m[1])) return bye();
      const t = new URL(u.searchParams.get('t') || '');
      if (t.protocol !== 'ws:' || !isLoop(t.hostname) || Number(t.port || 80) === port) return bye();
      const newOrigin = chromeOrigin(origin) || origin;
      const host = t.hostname.replace(/^\[|\]$/g, '');
      const conn = net.connect(Number(t.port || 80), host, () => {
        const lines = [`GET ${t.pathname}${t.search} HTTP/1.1`];
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          const k = req.rawHeaders[i]; const v = req.rawHeaders[i + 1]; const lk = k.toLowerCase();
          if (lk === 'host') lines.push(`Host: ${t.host}`);
          else if (lk === 'origin') lines.push(`Origin: ${newOrigin}`);
          else lines.push(`${k}: ${v}`);
        }
        conn.write(lines.join('\r\n') + '\r\n\r\n');
        if (head && head.length) conn.write(head);
        sock.pipe(conn); conn.pipe(sock);
      });
      conn.setNoDelay(true); sock.setNoDelay(true);
      conn.on('error', bye); conn.on('close', bye);
      sock.on('error', () => conn.destroy()); sock.on('close', () => conn.destroy());
    } catch { bye(); }
  }

  function start() {
    const file = path.join(dir, 'compat.json');
    let saved = null;
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* أول تشغيل */ }
    secret = (saved && /^[a-f0-9]{48}$/.test(saved.secret)) ? saved.secret : crypto.randomBytes(24).toString('hex');
    return new Promise((resolve) => {
      server = http.createServer((req, res) => { handle(req, res).catch(() => { try { res.statusCode = 500; res.end(); } catch { /* تجاهل */ } }); });
      server.on('upgrade', wsTunnel);
      const tryPort = (p) => {
        const onErr = () => { if (p !== 0) tryPort(0); else resolve(0); };
        server.once('error', onErr);
        server.listen(p, '127.0.0.1', () => {
          server.removeListener('error', onErr);
          port = server.address().port;
          if (!saved || saved.port !== port || saved.secret !== secret) { try { fs.writeFileSync(file, JSON.stringify({ port, secret })); } catch { /* تجاهل */ } }
          resolve(port);
        });
      };
      tryPort(saved && Number.isInteger(saved.port) ? saved.port : 0);
    });
  }

  // كوكيز: تغيّرات تُرسل للإضافات المرخّصة
  function watchCookies() {
    mainSes().cookies.on('changed', (e, cookie, cause, removed) => {
      const map = { explicit: 'explicit', overwrite: 'overwrite', expired: 'expired', evicted: 'evicted', 'expired-overwrite': 'expired_overwrite' };
      for (const [rid, x] of live) {
        if (!x.entry.enabled || !x.perms.has('cookies') || !cookieUrlOk(x, cookie)) continue;
        toExt(rid, 'cookies.onChanged', [{ removed: !!removed, cookie: cookieOut(cookie), cause: map[cause] || 'explicit' }]);
      }
    });
  }

  return {
    chromeOrigin,
    capAllowed: (wc) => { try { const t = capGrants.get(wc.id); return !!t && t > Date.now(); } catch { return false; } },
    start, proxyAuth, hasProxy: () => !!proxyState, proxyRestore, diagAdd, diagFor, hookPage, watchConsole, prepare, register, unregister, hookTab, setActive, activeId, tabObj, menuTemplate, actionView, actState,
    dnrEvaluate, applyHeaderMods, webRequest, hasWebRequest, onDownload, hasDownloadListener, watchCookies, matchPattern, fan,
    clickAction(rid) { const id = activeId(); const t = tabById(id); toExt(rid, 'action.onClicked', [t ? tabObj(t) : {}]); toExt(rid, 'browserAction.onClicked', [t ? tabObj(t) : {}]); toExt(rid, 'pageAction.onClicked', [t ? tabObj(t) : {}]); },
    takeSuggestedName() { return pendingNames.shift() || ''; },
    get port() { return port; }
  };
}

module.exports = { create };
