'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const api = window.safar;

  const params = new URLSearchParams(location.search);
  const PRIVATE = params.get('private') === '1';
  const PARTITION = PRIVATE ? `safar-private-${params.get('pid') || Date.now()}` : 'persist:safar';

  const ENGINES = {
    duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
    brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
    startpage: { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s' },
    qwant: { name: 'Qwant', url: 'https://www.qwant.com/?q=%s' },
    ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=%s' },
    google: { name: 'Google', url: 'https://www.google.com/search?q=%s' },
    bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s' }
  };

  const ICONS = {
    dots: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    forward: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    reload: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
    star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    menu: '<path d="M12 5v.01M12 12v.01M12 19v.01" stroke-width="3"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    lock: '<path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"/>',
    alert: '<path d="M12 3l10 18H2zM12 10v5M12 18v.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4"/>',
    sun: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    key: '<path d="M21 2l-9.6 9.6M15.5 7.5l3 3L22 7l-3-3M7.5 10.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z"/>',
    clock: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.2A9 9 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.5 7.6A17 17 0 0 0 2 12s4 6 10 6a9 9 0 0 0 3.4-.7"/>',
    globe: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    print: '<path d="M7 8V3h10v5M6 17H4v-7h16v7h-2M7 14h10v7H7z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    info: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.01"/>',
    mask: '<path d="M3 3l18 18M10.6 6.2A9 9 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.5 7.6A17 17 0 0 0 2 12s4 6 10 6a9 9 0 0 0 3.4-.7"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    cloud: '<path d="M6.5 19a4.5 4.5 0 0 1-.6-8.96A6.5 6.5 0 0 1 18.4 8.5 5 5 0 0 1 18 19z"/>',
    chevdown: '<path d="M6 9l6 6 6-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    power: '<path d="M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0"/>',
    openf: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
    camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>',
    cpu: '<path d="M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    vol: '<path d="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    volx: '<path d="M4 9h4l5-4v14l-5-4H4zM17 9.5l5 5M22 9.5l-5 5"/>',
    undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    pin: '<path d="M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3z"/>',
    puzzle: '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4z"/>'
  };
  const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  /* ───────────── الحالة ───────────── */
  let S = {};
  let bookmarks = [];
  let tabs = [];
  let activeId = null;
  let nextId = 1;
  let blockedTotal = 0;
  let panelSection = null;
  let histCache = [];
  let sgItems = [];
  let sgIndex = -1;
  const cache = { pw: [], bm: [] };

  const t = (k, v) => {
    const d = window.I18N[S.language] || window.I18N.ar;
    let s = d[k] ?? window.I18N.en[k] ?? k;
    if (v) for (const x of Object.keys(v)) s = s.replaceAll(`{${x}}`, v[x]);
    return s;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cur = () => tabs.find((x) => x.id === activeId);
  const hostname = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const letter = (s) => (String(s || '?').trim().charAt(0) || '?').toUpperCase();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
  const norm = (u) => String(u || '').replace(/\/$/, '');
  /* المفضلة بنمط Chrome: عناصر {id,title,url} ومجلدات {id,title,type:'folder'}، وparent = bar | other | معرّف مجلد */
  const parOf = (b) => b.parent || 'bar';
  const kidsOf = (pid) => bookmarks.filter((b) => parOf(b) === pid);
  const bmUrls = () => bookmarks.filter((b) => b.url);
  const folderById = (id) => bookmarks.find((b) => b.id === id && b.type === 'folder');
  const descIds = (id) => { const out = new Set([id]); let grew = true; while (grew) { grew = false; for (const b of bookmarks) if (!out.has(b.id) && out.has(parOf(b))) { out.add(b.id); grew = true; } } return out; };
  function folderOptions(exclude) {
    const out = [['bar', t('bm_bar')], ['other', t('bm_other')]];
    const walk = (pid, d) => { for (const f of kidsOf(pid)) if (f.type === 'folder' && !(exclude && exclude.has(f.id))) { out.push([f.id, '\u2003'.repeat(d) + f.title]); walk(f.id, d + 1); } };
    walk('bar', 1); walk('other', 1);
    return out;
  }
  const folderName = (id) => id === 'bar' ? t('bm_bar') : id === 'other' ? t('bm_other') : (folderById(id) || {}).title || '';
  const rp = () => { if (panelSection === 'bookmarks') renderPanel(); };
  let lastBmFolder = 'bar';
  let bmSel = 'bar'; let bmQ = ''; const bmTreeClosed = new Set();

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  /* ───────────── العناوين والبحث ───────────── */
  function searchUrl(q) {
    const e = ENGINES[S.searchEngine] || ENGINES.duckduckgo;
    return e.url.replace('%s', encodeURIComponent(q));
  }
  const safeDecode = (u) => { try { return decodeURI(u); } catch { return u; } };
  function fileUrl(p) {
    const f = String(p).replace(/\\/g, '/');
    const enc = (x) => x.split('/').map((seg) => encodeURIComponent(seg).replace(/%3A/gi, ':')).join('/');
    return f.startsWith('//') ? 'file:' + enc(f) : 'file:///' + enc(f);
  }
  function resolveInput(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^safar-source:\/\/view\/[\w-]+$/i.test(s)) return s;
    if (/^file:\/\/\S/i.test(s)) return s;
    if (/^[a-z]:[\\/]/i.test(s) || /^\\\\[^\\]+\\/.test(s)) return fileUrl(s);   // مسار ويندوز: C:\… أو \\server\…
    if (/^(javascript|data|file|vbscript|blob|about|chrome|devtools):/i.test(s)) return searchUrl(s);
    if (/^https?:\/\//i.test(s)) return s;
    if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]\S*)?$/i.test(s)) return 'http://' + s;
    if (/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(:\d+)?([/?#]\S*)?$/u.test(s)) return 'https://' + s;
    return searchUrl(s);
  }

  /* ───────────── التبويبات ───────────── */
  function mountWebview(tab) {
    const wv = document.createElement('webview');
    wv.setAttribute('partition', PARTITION);
    wv.setAttribute('allowpopups', '');
    wv.setAttribute('plugins', '');   // عارض PDF المدمج // الطلبات تُحوَّل إلى تبويبات عبر setWindowOpenHandler ولا تُفتح كنوافذ
    wv.className = 'wv';
    $('#views').appendChild(wv);
    tab.wv = wv; tab.ready = false; tab.wcId = null;
    wire(tab);
  }

  function createTab(url, opts = {}) {
    const tab = {
      id: nextId++, title: '', url: '', favicon: '', loading: false, ready: false, isNew: true,
      error: null, blocked: 0, wcId: null, zoom: null, requested: '', canBack: false, canForward: false,
      hasLogin: false, matches: [], pendingSave: null, internal: opts.internal || null, extHidden: '',
      pinned: !!opts.pinned, audible: false, muted: false, lastActive: Date.now(), discarded: false, dirty: false, hist: null, siteMute: false, granted: false, permQ: []
    };
    if (tab.internal) tab.isNew = false;
    if (Number.isInteger(opts.index)) tabs.splice(Math.max(0, Math.min(opts.index, tabs.length)), 0, tab);
    else if (opts.after) { const i = tabs.indexOf(opts.after); tabs.splice(i < 0 ? tabs.length : i + 1, 0, tab); }
    else tabs.push(tab);
    orderTabs();
    if (opts.lazy && url && opts.activate === false) {   // تبويب مستعاد لا يُحمَّل حتى تفتحه (تشغيل أسرع وذاكرة أقل)
      tab.wv = document.createElement('webview'); tab.discarded = true; tab.isNew = false; tab.url = url; tab.requested = url;
      renderTabs(); return tab;
    }
    mountWebview(tab);
    if (url) navigate(tab, url);
    if (opts.activate !== false) activate(tab.id);
    else renderTabs();
    if (!url && opts.activate !== false && !opts.internal) focusAddress();
    return tab;
  }

  function resetToNew(tab) {
    tab.wv.remove();
    Object.assign(tab, { title: '', url: '', favicon: '', loading: false, isNew: true, error: null, blocked: 0,
      requested: '', canBack: false, canForward: false, audible: false, muted: false });
    mountWebview(tab);
    activate(tab.id);
    saveSessionSoon();
  }

  /* ───── العرض المقسّم: صفحتان جنبًا إلى جنب ───── */
  let split = null;   // { a, b } معرّفا التبويبين
  const inSplit = (id) => !!split && (id === split.a || id === split.b);
  function openSplit(url) {
    const u = resolveInput(url); if (!u) return;
    const base = cur();
    if (!base || base.isNew || base.internal) { createTab(u); return; }
    if (inSplit(base.id)) {   // العرض المقسّم قائم: حمّل الرابط في الجزء الآخر
      const other = tabs.find((x) => x.id === (base.id === split.a ? split.b : split.a));
      if (other) { navigate(other, u); return; }
    }
    const nt = createTab(u, { activate: false });
    split = { a: base.id, b: nt.id };
    activate(base.id);
  }
  function closeSplit() { split = null; activate(activeId); }
  // «عرض مقسّم» من قائمة التبويب: مع التبويب الحالي، أو مع المجاور إن كان هو الحالي
  const splittable = (x) => !!x && !x.isNew && !x.internal && !!x.url;
  function splitPartner(tb) {
    if (!splittable(tb)) return null;
    if (tb.id !== activeId) { const a = cur(); return splittable(a) ? a : null; }
    const i = tabs.indexOf(tb);
    return [tabs[i + 1], tabs[i - 1]].find(splittable) || null;
  }

  function activate(id) {
    const prev = cur(); if (prev && prev.id !== id) prev.lastActive = Date.now();
    const nt = tabs.find((x) => x.id === id);
    if (nt) { nt.lastActive = Date.now(); if (nt.discarded) undiscard(nt); }
    activeId = id;
    const sp = inSplit(id);
    for (const tb of tabs) {
      const shown = tb.id === id || (sp && inSplit(tb.id));
      tb.wv.classList.toggle('active', shown);
      tb.wv.classList.toggle('sp-a', sp && shown && tb.id === split.a);
      tb.wv.classList.toggle('sp-b', sp && shown && tb.id === split.b);
    }
    $('#views').classList.toggle('split', sp);
    $('#splitBar').hidden = !sp;
    renderTabs(); updateToolbar(); renderNtp(); closeSuggest(); renderPermBar();
  }

  /* ───── توفير الذاكرة: تعليق التبويبات غير المستخدمة منذ مدة، وإعادتها بسجل تنقّلها عند فتحها ───── */
  const canDiscard = (tb) => !!tb && tb.id !== activeId && !inSplit(tb.id) && !tb.discarded && tb.ready && !tb.isNew && !tb.internal
    && !tb.audible && !tb.muted && !tb.loading && !(tb.permQ && tb.permQ.length) && !tb.dirty && !tb.error && /^(https?|file):/i.test(tb.url || '');
  async function discardTab(tb) {
    if (!canDiscard(tb)) return false;
    const hist = await api.tabHistGet(tb.wcId).catch(() => null);
    if (!canDiscard(tb)) return false;
    tb.hist = hist; tb.wv.remove();
    tb.wv = document.createElement('webview');   // عنصر فارغ غير مركّب: لا عملية ولا ذاكرة
    Object.assign(tb, { ready: false, wcId: null, discarded: true, loading: false, audible: false, canBack: false, canForward: false });
    renderTabs();
    return true;
  }
  function undiscard(tb) {
    tb.discarded = false;
    const hist = tb.hist; tb.hist = null;
    mountWebview(tb);
    tb.loading = true; tb.dirty = false;
    const plain = () => tb.wv.setAttribute('src', tb.url || 'about:blank');
    if (hist && hist.entries && hist.entries.length) api.tabHistStash(hist).then((tok) => { if (tok) tb.wv.setAttribute('src', 'about:blank#safar-restore-' + tok); else plain(); }).catch(plain);
    else plain();
  }
  setInterval(() => {
    if (S.memorySaver === false) return;
    const lim = (Number(S.memorySaverMin) || 30) * 60000; const now = Date.now();
    for (const tb of tabs) if (now - (tb.lastActive || now) > lim) discardTab(tb);
  }, 60000);

  /* المثبّتة أولًا دائمًا (ترتيب ثابت داخل كل مجموعة) */
  function orderTabs() {
    const p = tabs.filter((x) => x.pinned); if (!p.length) return;
    tabs = p.concat(tabs.filter((x) => !x.pinned));
  }
  // التبويبات المغلقة مؤخرًا (Ctrl+Shift+T) — في الذاكرة فقط
  const closedTabs = [];
  function rememberClosed(tb, i) {
    if (tb.isNew || tb.internal || !tb.url || /^safar-source:/i.test(tb.url)) return;
    closedTabs.push({ url: tb.url, title: tb.title, pinned: tb.pinned, index: i });
    if (closedTabs.length > 25) closedTabs.shift();
  }
  function reopenClosed() {
    const c = closedTabs.pop(); if (!c) return;
    const blank = cur();
    if (blank && blank.isNew && tabs.length === 1) { blank.pinned = c.pinned; navigate(blank, c.url); saveSessionSoon(); return; }
    createTab(c.url, { pinned: c.pinned, index: c.index });
  }
  function togglePin(id) {
    const tb = tabs.find((x) => x.id === id); if (!tb) return;
    tb.pinned = !tb.pinned;
    const i = tabs.indexOf(tb); tabs.splice(i, 1);
    const np = tabs.filter((x) => x.pinned).length;
    tabs.splice(np, 0, tb);   // يُثبَّت بعد آخر مثبّت، ويُفك إلى أول غير المثبّتة
    renderTabs(); saveSessionSoon();
  }
  const applyMute = (tb) => { if (tb.ready) { try { tb.wv.setAudioMuted(!!(tb.muted || tb.siteMute)); } catch { /* تجاهل */ } } };
  function toggleMute(id) {
    const tb = tabs.find((x) => x.id === id); if (!tb || !tb.ready) return;
    if (tb.siteMute) { api.siteSetPerm(tb.wcId, 'sound', 'allow'); tb.siteMute = false; tb.muted = false; }   // الموقع مكتوم دائمًا: النقر يلغي الكتم الدائم
    else tb.muted = !tb.muted;
    applyMute(tb);
    renderTabs();
  }
  // حالة الموقع بعد كل تنقّل: كتم دائم؟ أذونات مسموحة (نقطة بجانب القفل)؟
  async function siteQuick(tb) {
    if (!tb.wcId) return;
    const r = await api.siteSound(tb.wcId).catch(() => null); if (!r) return;
    const m = r.sound === 'mute';
    if (m !== tb.siteMute) { tb.siteMute = m; applyMute(tb); renderTabs(); }
    if (r.granted !== tb.granted) { tb.granted = r.granted; if (tb.id === activeId) updateToolbar(); }
  }
  function closeTabs(ids) {
    const set = new Set(ids); if (!set.size) return;
    const keep = tabs.filter((x) => !set.has(x.id));
    if (!keep.length) { window.close(); return; }
    tabs.forEach((x, i) => { if (set.has(x.id)) { rememberClosed(x, i); if (x.internal) { panelSection = null; api.pwLock(); } if (inSplit(x.id)) split = null; x.wv.remove(); } });
    tabs = keep;
    activate(set.has(activeId) ? keep[keep.length - 1].id : activeId);
    saveSessionSoon();
  }
  function tabContext(id, e) {
    const tb = tabs.find((x) => x.id === id); if (!tb) return;
    const i = tabs.indexOf(tb);
    const mi = (act, ic, label, extra = '', dis = false) => `<button class="mi" data-act="${act}" data-id="${id}"${dis ? ' disabled' : ''}>${icon(ic)}<span>${esc(label)}</span>${extra}</button>`;
    const html = mi('newTab', 'plus', t('m_newtab'), '<em>Ctrl+T</em>')
      + '<div class="msep"></div>'
      + mi('tabReload', 'reload', t('reload'), '', tb.isNew || !!tb.internal)
      + mi('tabDup', 'copy', t('tab_dup'), '', tb.isNew || !!tb.internal || !tb.url)
      + (inSplit(id) ? mi('tabSplitClose', 'expand', t('tab_split_close')) : mi('tabSplit', 'expand', t('tab_split'), '', !splitPartner(tb)))
      + mi('tabNewWin', 'openf', t('tab_newwin'), '', PRIVATE || tabs.length < 2 || tb.isNew || !!tb.internal || !/^(https?|file):/i.test(tb.url || ''))
      + mi('tabPin', 'pin', t(tb.pinned ? 'tab_unpin' : 'tab_pin'), '', !!tb.internal)
      + mi('tabMute', tb.muted || tb.siteMute ? 'vol' : 'volx', t(tb.muted || tb.siteMute ? 'tab_unmute' : 'tab_mute'), '', !tb.ready)
      + '<div class="msep"></div>'
      + mi('tabClose', 'x', t('close_tab'), '<em>Ctrl+W</em>')
      + mi('tabCloseOthers', 'x', t('tab_close_others'), '', tabs.length < 2)
      + mi('tabCloseRight', 'x', t('tab_close_right'), '', i >= tabs.length - 1)
      + '<div class="msep"></div>'
      + mi('reopenTab', 'undo', t('tab_reopen'), '<em>Ctrl+Shift+T</em>', !closedTabs.length);
    openCtx(e.clientX, e.clientY, html);
  }

  function closeTab(id) {
    const i = tabs.findIndex((x) => x.id === id);
    if (i < 0) return;
    if (tabs.length === 1) { window.close(); return; }
    rememberClosed(tabs[i], i);
    if (tabs[i].internal) { panelSection = null; api.pwLock(); }
    if (inSplit(id)) split = null;
    tabs[i].wv.remove();
    tabs.splice(i, 1);
    if (id === activeId) activate(tabs[Math.min(i, tabs.length - 1)].id);
    else renderTabs();
    saveSessionSoon();
  }

  function navigate(tab, input) {
    const url = resolveInput(input);
    if (!url) return;
    if (tab.internal) { tab.internal = null; panelSection = null; api.pwLock(); }
    tab.isNew = false; tab.error = null; tab.requested = url; tab.url = url; tab.title = '';
    if (tab.ready) tab.wv.loadURL(url).catch(() => {});
    else tab.wv.setAttribute('src', url);
    if (tab.id === activeId) { updateToolbar(); }
    renderTabs();
  }

  function refreshNav(tab) {
    if (!tab.ready) return;
    try { tab.canBack = tab.wv.canGoBack(); tab.canForward = tab.wv.canGoForward(); } catch { /* لم يجهز بعد */ }
  }

  function wire(tab) {
    const wv = tab.wv;
    const live = () => tab.id === activeId;
    const sync = () => { refreshNav(tab); renderTabs(); if (live()) updateToolbar(); };

    wv.addEventListener('focus', () => { if (inSplit(tab.id) && activeId !== tab.id) activate(tab.id); });
    wv.addEventListener('did-attach', () => { try { tab.wcId = wv.getWebContentsId(); } catch { /* تجاهل */ } });
    wv.addEventListener('dom-ready', () => {
      tab.ready = true;
      try { tab.wcId = wv.getWebContentsId(); } catch { /* تجاهل */ }
      if (tab.zoom == null) tab.zoom = (S.defaultZoom || 100) / 100;
      try { wv.setZoomFactor(tab.zoom); } catch { /* تجاهل */ }
      sync();
    });
    wv.addEventListener('enter-html-full-screen', () => { if (!document.body.classList.contains('fs')) { htmlFs = true; api.setFullscreen(true); } });
    wv.addEventListener('leave-html-full-screen', () => { if (htmlFs) { htmlFs = false; api.setFullscreen(false); } });
    wv.addEventListener('did-start-loading', () => { tab.loading = true; tab.error = null; sync(); });
    wv.addEventListener('did-stop-loading', () => { tab.loading = false; sync(); });
    wv.addEventListener('did-start-navigation', (e) => {
      if (e.isMainFrame && !e.isInPlace) { tab.blocked = 0; tab.hasLogin = false; tab.dirty = false; tab.matches = []; if (live()) updateToolbar(); }
    });
    wv.addEventListener('ipc-message', (e) => {
      if (e.channel === 'safar:credentials') onCredentials(tab, e.args[0]);
      else if (e.channel === 'safar:dirty') tab.dirty = true;
      else if (e.channel === 'safar:form-state') { tab.hasLogin = !!(e.args[0] && e.args[0].password); refreshMatches(tab); }
    });
    const onNav = (e) => {
      if (e.isMainFrame === false) return;
      if (e.type === 'did-navigate') siteQuick(tab);
      tab.url = e.url; tab.isNew = false;
      if (!PRIVATE && S.saveHistory) api.addHistory({ url: e.url, title: tab.title });
      sync(); saveSessionSoon();
    };
    wv.addEventListener('did-navigate', onNav);
    wv.addEventListener('did-navigate-in-page', onNav);
    wv.addEventListener('page-title-updated', (e) => {
      tab.title = e.title;
      if (!PRIVATE && S.saveHistory && tab.url) api.addHistory({ url: tab.url, title: e.title });
      renderTabs(); if (live()) updateToolbar();
    });
    wv.addEventListener('page-favicon-updated', (e) => {
      tab.favicon = (e.favicons && e.favicons[0]) || ''; renderTabs();
      const o = originOf(tab.url);
      if (!PRIVATE && S.fetchFavicons !== false && tab.favicon && o && bmUrls().some((b) => originOf(b.url) === o)) {
        api.favSave({ pageUrl: tab.url, iconUrl: tab.favicon }).then((r) => { if (r && favs[r.origin] !== r.d) { favs[r.origin] = r.d; renderBmbar(); renderNtp(); } });
      }
    });
    wv.addEventListener('did-fail-load', (e) => {
      if (!e.isMainFrame || e.errorCode === -3) return;
      tab.error = { code: e.errorCode, desc: e.errorDescription, url: e.validatedURL };
      tab.loading = false; sync();
      if (e.errorCode <= -200 && e.errorCode > -300) {   // خطأ شهادة (مثل صفحة الراوتر بشهادة ذاتية): صفحة تحذير مع خيار المتابعة
        const err = tab.error;
        api.certWhy(tab.wcId, e.validatedURL).then((c) => { if (tab.error === err) err.cert = c || { error: e.errorDescription }; if (live()) renderError(); }).catch(() => { if (live()) renderError(); });
        return;
      }
      if (e.errorCode === -20) {   // حُجب: هل السبب أنه موقع خطر؟
        const err = tab.error;
        api.safeWhy(tab.wcId, e.validatedURL).then((w) => { if (w && tab.error === err) { err.safe = w.kind; err.url = w.url; } if (live()) renderError(); }).catch(() => { if (live()) renderError(); });
        return;
      }
      if (live()) renderError();
    });
    wv.addEventListener('render-process-gone', (e) => {
      if (tab.discarded) return;
      const d = e.details || {};
      if (d.reason === 'clean-exit') return;
      tab.error = { code: d.reason === 'killed' ? 'killed' : 'crashed', desc: t('err_crashed'), url: tab.url, crashed: true };
      tab.loading = false; tab.audible = false; sync(); if (live()) renderError();
    });
    wv.addEventListener('found-in-page', (e) => {
      const r = e.result || {};
      $('#findCount').textContent = r.matches ? `${r.activeMatchOrdinal}/${r.matches}` : t('find_none');
    });
  }

  /* ───────────── رسم الواجهة ───────────── */
  function tabTitle(tb) { return tb.internal ? t('settings') : tb.isNew ? t('newtab') : (tb.title || hostname(tb.url) || tb.url || t('newtab')); }

  // شريط التبويبات: نحدّث العناصر الموجودة فقط بما تغيّر (بلا إعادة بناء كاملة)، فلا يتقطع مؤشر التحميل ولا تُعاد الأيقونات
  function renderTabs() {
    const el = $('#tabs');
    const have = new Map(); for (const n of el.children) have.set(n.dataset.id, n);
    let prev = null;
    for (const tb of tabs) {
      const key = String(tb.id);
      let n = have.get(key); have.delete(key);
      if (!n) {
        n = document.createElement('div'); n.setAttribute('role', 'tab'); n.dataset.id = key;
        n.innerHTML = `<span class="tfav"></span><span class="ttl"></span><button class="taud" hidden></button><button class="tclose">${icon('x')}</button>`;
        [n._fav, n._ttl, n._aud, n._cls] = n.children;
      }
      const cls = `tab ${tb.id === activeId ? 'active' : ''} ${inSplit(tb.id) ? 'insplit' : ''} ${tb.pinned ? 'pinned' : ''} ${tb.discarded ? 'discarded' : ''}`;
      if (n.className !== cls) n.className = cls;
      const title = tabTitle(tb);
      if (n._t !== title) { n._t = title; n.setAttribute('aria-label', title); n._ttl.textContent = title; }
      const mu = tb.muted || tb.siteMute;
      const aud = mu ? 'volx' : tb.audible ? 'vol' : '';
      if (n._a !== aud) {
        n._a = aud; n._aud.hidden = !aud; n._aud.innerHTML = aud ? icon(aud) : '';
        n._aud.classList.toggle('muted', mu);
        n._aud.setAttribute('aria-label', t(mu ? 'tab_unmute' : 'tab_mute')); n._aud.title = n._aud.getAttribute('aria-label');
      }
      const favKey = tb.internal ? 'i' : tb.isNew ? 'n' : (hostname(tb.url) || tb.title) + '|' + (tb.favicon || '');
      if (n._f !== favKey) {
        n._f = favKey;
        n._fav.innerHTML = tb.internal ? icon('settings') : tb.isNew ? icon('search') : `<span>${esc(letter(hostname(tb.url) || tb.title))}</span>${tb.favicon ? `<img src="${esc(tb.favicon)}" alt="" referrerpolicy="no-referrer">` : ''}`;
      }
      const fc = tb.loading ? 'tfav loading' : 'tfav';
      if (n._fav.className !== fc) n._fav.className = fc;
      const cl = t('close_tab'); if (n._cls.getAttribute('aria-label') !== cl) n._cls.setAttribute('aria-label', cl);
      if (n.parentNode !== el || n.previousElementSibling !== prev) el.insertBefore(n, prev ? prev.nextSibling : el.firstChild);
      prev = n;
    }
    for (const n of have.values()) n.remove();
  }

  function updateToolbar() {
    const tb = cur();
    if (!tb) return;
    const url = tb.isNew ? '' : tb.url;
    const omni = $('#omni');
    if (document.activeElement !== omni) omni.value = tb.internal ? 'safar://settings' : (/^safar-source:/.test(url) && /^view-source:/.test(tb.title) ? tb.title : /^file:/i.test(url) ? safeDecode(url) : url);
    $('#btnBack').disabled = tb.isNew || !tb.canBack;
    $('#btnForward').disabled = tb.isNew || !tb.canForward;
    const rl = tb.loading ? 'x' : 'reload'; if ($('#btnReload').dataset.ic !== rl) { $('#btnReload').dataset.ic = rl; $('#btnReload').innerHTML = icon(rl); }
    $('#btnReload').title = t(tb.loading ? 'stop' : 'reload');
    $('#btnReload').disabled = tb.isNew || !!tb.internal;

    const lock = $('#lockInd');
    if (!url) lock.hidden = true;
    else {
      lock.hidden = false;
      let bypass = false; try { bypass = certBypass.has(new URL(url).host); } catch { /* تجاهل */ }
      const secure = /^(https:|safar-source:)/i.test(url) && !bypass && !(tb.error && (tb.error.cert || (tb.error.code <= -200 && tb.error.code > -300)));
      lock.className = 'lock' + (secure ? '' : ' warn');
      lock.innerHTML = secure ? icon('lock') : `${icon('alert')}<span>${esc(t('insecure'))}</span>`;
      lock.title = t('site_info');
      lock.classList.toggle('granted', !!tb.granted);
    }
    $('#shieldCount').textContent = tb.blocked || 0;
    $('#shield').title = t('shield_tip', { n: tb.blocked || 0 });
    $('#shield').classList.toggle('off', !!url && (S.trackerAllow || []).includes(hostname(url)));

    const starred = !!url && bmUrls().some((b) => norm(b.url) === norm(url));
    $('#btnStar').classList.toggle('on', starred);
    $('#btnStar').title = t(starred ? 'star_remove' : 'star_add');
    $('#btnStar').disabled = !url;
    $('#btnMedia').hidden = !(tb.media > 0) || !!tb.internal || !!tb.isNew;
    $('#btnMedia').title = t('media_btn');
    $('#btnFill').hidden = !(tb.matches && tb.matches.length);
    $('#btnFill').title = t('af_tip');
    renderSaveBar();
    if (tb.wcId !== lastActiveWc) { lastActiveWc = tb.wcId; api.extSetActive(tb.internal || tb.isNew ? 0 : tb.wcId || 0); }

    const showPanel = tb.internal === 'settings';
    $('#panel').hidden = !showPanel;
    document.body.classList.toggle('panel-open', showPanel);
    renderExtBar();
    $('#ntp').hidden = !tb.isNew;
    $('#errpage').hidden = !(tb.error && !tb.isNew);
    if (tb.error && !tb.isNew) renderError();
    document.title = `${tabTitle(tb)} — ${t('app')}`;
  }

  function renderNtp() {
    const tiles = bmUrls().slice(0, 8).map((b) =>
      `<button class="tile" data-url="${esc(b.url)}">${favI(b.url, b.title)}<span>${esc(b.title || hostname(b.url))}</span></button>`).join('');
    $('#ntp').innerHTML = `<div class="ntp-inner">
      <h1 class="ntp-logo">${esc(t('app'))}</h1>
      <p>${esc(t('ntp_sub'))}</p>
      <form id="ntpForm" class="ntp-search">${icon('search')}<input id="ntpInput" type="text" autocomplete="off" spellcheck="false" placeholder="${esc(t('omni_ph'))}"></form>
      ${tiles ? `<div class="tiles">${tiles}</div>` : `<p class="ntp-empty">${esc(t('ntp_empty'))}</p>`}
      <div class="ntp-stat">${icon('shield')}<span id="ntpStat">${esc(t('ntp_blocked', { n: blockedTotal }))}</span></div>
    </div>`;
  }

  const safeInfo = (ss) => {
    if (!ss || !ss.count) return t('safe_none');
    const d = ss.updated ? new Date(ss.updated).toLocaleString(S.language === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    return t('safe_info', { n: ss.count.toLocaleString('en-US'), d });
  };
  function renderDanger(tb) {
    const host = hostname(tb.error.url) || tb.error.url;
    const ph = tb.error.safe === 'phish';
    $('#errpage').innerHTML = `<div class="err-inner danger">
      <div class="dz-ic">${icon('alert')}</div>
      <h2>${esc(t(ph ? 'safe_phish_t' : 'safe_mal_t'))}</h2>
      <p>${esc(t(ph ? 'safe_phish_d' : 'safe_mal_d', { host }))}</p>
      <p><code>${esc(host)}</code></p>
      <div class="err-actions"><button class="btn primary" data-act="safeBack">${esc(t('safe_back'))}</button>
        <button class="btn" data-act="safeMore">${esc(t('safe_details'))}</button></div>
      <div class="dz-more" hidden><p>${esc(t('safe_src'))}</p>
        <button class="linkbtn" data-act="safeProceed">${esc(t('safe_proceed', { host }))}</button></div></div>`;
    $('#errpage').hidden = false;
  }
  const certBypass = new Set();   // مواقع تابعتَ إليها رغم الشهادة: القفل يبقى «غير آمن»
  function renderCert(tb) {
    const e = tb.error; const c = e.cert || {};
    let host = ''; try { host = new URL(e.url).host; } catch { host = e.url; }
    const local = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|localhost)/.test(host);
    $('#errpage').innerHTML = `<div class="err-inner certwarn">
      <div class="dz-ic">${icon('alert')}</div>
      <h2>${esc(t('cert_t'))}</h2>
      <p>${esc(t('cert_d', { host }))}</p>
      ${local ? `<p class="cert-local">${esc(t('cert_local'))}</p>` : ''}
      <p><code>${esc(c.error || e.desc || '')}</code></p>
      <div class="err-actions"><button class="btn primary" data-act="safeBack">${esc(t('safe_back'))}</button>
        <button class="btn" data-act="safeMore">${esc(t('safe_details'))}</button></div>
      <div class="dz-more" hidden>
        ${c.subject || c.issuer ? `<p>${esc(t('cert_info', { s: c.subject || '-', i: c.issuer || '-' }))}</p>` : ''}
        <p>${esc(t('cert_more'))}</p>
        <button class="linkbtn" data-act="certProceed">${esc(t('safe_proceed', { host }))}</button></div></div>`;
    $('#errpage').hidden = false;
  }
  function renderError() {
    const tb = cur();
    if (!tb || !tb.error) return;
    if (tb.error.safe) return renderDanger(tb);
    if (tb.error.cert) return renderCert(tb);
    const host = hostname(tb.error.url) || tb.error.url;
    let httpOffer = false;
    try {
      httpOffer = /^http:/i.test(tb.requested) && /^https:/i.test(tb.error.url) && hostname(tb.requested) === hostname(tb.error.url);
    } catch { /* تجاهل */ }
    const cr = !!tb.error.crashed;
    $('#errpage').innerHTML = `<div class="err-inner">
      <h2>${esc(t(cr ? 'err_crashed_t' : 'err_title'))}</h2>
      <p>${esc(cr ? t(tb.error.code === 'killed' ? 'err_killed_d' : 'err_crashed_d') : t('err_desc', { host }))}</p>
      ${cr ? '' : `<p><code>${esc(tb.error.desc || '')} (${esc(tb.error.code)})</code></p>`}
      ${httpOffer ? `<p>${esc(t('err_http_d'))}</p>` : ''}
      <div class="err-actions">
        <button class="btn primary" data-act="retry">${esc(t('err_retry'))}</button>
        ${httpOffer ? `<button class="btn danger" data-act="httpFallback">${esc(t('err_http'))}</button>` : ''}
      </div></div>`;
    $('#errpage').hidden = false;
  }

  let bmOverflow = [];
  let lastActiveWc = -1;
  const barItems = () => kidsOf('bar');
  const bmItemBtn = (b) => b.type === 'folder'
    ? `<button class="bmi bmf" draggable="true" data-id="${esc(b.id)}" data-folder="${esc(b.id)}" title="${esc(b.title)}"><i class="fol">${icon('folder')}</i><span>${esc(b.title)}</span></button>`
    : `<button class="bmi" draggable="true" data-id="${esc(b.id)}" data-url="${esc(b.url)}" title="${esc(b.title)}&#10;${esc(b.url)}">${favI(b.url, b.title)}<span>${esc(b.title || hostname(b.url))}</span></button>`;
  function renderBmbar() {
    $('#bmbar').hidden = !S.showBookmarksBar;
    $('#bmitems').innerHTML = barItems().map(bmItemBtn).join('') || `<span class="bm-hint">${esc(t('ntp_empty'))}</span>`;
    $('#bmMore').title = t('bm_more');
    const hasOther = kidsOf('other').length > 0;
    $('#bmOther').hidden = !hasOther;
    $('#bmOther').innerHTML = `${icon('folder')}<span>${esc(t('bm_other'))}</span>`;
    layoutBmbar();
  }

  // المواقع التي لا تتسع في الشريط تُخفى وتظهر كلها في قائمة منسدلة بزر «⌄»
  function layoutBmbar() {
    if (!S.showBookmarksBar) return;
    const box = $('#bmitems'); const more = $('#bmMore');
    const items = $$('.bmi', box);
    items.forEach((i) => { i.style.visibility = 'visible'; });
    more.hidden = true; bmOverflow = [];
    if (!items.length) return;
    const fits = () => { const c = box.getBoundingClientRect(); return items.map((i) => { const r = i.getBoundingClientRect(); return r.left >= c.left - 0.5 && r.right <= c.right + 0.5; }); };
    let f = fits();
    if (f.every(Boolean)) return;
    more.hidden = false;
    f = fits();
    items.forEach((el, i) => { if (!f[i]) el.style.visibility = 'hidden'; });
    const bi = barItems();
    bmOverflow = bi.filter((b, i) => !f[i]);
  }

  // قائمة منسدلة بنمط Chrome: عناصر ومجلدات قابلة للتوسيع
  const bmOpen = new Set();
  let bmPop = null;
  function bmRows(list, depth) {
    return list.map((b) => {
      const pad = depth ? ` style="padding-inline-start:${12 + depth * 18}px"` : '';
      if (b.type === 'folder') {
        const open = bmOpen.has(b.id); const ks = kidsOf(b.id);
        return `<button class="mi bmfold" data-act="bmFold" data-id="${esc(b.id)}" data-bmdrag="1" data-folder="1" draggable="true"${pad}><span class="chv ${open ? 'on' : ''}">${icon('chevdown')}</span>${icon('folder')}<span>${esc(b.title)}</span></button>`
          + (open ? (ks.length ? bmRows(ks, depth + 1) : `<div class="bm-hint" style="padding-inline-start:${30 + (depth + 1) * 18}px">${esc(t('bm_folder_empty'))}</div>`) : '');
      }
      return `<button class="mi" data-act="openBm" data-id="${esc(b.id)}" data-bmdrag="1" draggable="true" data-url="${esc(b.url)}" title="${esc(b.url)}"${pad}>${favI(b.url, b.title, 'mini')}<span>${esc(b.title || hostname(b.url))}</span></button>`;
    }).join('');
  }
  function showBmPop() {
    if (!bmPop) return;
    const list = bmPop.mode === 'overflow' ? bmOverflow : kidsOf(bmPop.pid);
    const body = bmRows(list, 0) || `<div class="bm-hint" style="padding:10px 14px">${esc(t('bm_folder_empty'))}</div>`;
    const keep = $('#pop .pop-scroll') ? $('#pop .pop-scroll').scrollTop : 0;
    openPop(bmPop.anchor, `<div class="pop-scroll">${body}</div><div class="msep"></div>
      <button class="mi" data-act="panel" data-arg="bookmarks">${icon('bookmark')}<span>${esc(t('bm_manage'))}</span></button>`);
    if ($('#pop .pop-scroll')) $('#pop .pop-scroll').scrollTop = keep;
  }
  function openBmOverflow() { bmPop = { anchor: $('#bmMore'), mode: 'overflow' }; showBmPop(); }
  function openBmFolder(anchor, pid) { bmPop = { anchor, mode: 'folder', pid }; showBmPop(); }

  /* ───────────── أيقونات المفضلة ───────────── */
  let favs = {};
  const originOf = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin : ''; } catch { return ''; } };
  // أيقونة الموقع إن وُجدت، وإلا حرفه الأول
  const favI = (url, title, cls = '') => {
    const d = favs[originOf(url)];
    return d ? `<i class="${cls} has"><img src="${esc(d)}" alt=""></i>` : `<i class="${cls}">${esc(letter(title || hostname(url)))}</i>`;
  };
  let favBusy = false;
  async function ensureFavicons() {
    if (PRIVATE || favBusy) return;
    favBusy = true;
    try {
      favs = await api.favEnsure({ origins: bmUrls().map((b) => originOf(b.url)), fetch: S.fetchFavicons !== false });
      renderBmbar(); renderNtp();
      if (panelSection === 'bookmarks') refreshPanelBody();
    } catch { /* تجاهل */ } finally { favBusy = false; }
  }

  /* ───────────── المفضلة ───────────── */
  async function saveBookmarks() { await api.setBookmarks(bookmarks); renderBmbar(); renderNtp(); updateToolbar(); ensureFavicons(); }

  /* ───── رمز QR ───── */
  function showQr(url) {
    let q; try { q = qrcode(0, 'M'); q.addData(url); q.make(); } catch { toast(t('qr_fail')); return; }
    const n = q.getModuleCount(); const sc = Math.max(4, Math.floor(480 / (n + 8))); const m = 4; const size = (n + 2 * m) * sc;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, size, size); c.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect((k + m) * sc, (r + m) * sc, sc, sc);
    const data = cv.toDataURL('image/png');
    const box = $('#modal'); document.body.classList.add('modal-open');
    box.innerHTML = `<div class="dlg qr"><h3>${esc(t('qr_title'))}</h3><img src="${data}" width="256" height="256" alt="QR" style="image-rendering:pixelated;background:#fff;border-radius:8px;display:block;margin:6px auto">
      <p class="qr-url">${esc(url)}</p><div class="dlg-actions"><button type="button" class="btn" data-x>${esc(t('close'))}</button>
      <button type="button" class="btn" data-copy>${esc(t('qr_copy'))}</button><button type="button" class="btn primary" data-dl>${esc(t('qr_download'))}</button></div></div>`;
    box.hidden = false;
    const close = () => { box.hidden = true; box.innerHTML = ''; box._esc = null; document.body.classList.remove('modal-open'); };
    $('[data-x]', box).onclick = close; box._esc = close; box.onmousedown = (e) => { if (e.target === box) close(); };
    $('[data-dl]', box).onclick = () => { const a = document.createElement('a'); a.href = data; a.download = 'qr-' + (hostname(url) || 'page') + '.png'; document.body.appendChild(a); a.click(); a.remove(); };
    $('[data-copy]', box).onclick = async () => {
      try { const b = await (await fetch(data)).blob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast(t('copied')); } catch { toast(t('qr_fail')); }
    };
  }

  // قائمة سياق عنصر المفضلة (من الشريط أو القوائم المنسدلة)
  // نقل عنصر: قبل/بعد عنصر آخر أو داخل مجلد (يُستخدم في القائمة المنسدلة وصفحة الإدارة)
  async function moveBm(id, tid, where) {
    const i = bookmarks.findIndex((b) => b.id === id); const tgt = bookmarks.find((b) => b.id === tid);
    if (i < 0 || !tgt || id === tid) return;
    if (where === 'into' && tgt.type !== 'folder') where = 'after';
    const mv = bookmarks[i];
    if (mv.type === 'folder' && descIds(id).has(where === 'into' ? tid : parOf(tgt))) return;
    bookmarks.splice(i, 1);
    if (where === 'into') { mv.parent = tid; bookmarks.push(mv); if (bmPop) bmOpen.add(tid); }
    else {
      const p = parOf(tgt); if (p === 'bar') delete mv.parent; else mv.parent = p;
      let to = bookmarks.findIndex((b) => b.id === tid); if (where === 'after') to += 1;
      bookmarks.splice(to, 0, mv);
    }
    await saveBookmarks();
    setTimeout(() => { if (bmPop && !$('#pop').hidden) showBmPop(); rp(); }, 60);
  }
  function bmContext(el, e) {
    const b = bookmarks.find((x) => x.id === el.dataset.id);
    const url = (b && b.url) || el.dataset.url; if (!b && !url) return;
    const id = b ? esc(b.id) : '';
    const mi = (act, ic, label) => `<button class="mi" data-act="${act}" data-id="${id}" data-url="${esc(url || '')}">${icon(ic)}<span>${esc(label)}</span></button>`;
    const html = (url ? mi('openBm', 'globe', t('bm_open')) + mi('openBmTab', 'plus', t('bm_open_tab')) + mi('openBmSplit', 'expand', t('bm_open_split')) + '<div class="msep"></div>' : '')
      + (b ? mi('bmEdit', 'edit', t('edit')) + mi('bmDelete', 'trash', t('delete')) : '');
    openCtx(e.clientX, e.clientY, html);
  }

  async function toggleBookmark() {
    const tb = cur();
    if (!tb || tb.isNew || !tb.url) return;
    let b = bmUrls().find((x) => norm(x.url) === norm(tb.url));
    const fresh = !b;
    if (fresh) {
      b = { id: uid(), title: tb.title || hostname(tb.url), url: tb.url };
      if (lastBmFolder !== 'bar' && (lastBmFolder === 'other' || folderById(lastBmFolder))) b.parent = lastBmFolder;
      bookmarks.push(b);
      if (!PRIVATE && S.fetchFavicons !== false && tb.favicon) api.favSave({ pageUrl: tb.url, iconUrl: tb.favicon }).then((r) => { if (r) { favs[r.origin] = r.d; renderBmbar(); renderNtp(); } });
      await saveBookmarks();
    }
    const r = await modal({ title: t(fresh ? 'bm_saved' : 'bm_edit'), ok: t('bm_done'), extra: t('bm_remove'),
      fields: [{ key: 'title', label: t('bm_name'), value: b.title }, { key: 'folder', label: t('bm_folder'), type: 'select', options: folderOptions(), value: parOf(b) }] });
    if (r && r.__extra) { bookmarks = bookmarks.filter((x) => x.id !== b.id); toast(t('bm_removed')); await saveBookmarks(); return; }
    if (r) {
      b.title = r.title.trim() || hostname(b.url);
      if (r.folder === 'bar') delete b.parent; else b.parent = r.folder;
      lastBmFolder = r.folder;
      await saveBookmarks();
    } else if (fresh) toast(t('bm_added'));
  }

  /* ───────────── شريط العنوان والاقتراحات ───────────── */
  function focusAddress() { const o = $('#omni'); o.focus(); o.select(); }
  function closeSuggest() { $('#suggest').hidden = true; sgItems = []; sgIndex = -1; }

  function buildSuggest() {
    const q = $('#omni').value.trim();
    if (!q) return closeSuggest();
    const ql = q.toLowerCase();
    const seen = new Set();
    const match = [];
    for (const b of bmUrls()) {
      if ((b.title + ' ' + b.url).toLowerCase().includes(ql) && !seen.has(b.url)) { seen.add(b.url); match.push({ kind: 'bm', title: b.title, url: b.url }); }
    }
    for (const h of histCache) {
      if (match.length >= 7) break;
      if ((h.title + ' ' + h.url).toLowerCase().includes(ql) && !seen.has(h.url)) { seen.add(h.url); match.push({ kind: 'hist', title: h.title, url: h.url }); }
    }
    sgItems = [{ kind: 'search', q }, ...match.slice(0, 6)];
    sgIndex = -1;
    $('#suggest').innerHTML = sgItems.map((s, i) => s.kind === 'search'
      ? `<div class="sg" data-i="${i}">${icon('search')}<b>${esc(t('search_for', { q: s.q }))}</b></div>`
      : `<div class="sg" data-i="${i}">${icon(s.kind === 'bm' ? 'star' : 'clock')}<b>${esc(s.title || hostname(s.url))}</b><small>${esc(s.url)}</small></div>`).join('');
    $('#suggest').hidden = false;
  }

  function pickSuggest(i) {
    const s = sgItems[i];
    const tb = cur();
    if (!s || !tb) return;
    closeSuggest();
    navigate(tb, s.kind === 'search' ? searchUrl(s.q) : s.url);
    $('#omni').blur();
  }

  function markSuggest() {
    $$('.sg', $('#suggest')).forEach((el, i) => el.classList.toggle('on', i === sgIndex));
    if (sgIndex >= 0 && sgItems[sgIndex].kind !== 'search') $('#omni').value = sgItems[sgIndex].url;
  }

  /* ───────────── القائمة ───────────── */
  function menuOpen() { return !$('#menu').hidden || !$('#pop').hidden; }
  function closeMenu() { $('#menu').hidden = true; $('#pop').hidden = true; $('#scrim').hidden = true; }
  function openPop(anchor, html) {
    const pop = $('#pop');
    $('#menu').hidden = true;
    pop.innerHTML = html;
    pop.dataset.kind = '';
    pop.hidden = false; $('#scrim').hidden = false;
    const r = anchor.getBoundingClientRect();
    pop.style.top = Math.round(r.bottom + 6) + 'px';
    if (document.documentElement.dir === 'rtl') { pop.style.left = Math.max(8, Math.round(r.left)) + 'px'; pop.style.right = 'auto'; }
    else { pop.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px'; pop.style.left = 'auto'; }
  }
  // قائمة زر أيمن عند موضع الفأرة: صغيرة، ولا تخرج من حدود النافذة
  function openCtx(x, y, html) {
    const pop = $('#pop');
    $('#menu').hidden = true;
    pop.innerHTML = html; pop.dataset.kind = 'ctx';
    pop.style.left = '0px'; pop.style.right = 'auto'; pop.style.top = '0px';
    pop.hidden = false; $('#scrim').hidden = false;
    const w = pop.offsetWidth; const h = pop.offsetHeight;
    const rtl = document.documentElement.dir === 'rtl';
    let left = rtl ? x - w : x;
    left = Math.max(6, Math.min(left, innerWidth - w - 6));
    let top = y + 2; if (top + h > innerHeight - 6) top = Math.max(6, y - h - 2);
    pop.style.left = Math.round(left) + 'px'; pop.style.top = Math.round(top) + 'px';
  }
  function openMenu() {
    const tb = cur();
    const z = Math.round(((tb && tb.zoom) || (S.defaultZoom || 100) / 100) * 100);
    const mi = (act, ic, label, extra = '', arg = '') =>
      `<button class="mi" data-act="${act}" data-arg="${arg}">${icon(ic)}<span>${esc(label)}</span>${extra}</button>`;
    $('#menu').innerHTML = [
      upd && upd.state === 'ready' ? `<button class="mi updmi" data-act="updRestart">${icon('download')}<span>${esc(t('upd_restart'))}</span><em>${esc(upd.version)}</em></button><div class="msep"></div>` : '',
      mi('newTab', 'plus', t('m_newtab'), '<em>Ctrl+T</em>'),
      mi('newPrivate', 'mask', t('m_private'), '<em>Ctrl+Shift+N</em>'),
      '<div class="msep"></div>',
      mi('panel', 'bookmark', t('m_bookmarks'), '', 'bookmarks'),
      mi('panel', 'clock', t('m_history'), '<em>Ctrl+H</em>', 'history'),
      mi('panel', 'download', t('m_downloads'), '<em>Ctrl+J</em>', 'downloads'),
      mi('panel', 'puzzle', t('m_extensions'), '', 'extensions'),
      mi('panel', 'key', t('m_passwords'), '', 'passwords'),
      mi('toggleBmbar', 'star', t('m_bmbar'), S.showBookmarksBar ? `<span class="tick">${icon('check')}</span>` : ''),
      '<div class="msep"></div>',
      `<div class="mzoom">${icon('search')}<span>${esc(t('m_zoom'))}</span>
        <button class="ibtn sm" data-act="zoomOut" aria-label="-">−</button><b id="zoomVal">${z}%</b><button class="ibtn sm" data-act="zoomIn" aria-label="+">+</button></div>`,
      mi('fullscreen', 'expand', t('m_fullscreen'), '<em>F11</em>'),
      mi('find', 'search', t('m_find'), '<em>Ctrl+F</em>'),
      mi('print', 'print', t('m_print'), '<em>Ctrl+P</em>'),
      mi('shotMenu', 'expand', t('m_shot'), '<em>Ctrl+Shift+S</em>'),
      mi('taskManager', 'cpu', t('m_tm'), '<em>Shift+Esc</em>'),
      mi('devtools', 'code', t('m_devtools'), '<em>F12</em>'),
      '<div class="msep"></div>',
      mi('panel', 'settings', t('m_settings'), '<em>Ctrl+,</em>', 'general'),
      mi('panel', 'info', t('m_about'), '', 'about'),
      '<div class="msep"></div>',
      mi('quitApp', 'power', t('m_quit'))
    ].join('');
    $('#scrim').hidden = false;
    $('#menu').hidden = false;
  }

  /* ───────────── النافذة المنبثقة ───────────── */
  function genPassword(len = 20) {
    const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*-_=+';
    const lim = Math.floor(4294967296 / cs.length) * cs.length;
    let out = '';
    while (out.length < len) {
      const a = new Uint32Array(len);
      crypto.getRandomValues(a);
      for (const v of a) if (v < lim && out.length < len) out += cs[v % cs.length];
    }
    return out;
  }

  function fieldHtml(f) {
    const id = `f_${f.key}`;
    if (f.type === 'checkbox') {
      return `<div class="fld chk"><input type="checkbox" id="${id}" name="${f.key}" ${f.value ? 'checked' : ''}><label for="${id}">${esc(f.label)}</label></div>`;
    }
    if (f.type === 'password') {
      return `<div class="fld"><label for="${id}">${esc(f.label)}</label><div class="inl">
        <input type="password" id="${id}" name="${f.key}" value="${esc(f.value || '')}" autocomplete="off">
        <button type="button" class="btn sm" data-show>${esc(t('pw_show'))}</button>
        <button type="button" class="btn sm" data-gen>${esc(t('pw_generate'))}</button></div></div>`;
    }
    if (f.type === 'select') {
      return `<div class="fld"><label for="${id}">${esc(f.label)}</label><select id="${id}" name="${f.key}">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    }
    return `<div class="fld"><label for="${id}">${esc(f.label)}</label><input type="text" id="${id}" name="${f.key}" value="${esc(f.value || '')}" autocomplete="off" spellcheck="false"></div>`;
  }

  function modal({ title, message = '', fields = [], ok, danger = false, extra = '' }) {
    return new Promise((resolve) => {
      const box = $('#modal');
      document.body.classList.add('modal-open');
      box.innerHTML = `<form class="dlg" novalidate><h3>${esc(title)}</h3>${message ? `<p>${esc(message)}</p>` : ''}
        ${fields.map(fieldHtml).join('')}
        <div class="dlg-actions">${extra ? `<button type="button" class="btn danger" data-extra style="margin-inline-end:auto">${esc(extra)}</button>` : ''}<button type="button" class="btn" data-x>${esc(t('cancel'))}</button>
        <button class="btn ${danger ? 'danger fill' : 'primary'}">${esc(ok || t('save'))}</button></div></form>`;
      box.hidden = false;
      const form = $('form', box);
      const close = (v) => { box.hidden = true; box.innerHTML = ''; box._esc = null; document.body.classList.remove('modal-open'); resolve(v); };
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const out = {};
        for (const f of fields) { const el = form.elements[f.key]; out[f.key] = f.type === 'checkbox' ? el.checked : el.value; }
        close(out);
      });
      $('[data-x]', form).onclick = () => close(null);
      const ex = $('[data-extra]', form); if (ex) ex.onclick = () => close({ __extra: true });
      box.onmousedown = (e) => { if (e.target === box) close(null); };
      box._esc = () => close(null);
      const pw = $('input[type=password]', form);
      const sh = $('[data-show]', form);
      const gn = $('[data-gen]', form);
      if (sh) sh.onclick = () => { const h = pw.type === 'password'; pw.type = h ? 'text' : 'password'; sh.textContent = t(h ? 'pw_hide' : 'pw_show'); };
      if (gn) gn.onclick = () => { pw.value = genPassword(); pw.type = 'text'; sh.textContent = t('pw_hide'); };
      const first = $('input:not([type=checkbox])', form);
      if (first) first.focus();
    });
  }

  /* ───────────── لوحة الإعدادات ───────────── */
  const NAV = [['general', 'settings'], ['appearance', 'sun'], ['privacy', 'shield'], ['passwords', 'key'],
    ['downloads', 'download'], ['extensions', 'puzzle'], ['backup', 'shield'], ['bookmarks', 'bookmark'], ['history', 'clock'], ['about', 'info']];

  const row = (label, desc, ctrl) =>
    `<div class="row"><div class="rl"><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div><div class="rc">${ctrl}</div></div>`;
  const getv = (key) => (key.startsWith('pd.') ? (S.permDefault || {})[key.slice(3)] || 'ask' : key.split('.').reduce((o, k) => (o ? o[k] : undefined), S));
  const sw = (key) => `<label class="sw"><input type="checkbox" data-set="${key}" ${getv(key) ? 'checked' : ''}><i></i></label>`;
  const sel = (key, opts) => `<select data-set="${key}">${opts.map(([v, l]) =>
    `<option value="${esc(v)}" ${String(v) === String(getv(key)) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

  /* ───────── حماية كلمات السر ───────── */
  async function ensureUnlocked() {
    let st = await api.pwStatus();
    if (st.unlocked) return true;
    if (st.needsSetup) {
      const r = await modal({ title: t('pw_setup_title'), message: t('pw_setup_desc'), ok: t('pw_setup_btn'), fields: [
        { key: 'a', type: 'password', label: t('pw_master') }, { key: 'b', type: 'password', label: t('pw_master2') }] });
      if (!r) return false;
      if (r.a.length < 8) { toast(t('pw_err_short')); return false; }
      if (r.a !== r.b) { toast(t('pw_err_match')); return false; }
      return (await api.pwSetMaster({ password: r.a })).ok;
    }
    if (st.method === 'hello') {
      const r = await api.pwUnlock({ via: 'hello' });
      if (r.ok) return true;
      toast(t(r.error === 'Canceled' ? 'pw_hello_cancel' : 'pw_hello_failed'));
      if (!st.hasMaster) return false;
    }
    const r = await modal({ title: t('pw_locked_title'), message: t('pw_locked_desc'), ok: t('pw_unlock'), fields: [{ key: 'p', type: 'password', label: t('pw_master') }] });
    if (!r) return false;
    const res = await api.pwUnlock({ password: r.p });
    if (res.ok) return true;
    toast(res.error === 'wait' || res.wait ? t('pw_wait', { s: res.wait }) : t('pw_wrong'));
    return false;
  }
  async function getPass(id, purpose) {
    let p = await api.pwGet(id, purpose);
    if (p === null) { if (!(await ensureUnlocked())) return null; p = await api.pwGet(id, purpose); }
    return p;
  }
  function lockHtml(st, titleKey = 's_passwords') {
    const head = `<h3>${esc(t(titleKey))}</h3>`;
    if (st.needsSetup) {
      return `${head}<div class="lockbox">${icon('lock')}<h4>${esc(t('pw_setup_title'))}</h4><p>${esc(t('pw_setup_desc'))}</p>
        <input type="password" id="mp1" placeholder="${esc(t('pw_master'))}" autocomplete="new-password">
        <input type="password" id="mp2" placeholder="${esc(t('pw_master2'))}" autocomplete="new-password">
        <p id="mpMsg" class="note warn" hidden></p><button class="btn primary" data-act="pwSetMaster">${esc(t('pw_setup_btn'))}</button></div>`;
    }
    return `${head}<div class="lockbox">${icon('lock')}<h4>${esc(t('pw_locked_title'))}</h4><p>${esc(t('pw_locked_desc'))}</p>
      ${st.method === 'hello' ? `<button class="btn primary" data-act="pwUnlockHello">${esc(t('pw_hello'))}</button><small>${esc(t('pw_hello_note'))}</small>` : ''}
      ${st.hasMaster ? `<input type="password" id="mpUnlock" placeholder="${esc(t('pw_master'))}" autocomplete="off"><button class="btn ${st.method === 'hello' ? '' : 'primary'}" data-act="pwUnlockMaster">${esc(t('pw_unlock'))}</button>` : ''}
      <p id="mpMsg" class="note warn" hidden></p></div>`;
  }

  const fmtSize = (n) => {
    if (!n || n < 0) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${u[i]}`;
  };
  async function refreshPanelBody() {
    const sec = panelSection;
    if (!sec || !$('#pwrap')) return;
    const html = await SECTIONS[sec]();
    if (panelSection === sec && $('#pwrap')) $('#pwrap').innerHTML = html;
  }

  const extErrText = (code) => {
    const k = 'ext_err_' + code;
    return window.I18N.ar[k] ? t(k) : t('ext_err_generic');
  };
  const bkErrText = (r) => {
    const code = r && r.error;
    if (code === 'wait' || (r && r.wait)) return t('pw_wait', { s: r.wait });
    const k = 'bk_err_' + code;
    return window.I18N.ar[k] ? t(k) : t('bk_err_generic');
  };

  const SECTIONS = {
    general: async () => { let g = null; try { g = await api.gpuInfo(); } catch { /* تجاهل */ } const dst = await api.defaultStatus().catch(() => null); return `<h3>${esc(t('s_general'))}</h3>
      ${dst && dst.supported ? row(t('def_title'), dst.isDefault ? t('def_is') : t('def_not'), dst.isDefault ? '' : `<button class="btn primary sm" data-act="defMake">${esc(t('def_make'))}</button>`) : ''}
      ${row(t('language'), '', sel('language', [['ar', t('lang_ar')], ['en', t('lang_en')]]))}
      ${row(t('homepage'), '', sel('homepage', [['newtab', t('hp_newtab')], ['custom', t('hp_custom')]]) +
        (S.homepage === 'custom' ? `<input type="text" data-set="homeUrl" value="${esc(S.homeUrl)}" placeholder="${esc(t('hp_url_ph'))}">` : ''))}
      ${row(t('startup'), '', sel('startup', [['newtab', t('st_newtab')], ['restore', t('st_restore')]]))}
      ${row(t('engine'), t('engine_d'), sel('searchEngine', Object.entries(ENGINES).map(([k, v]) => [k, v.name])))}
      ${row(t('spell'), t('spell_d'), sw('spellcheck'))}
      ${S.spellcheck !== false ? row(t('spell_langs'), '', ['ar', 'en', 'fr', 'es', 'de'].map((l) => `<label class="chk-i"><input type="checkbox" data-spl="${l}" ${(S.spellLangs || []).includes(l) ? 'checked' : ''}> ${esc(t('sl_' + l))}</label>`).join(' ')) : ''}
      ${S.spellcheck !== false ? row(t('spell_dict'), t('spell_dict_d'), `<button class="btn sm" data-act="spellDict">${esc(t('spell_manage'))}</button>`) : ''}
      ${row(t('fast_start'), t('fast_start_d'), sw('fastStart'))}
      ${row(t('ask_download'), t('ask_download_d'), sw('askDownloadLocation'))}
      ${row(t('gm_title'), t('gm_desc'), sel('googleMode', [['chrome', t('gm_chrome')], ['firefox', t('gm_firefox')]]))}
      ${row(t('ms_title'), t('ms_d'), sw('memorySaver') + (S.memorySaver !== false ? ' ' + sel('memorySaverMin', [['15', t('ms_m', { n: 15 })], ['30', t('ms_m', { n: 30 })], ['60', t('ms_h', { n: 1 })], ['120', t('ms_h', { n: 2 })]]) : ''))}
      ${row(t('gpu_title'), t('gpu_desc') + (g ? ' · ' + t(g.active ? 'gpu_on' : 'gpu_off') + ' · ' + t(g.video ? 'gpu_vd_on' : 'gpu_vd_off') : ''), sw('hardwareAcceleration') +
        (g && g.boot !== (S.hardwareAcceleration !== false) ? ` <button class="btn primary sm" data-act="relaunch">${esc(t('relaunch'))}</button>` : ''))}`; },

    appearance: async () => `<h3>${esc(t('s_appearance'))}</h3>
      <h4>${esc(t('themes'))}</h4>
      <div class="thgrid">${[{ id: 'default', mode: null }, ...THEMES].map((x) => {
        const v = x.v || {}; const on = (S.colorTheme || 'default') === x.id;
        const sw3 = x.id === 'default' ? ['#e4eaf0', '#13202d', '#0b8f9c'] : [v.bar, v.surface, v.accent];
        return `<button class="thcard ${on ? 'on' : ''}" data-act="setTheme" data-id="${x.id}" aria-pressed="${on}">
          <span class="thprev" style="background:${x.id === 'default' ? 'linear-gradient(135deg,#f7f9fb 50%,#121c29 50%)' : v.bg}"><i style="background:${sw3[0]}"></i><i style="background:${sw3[1]}"></i><i style="background:${sw3[2]}"></i></span>
          <span class="thnm">${esc(t('thm_' + x.id))}</span></button>`;
      }).join('')}</div>
      ${row(t('theme'), t('theme_d'), sel('theme', [['system', t('th_system')], ['light', t('th_light')], ['dark', t('th_dark')]]))}
      ${row(t('accent_color'), t('accent_color_d'), `<input type="color" id="accPick" value="${/^#[0-9a-f]{6}$/i.test(S.accentColor || '') ? S.accentColor : '#0b8f9c'}"><button class="btn sm" data-act="accReset">${esc(t('accent_reset'))}</button>`)}
      ${row(t('show_bmbar'), t('show_bmbar_d'), sw('showBookmarksBar'))}
      ${row(t('default_zoom'), '', sel('defaultZoom', [80, 90, 100, 110, 125, 150, 175, 200].map((z) => [z, z + '%'])))}`,

    privacy: async () => { const ss = await api.safeStatus().catch(() => null); return `<h3>${esc(t('s_privacy'))}</h3>
      ${row(t('safe_title'), t('safe_d'), sw('safeBrowsing'))}
      ${S.safeBrowsing !== false ? row(t('safe_lists'), safeInfo(ss), `<button class="btn sm" data-act="safeRefresh">${esc(t('safe_refresh'))}</button>`) : ''}
      ${row(t('p_trackers'), t('p_trackers_d'), sw('blockTrackers'))}
      ${row(t('p_https'), t('p_https_d'), sw('httpsOnly'))}
      ${row(t('p_gpc'), t('p_gpc_d'), sw('sendGpc'))}
      ${row(t('p_3pc'), t('p_3pc_d'), sw('blockThirdPartyCookies'))}
      ${row(t('p_referrer'), t('p_referrer_d'), sw('stripReferrer'))}
      ${row(t('p_webrtc'), t('p_webrtc_d'), sw('protectWebRTC'))}
      ${row(t('p_favicons'), t('p_favicons_d'), sw('fetchFavicons'))}
      ${row(t('p_history'), t('p_history_d'), sw('saveHistory'))}
      ${row(t('p_clear_exit'), t('p_clear_exit_d'), sw('clearOnExit'))}
      <h4>${esc(t('p_perms'))}</h4><p class="note">${esc(t('p_perms_d'))}</p>
      ${['geolocation', 'camera', 'microphone', 'notifications'].map((k) => row(t('pk_' + k), '', sel('pd.' + k, [['ask', t('pd_ask')], ['block', t('pd_block')]]))).join('')}
      ${row(t('perm_clip'), '', sw('perm.clipboard'))}
      ${row(t('xsp_title'), t('xsp_d'), `<button class="btn sm" data-act="sitePermsList">${esc(t('xsp_open'))}</button>`)}
      <div class="toolbar-row" style="margin-top:22px"><button class="btn danger" data-act="clearData">${icon('trash')}${esc(t('clear_data'))}</button></div>`; },

    passwords: async () => {
      if (!(await api.pwAvailable())) return `<h3>${esc(t('s_passwords'))}</h3><p class="note warn">${esc(t('pw_unavailable'))}</p>`;
      const st = await api.pwStatus();
      if (!st.unlocked) return lockHtml(st);
      cache.pw = (await api.pwList()) || [];
      const items = cache.pw.map((p) => `<div class="item" data-id="${esc(p.id)}"><i>${esc(letter(hostname(p.site) || p.site))}</i>
        <div class="it"><b>${esc(p.site)}</b><small>${esc(p.user)}</small><code class="pwv" hidden></code></div>
        <div class="acts">
          <button class="ibtn sm" data-act="pwCopyUser" data-id="${esc(p.id)}" title="${esc(t('pw_copy_user'))}">${icon('copy')}</button>
          <button class="ibtn sm" data-act="pwCopyPass" data-id="${esc(p.id)}" title="${esc(t('pw_copy_pass'))}">${icon('key')}</button>
          <button class="ibtn sm" data-act="pwReveal" data-id="${esc(p.id)}" title="${esc(t('pw_show'))}">${icon('eye')}</button>
          <button class="ibtn sm" data-act="pwEdit" data-id="${esc(p.id)}" title="${esc(t('edit'))}">${icon('edit')}</button>
          <button class="ibtn sm" data-act="pwDelete" data-id="${esc(p.id)}" title="${esc(t('delete'))}">${icon('trash')}</button></div></div>`).join('');
      const never = (S.neverSave || []).map((h) => `<div class="item"><i>${esc(letter(h))}</i><div class="it"><b>${esc(h)}</b></div>
        <div class="acts"><button class="btn sm" data-act="neverRemove" data-host="${esc(h)}">${esc(t('pw_never_remove'))}</button></div></div>`).join('');
      return `<h3>${esc(t('s_passwords'))}</h3><p class="note">${esc(t('pw_note'))}</p>
        <h4>${esc(t('pw_protect'))}</h4>
        ${row(t('pw_method'), '', sel('pwMethod', [['auto', t('pw_method_auto')], ['master', t('pw_method_master')]]))}
        ${row(t('pw_autolock'), '', sel('pwLockMinutes', [1, 5, 15, 30].map((n) => [n, t('pw_min', { n })])))}
        ${row(t('pw_fill_auth'), t('pw_fill_auth_d'), sw('pwFillAuth'))}
        <div class="toolbar-row" style="margin-top:12px"><button class="btn" data-act="pwChangeMaster">${esc(t(st.hasMaster ? 'pw_change_master' : 'pw_create_master'))}</button>
          <button class="btn" data-act="pwLockNow">${icon('lock')}${esc(t('pw_lock_now'))}</button></div>
        <h4>${esc(t('s_passwords'))}</h4>
        ${row(t('pw_offer'), t('pw_offer_d'), sw('savePasswords'))}
        <div class="toolbar-row" style="margin-top:16px"><button class="btn primary" data-act="pwAdd">${icon('plus')}${esc(t('pw_add'))}</button></div>
        ${items ? `<div class="list">${items}</div>` : `<p class="note">${esc(t('pw_empty'))}</p>`}
        ${never ? `<h4>${esc(t('pw_never'))}</h4><div class="list">${never}</div>` : ''}`;
    },

    downloads: async () => {
      const list = await api.dlList();
      const items = list.map((d) => dlRow(d)).join('');
      setTimeout(async () => { let v = ''; try { v = await api.mediaVersion(); } catch { /* تجاهل */ } const el = $('#ytver'); if (el && v) el.textContent = ' · yt-dlp ' + v; }, 0);
      return `<h3>${esc(t('s_downloads'))}</h3>
        <div class="toolbar-row"><button class="btn danger" data-act="dlClear">${icon('trash')}${esc(t('dl_clear'))}</button></div>
        ${items ? `<div class="list">${items}</div>` : `<p class="note">${esc(t('dl_empty'))}</p>`}
        <h4>${esc(t('idm_title'))}</h4>
        ${row(t('idm_lite'), t('idm_lite_d'), sw('idmLite'))}
        ${S.idmLite ? row(t('idm_path'), '', `<input type="text" data-set="idmPath" value="${esc(S.idmPath || '')}" placeholder="C:\\Program Files (x86)\\Internet Download Manager\\IDMan.exe" spellcheck="false" dir="ltr">
          <button class="btn sm" data-act="idmDetect">${esc(t('idm_detect'))}</button><button class="btn sm" data-act="idmBrowse">${esc(t('idm_browse'))}</button>`) : ''}
        <div class="row"><div class="rl"><b>${esc(t('media_tool'))}</b><small>${esc(t('media_tool_d'))}<span id="ytver"></span></small></div><div class="rc"><button class="btn sm" data-act="mediaUpdate">${esc(t('media_update'))}</button></div></div>`;
    },

    extensions: async () => {
      const list = await api.extList();
      applyExtList(list);
      const items = list.map((x) => `<div class="item"><i>${esc(letter(x.name))}</i>
        <div class="it"><b>${esc(x.name)}</b><small>v${esc(x.version)}${x.error ? ' · ' + esc(x.error) : ''}</small>${x.unsupported && x.unsupported.length ? `<small class="warn-s">${esc(t('ext_warn', { list: x.unsupported.join(', ') }))}</small>` : ''}</div>
        <div class="acts">${x.popup ? `<button class="ibtn sm pinb ${x.pinned ? 'on' : ''}" data-act="extPin" data-key="${esc(x.key)}" title="${esc(t(x.pinned ? 'ext_unpin' : 'ext_pin'))}">${icon('pin')}</button>` : ''}${x.enabled ? `<button class="ibtn sm" data-act="extDiag" data-key="${esc(x.key)}" data-name="${esc(x.name)}" title="${esc(t('ext_diag'))}">${icon('info')}</button>` : ''}${x.hasOptions && x.enabled ? `<button class="ibtn sm" data-act="extOptions" data-key="${esc(x.key)}" title="${esc(t('ext_options'))}">${icon('settings')}</button>` : ''}<label class="sw"><input type="checkbox" data-ext="${esc(x.key)}" ${x.enabled ? 'checked' : ''}><i></i></label>
        <button class="ibtn sm" data-act="extRemove" data-key="${esc(x.key)}" title="${esc(t('delete'))}">${icon('trash')}</button></div></div>`).join('');
      return `<h3>${esc(t('s_extensions'))}</h3><p class="note">${esc(t('ext_intro'))}</p>
        <div class="toolbar-row"><input type="text" id="extId" placeholder="${esc(t('ext_store_ph'))}" spellcheck="false" autocomplete="off">
          <button class="btn primary" data-act="extInstall">${icon('plus')}${esc(t('ext_install'))}</button>
          <button class="btn" data-act="extFolder">${esc(t('ext_folder'))}</button>
          <button class="btn" data-act="extOpenStore">${icon('globe')}${esc(t('ext_open_store'))}</button></div>
        <p class="note">${esc(t('ext_store_note'))}</p><p id="extMsg" class="note warn" hidden></p>
        ${items ? `<div class="list">${items}</div><p class="note" style="margin-top:12px">${esc(t('ext_reload'))} ${esc(t('ext_private_note'))}</p>` : `<p class="note">${esc(t('ext_empty'))}</p>`}`;
    },

    backup: async () => {
      const brs = await api.importDetect().catch(() => []);
      const opts = brs.flatMap((b) => b.profiles.map((p) => [`${b.id}|${p.dir}`, b.profiles.length > 1 ? `${b.name} — ${p.name}` : b.name]));
      const imp = `<h4>${esc(t('imp_title'))}</h4><p class="note">${esc(t('imp_intro'))}</p>
        ${opts.length ? row(t('imp_from'), '', `<select id="impSel">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`)
          + `<div class="bk-list">${[['bm', 'imp_bm'], ['hist', 'imp_hist'], ['pw', 'imp_pw']].map(([k, l]) => `<label class="bk-row"><input type="checkbox" data-imp="${k}" checked><span><b>${esc(t(l))}</b></span></label>`).join('')}</div>`
          : `<p class="note">${esc(t('imp_none'))}</p>`}
        <div class="toolbar-row">${opts.length ? `<button class="btn primary" data-act="impRun">${esc(t('imp_run'))}</button>` : ''}<button class="btn" data-act="impCsv">${esc(t('imp_csv'))}</button></div>
        <p class="note" id="impRes" hidden></p>`;
      const withImp = (html) => html.replace('</h3>', '</h3>' + imp + `<h4>${esc(t('bk_title2'))}</h4>`);
      if (!(await api.pwAvailable())) return withImp(`<h3>${esc(t('s_backup'))}</h3><p class="note warn">${esc(t('bk_err_nokey'))}</p>`);
      const st = await api.pwStatus();
      if (!st.unlocked) return withImp(lockHtml(st, 's_backup'));
      const info = await api.backupInfo();
      const loc = S.language === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
      const last = info.last ? new Date(info.last).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' }) : t('bk_never');
      const parts = [['settings', 'bk_p_settings'], ['bookmarks', 'bk_p_bookmarks'], ['passwords', 'bk_p_passwords'], ['history', 'bk_p_history'],
        ['extensions', 'bk_p_extensions'], ['downloads', 'bk_p_downloads']];
      const rows = parts.map(([id, k]) => `<label class="bk-row"><input type="checkbox" data-bk="${id}" ${id === 'history' || id === 'downloads' ? '' : 'checked'}>
        <span><b>${esc(t(k))}</b><small>${esc(id === 'settings' ? '' : t('bk_items', { n: info.counts[id] }))}</small></span></label>`).join('');
      return `<h3>${esc(t('s_backup'))}</h3>${imp}<h4>${esc(t('bk_title2'))}</h4><p class="note">${esc(t('bk_intro'))}</p>
        ${row(t('bk_last'), '', `<span>${esc(last)}</span>`)}
        <h4>${esc(t('bk_choose'))}</h4><div class="bk-list">${rows}</div>
        ${row(t('bk_pass'), t('bk_pass_note'), '<input type="password" id="bkPass" autocomplete="new-password">')}
        ${row(t('bk_pass2'), '', '<input type="password" id="bkPass2" autocomplete="new-password">')}
        <p id="bkMsg" class="note warn" hidden></p>
        <div class="toolbar-row" style="margin-top:16px"><button class="btn primary" data-act="bkCreate">${icon('download')}${esc(t('bk_create'))}</button>
          <button class="btn" data-act="bkRestore">${esc(t('bk_restore'))}</button></div>`;
    },

    bookmarks: async () => {
      cache.bm = bookmarks;
      if (bmSel !== 'bar' && bmSel !== 'other' && !folderById(bmSel)) bmSel = 'bar';
      const q = bmQ.trim().toLowerCase();
      const subF = (pid) => kidsOf(pid).filter((f) => f.type === 'folder');
      const node = (id, d, name) => {
        const subs = subF(id); const open = bmTreeClosed.has(id) ? false : true;
        return `<div class="bmt ${bmSel === id && !q ? 'on' : ''}" data-act="bmSel" data-id="${esc(id)}" style="padding-inline-start:${6 + d * 16}px">
          <span class="tw ${subs.length ? '' : 'none'}" data-act="bmTree" data-id="${esc(id)}"><i class="chv ${open ? 'on' : ''}">${icon('chevdown')}</i></span>${icon('folder')}<span class="nm">${esc(name)}</span></div>`
          + (open ? subs.map((f) => node(f.id, d + 1, f.title)).join('') : '');
      };
      const rowsOf = q ? bmUrls().filter((b) => (b.title + ' ' + b.url).toLowerCase().includes(q)) : kidsOf(bmSel);
      const rows = rowsOf.map((b) => {
        const more = `<button class="ibtn sm more" data-act="bmRowMenu" data-id="${esc(b.id)}" data-url="${esc(b.url || '')}" title="${esc(t('more'))}">${icon('dots')}</button>`;
        return b.type === 'folder'
          ? `<div class="bmrow" draggable="true" data-bmdrag="1" data-folder="1" data-id="${esc(b.id)}" data-act="bmSel"><i class="fol">${icon('folder')}</i><span class="t">${esc(b.title)}</span>${more}</div>`
          : `<div class="bmrow" draggable="true" data-bmdrag="1" data-id="${esc(b.id)}" data-url="${esc(b.url)}" data-act="openUrl" title="${esc(b.url)}">${favI(b.url, b.title, 'mini')}<span class="t">${esc(b.title || hostname(b.url))}</span>${q ? `<span class="u">${esc(folderName(parOf(b)))}</span>` : ''}${more}</div>`;
      }).join('');
      return `<div class="bmtop"><h3>${esc(t('s_bookmarks'))}</h3>
        <div class="bmsearch"><span>${icon('search')}</span><input type="text" id="bmSearch" value="${esc(bmQ)}" placeholder="${esc(t('bm_search'))}" autocomplete="off"></div>
        <button class="ibtn" data-act="bmOrganize" title="${esc(t('bm_organize'))}">${icon('dots')}</button></div>
        <div class="bmgr"><nav class="bmtree">${node('bar', 0, folderName('bar'))}${node('other', 0, folderName('other'))}</nav>
          <div class="bmlist"><div class="bmhead">${esc(q ? t('bm_results') : folderName(bmSel))}</div>${rows ? `<div class="bmrows" id="bmRows">${rows}</div>` : `<p class="note">${esc(q ? t('bm_nores') : t('bm_empty'))}</p>`}</div></div>`;
    },

    history: async () => {
      histCache = await api.getHistory();
      return `<h3>${esc(t('s_history'))}</h3>${S.saveHistory ? '' : `<p class="note warn">${esc(t('h_off'))}</p>`}
        <div class="toolbar-row"><input type="text" id="histSearch" placeholder="${esc(t('h_search'))}" autocomplete="off">
          <button class="btn danger" data-act="histClear">${icon('trash')}${esc(t('h_clear'))}</button></div>
        <div id="histList"></div>`;
    },

    about: async () => {
      const v = await api.version();
      const sc = [['sc_newtab', 'Ctrl+T'], ['sc_close', 'Ctrl+W'], ['sc_reopen', 'Ctrl+Shift+T'], ['sc_addr', 'Ctrl+L'], ['sc_reload', 'Ctrl+R / F5'],
        ['sc_star', 'Ctrl+D'], ['sc_find', 'Ctrl+F'], ['sc_bar', 'Ctrl+Shift+B'], ['sc_priv', 'Ctrl+Shift+N'],
        ['sc_nav', 'Alt+← / Alt+→'], ['sc_zoom', 'Ctrl + / Ctrl -'], ['sc_clear', 'Ctrl+Shift+Del'], ['m_tm', 'Shift+Esc'], ['sc_pip', 'Alt+P'], ['m_shot', 'Ctrl+Shift+S']];
      return `<h3>${esc(t('app'))}</h3><p>${esc(t('about_p1'))}</p><p>${esc(t('about_p2'))}</p>
        <p class="note">${esc(t('version'))}: ${esc(v)}</p>
        <h4>${esc(t('upd_title'))}</h4>
        ${row(t('upd_auto'), t('upd_auto_d'), sw('autoUpdate'))}
        ${row(t('upd_check'), '', `<span id="updAct">${updButton()}</span>`)}
        <p class="note" id="updStatus">${esc(updText(upd))}</p>
        <h4>${esc(t('shortcuts'))}</h4><div class="kbd">${sc.map(([k, c]) => `<span>${esc(t(k))}</span><span>${esc(c)}</span>`).join('')}</div>`;
    }
  };

  function renderHistList() {
    const q = ($('#histSearch') ? $('#histSearch').value : '').trim().toLowerCase();
    const loc = S.language === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
    const list = histCache.filter((h) => !q || (h.title + ' ' + h.url).toLowerCase().includes(q)).slice(0, 300);
    const box = $('#histList');
    if (!box) return;
    box.innerHTML = list.length ? `<div class="list">${list.map((h) => `<div class="item link"><i>${esc(letter(h.title || hostname(h.url)))}</i>
      <div class="it" data-act="openUrl" data-url="${esc(h.url)}"><b>${esc(h.title || hostname(h.url))}</b>
      <small>${esc(new Date(h.t).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' }))} · ${esc(h.url)}</small></div>
      <div class="acts"><button class="ibtn sm" data-act="histDel" data-id="${esc(h.id)}" title="${esc(t('delete'))}">${icon('trash')}</button></div></div>`).join('')}</div>`
      : `<p class="note">${esc(t('h_empty'))}</p>`;
  }

  async function renderPanel() {
    const sec = panelSection;
    $('#panel').innerHTML = `<nav class="pnav"><h2>${esc(t('settings'))}</h2>${NAV.map(([id, ic]) =>
      `<button class="nav-i ${id === sec ? 'on' : ''}" data-act="panel" data-arg="${id}">${icon(ic)}<span>${esc(t('s_' + id))}</span></button>`).join('')}</nav>
      <section class="pbody"><div class="pwrap" id="pwrap"></div></section>
      <button class="pclose" data-act="closePanel" aria-label="${esc(t('cancel'))}">${icon('x')}</button>`;
    const html = await SECTIONS[sec]();
    if (panelSection !== sec) return;
    $('#pwrap').innerHTML = html;
    if (sec === 'history') renderHistList();
  }

  // الإعدادات تُفتح كتبويب مستقل، فتبقى بقية التبويبات متاحة للتنقل
  function openPanel(sec) {
    closeMenu();
    panelSection = sec;
    const existing = tabs.find((x) => x.internal === 'settings');
    if (existing) { if (existing.id !== activeId) activate(existing.id); else updateToolbar(); }
    else createTab(null, { internal: 'settings' });
    renderPanel();
  }
  function closePanel() {
    const tb = tabs.find((x) => x.internal === 'settings');
    panelSection = null;
    if (!tb) return;
    if (tabs.length === 1) createTab(null);
    closeTab(tb.id);
  }

  /* ───────────── الإعدادات والمظهر واللغة ───────────── */
  /* ───────────── ثيمات الألوان ───────────── */
  const THEMES = [
    { id: 'midnight', mode: 'dark', v: { bg: '#000000', bar: '#0b0b0d', surface: '#151518', sunk: '#060607', text: '#ededf0', muted: '#9a9aa3', line: '#26262c', accent: '#7aa2ff', 'accent-ink': '#071225' } },
    { id: 'ocean', mode: 'dark', v: { bg: '#08141f', bar: '#0e2233', surface: '#14304a', sunk: '#0a1a29', text: '#e3f0fa', muted: '#8fb0c8', line: '#1f4161', accent: '#4cc2ff', 'accent-ink': '#04202e' } },
    { id: 'forest', mode: 'dark', v: { bg: '#0c150f', bar: '#12211a', surface: '#1a3025', sunk: '#0e1a13', text: '#e4f2e8', muted: '#94b5a0', line: '#26442f', accent: '#5fd68a', 'accent-ink': '#052414' } },
    { id: 'sunset', mode: 'dark', v: { bg: '#170d0a', bar: '#231410', surface: '#33201a', sunk: '#1b0f0c', text: '#f7e9e2', muted: '#c0a093', line: '#4a2f26', accent: '#ff8a4c', 'accent-ink': '#2a0f02' } },
    { id: 'rose', mode: 'dark', v: { bg: '#1a0c13', bar: '#27131d', surface: '#381c2a', sunk: '#1f0e17', text: '#fbe6ee', muted: '#c79bb0', line: '#52283c', accent: '#ff6fa5', 'accent-ink': '#2e0716' } },
    { id: 'violet', mode: 'dark', v: { bg: '#130d22', bar: '#1c1433', surface: '#2a1f4d', sunk: '#170f29', text: '#efe6fb', muted: '#ab9dcf', line: '#3f2f6a', accent: '#c084fc', 'accent-ink': '#240a40' } },
    { id: 'sky', mode: 'light', v: { bg: '#dbe9f7', bar: '#f2f7fd', surface: '#ffffff', sunk: '#e6eff9', text: '#11263d', muted: '#566f88', line: '#c6d7ea', accent: '#2b7de9', 'accent-ink': '#ffffff' } },
    { id: 'mint', mode: 'light', v: { bg: '#dcefe6', bar: '#f1faf5', surface: '#ffffff', sunk: '#e6f4ec', text: '#12301f', muted: '#55705f', line: '#c5ddd0', accent: '#1b9a68', 'accent-ink': '#ffffff' } },
    { id: 'sand', mode: 'light', v: { bg: '#efe6d6', bar: '#f8f3e8', surface: '#fffdf8', sunk: '#f1e9da', text: '#3a2e1f', muted: '#7a6a55', line: '#dccfb8', accent: '#b8681a', 'accent-ink': '#ffffff' } },
    { id: 'blush', mode: 'light', v: { bg: '#f6e1e8', bar: '#fdf3f6', surface: '#ffffff', sunk: '#f8e9ee', text: '#3a1626', muted: '#86596c', line: '#e8ccd7', accent: '#d6336c', 'accent-ink': '#ffffff' } },
    { id: 'lavender', mode: 'light', v: { bg: '#e6e1f6', bar: '#f6f4fd', surface: '#ffffff', sunk: '#eeebf9', text: '#221a40', muted: '#6a6290', line: '#d4cdee', accent: '#6d4fd8', 'accent-ink': '#ffffff' } }
  ];
  const THEME_KEYS = ['bg', 'bar', 'surface', 'sunk', 'text', 'muted', 'line', 'accent', 'accent-ink', 'hover'];
  const inkFor = (hex) => { const n = parseInt(hex.slice(1), 16); const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return l > 0.6 ? '#10202b' : '#ffffff'; };
  function applyTheme() {
    const pre = PRIVATE ? null : THEMES.find((x) => x.id === S.colorTheme);
    const dark = PRIVATE || (pre ? pre.mode === 'dark' : (S.theme === 'dark' || (S.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)));
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    if (PRIVATE) root.dataset.private = 'true';
    THEME_KEYS.forEach((k) => root.style.removeProperty('--' + k));
    if (pre) {
      for (const [k, v] of Object.entries(pre.v)) root.style.setProperty('--' + k, v);
      root.style.setProperty('--hover', dark ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.07)');
    }
    if (!PRIVATE && /^#[0-9a-f]{6}$/i.test(S.accentColor || '')) {
      root.style.setProperty('--accent', S.accentColor);
      root.style.setProperty('--accent-ink', inkFor(S.accentColor));
    }
    const c = getComputedStyle(root);
    api.setOverlay({ color: c.getPropertyValue('--bg').trim() || '#e4eaf0', symbol: c.getPropertyValue('--text').trim() || '#13202d' });
  }

  function applyLang() {
    const root = document.documentElement;
    root.lang = S.language;
    root.dir = S.language === 'ar' ? 'rtl' : 'ltr';
    const L = { btnBack: 'back', btnForward: 'forward', btnReload: 'reload', btnHome: 'home', btnMenu: 'menu', btnExt: 'ext_menu_title', btnNewTab: 'newtab' };
    for (const [id, k] of Object.entries(L)) { const el = $('#' + id); el.title = t(k); el.setAttribute('aria-label', t(k)); }
    $('#omni').placeholder = t('omni_ph');
    $('#findInput').placeholder = t('find_ph');
    const b = $('#privBadge');
    b.hidden = !PRIVATE; b.textContent = t('private_badge');
    if (PRIVATE) $('#omni').placeholder = t('omni_ph');
  }

  function afterSettings(prevLang) {
    applyTheme();
    if (prevLang && prevLang !== S.language) applyLang();
    renderTabs(); updateToolbar(); renderBmbar(); renderNtp();
    if (!$('#menu').hidden) openMenu();
  }

  async function setSetting(patch) {
    const prev = S.language;
    S = await api.setSettings(patch);
    afterSettings(prev);
    if (panelSection) renderPanel();
  }

  /* ───────────── تثبيت الإضافات مباشرة من متجر Chrome ───────────── */
  let storeInstalled = new Set();
  let extList = [];
  function applyExtList(list) {
    extList = list || [];
    storeInstalled = new Set(extList.map((x) => x.storeId).filter(Boolean));
    renderExtButtons();
    if (!$('#pop').hidden && $('#pop').dataset.kind === 'ext') $('#pop').innerHTML = extMenuHtml();
  }

  // أزرار الإضافات المثبّتة في شريط الأدوات (بين العنوان وزر القائمة) + قائمة الأحجية
  function renderExtButtons() {
    const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
    $('#extbtns').innerHTML = extList.filter((x) => x.enabled && x.pinned && x.hasAction).map((x) =>
      `<button class="ibtn ext ${x.actionEnabled === false ? 'dim' : ''}" data-act="extPopup" data-key="${esc(x.key)}" data-extdrag="${esc(x.key)}" draggable="true" title="${esc(x.title || x.name)}">${(x.iconOverride || x.icon) ? `<img src="${esc(x.iconOverride || x.icon)}" alt="">` : `<i>${esc(letter(x.name))}</i>`}${x.badge && x.badge.text ? `<span class="ebadge" style="background:${rgb(x.badge.bg)};color:${rgb(x.badge.fg)}">${esc(x.badge.text)}</span>` : ''}</button>`).join('');
  }
  function extMenuHtml() {
    const rows = extList.map((x) => `<div class="erow ${x.enabled ? '' : 'off'}" data-extdrag="${esc(x.key)}" draggable="true">
      <button class="mi" data-act="extPopup" data-key="${esc(x.key)}" data-anchor="puzzle">${(x.iconOverride || x.icon) ? `<img class="eico" src="${esc(x.iconOverride || x.icon)}" alt="">` : `<i class="mini">${esc(letter(x.name))}</i>`}<span>${esc(x.name)}</span></button>
      ${x.hasOptions && x.enabled ? `<button class="ibtn sm" data-act="extOptions" data-key="${esc(x.key)}" title="${esc(t('ext_options'))}">${icon('settings')}</button>` : ''}
      ${x.popup ? `<button class="ibtn sm pinb ${x.pinned ? 'on' : ''}" data-act="extPin" data-key="${esc(x.key)}" title="${esc(t(x.pinned ? 'ext_unpin' : 'ext_pin'))}">${icon('pin')}</button>` : ''}</div>`).join('');
    return `<div class="pop-title">${esc(t('ext_menu_title'))}</div>
      <div class="pop-scroll">${rows || `<p class="pop-empty">${esc(t('ext_none_menu'))}</p>`}</div><div class="msep"></div>
      <button class="mi" data-act="panel" data-arg="extensions">${icon('settings')}<span>${esc(t('ext_manage'))}</span></button>
      <button class="mi" data-act="extOpenStore">${icon('globe')}<span>${esc(t('ext_open_store'))}</span></button>`;
  }
  function openExtMenu() { openPop($('#btnExt'), extMenuHtml()); $('#pop').dataset.kind = 'ext'; }
  function storeIdOf(url) {
    try {
      const u = new URL(url);
      const ok = (u.hostname === 'chromewebstore.google.com' && u.pathname.startsWith('/detail/')) ||
        (u.hostname === 'chrome.google.com' && u.pathname.startsWith('/webstore/detail/'));
      if (!ok) return '';
      const m = u.pathname.match(/[a-p]{32}/);
      return m ? m[0] : '';
    } catch { return ''; }
  }
  function renderExtBar() {
    const bar = $('#extbar');
    const tb = cur();
    const id = tb && !tb.internal && !tb.isNew ? storeIdOf(tb.url) : '';
    if (!id || tb.extHidden === id) { bar.hidden = true; return; }
    const done = storeInstalled.has(id);
    bar.innerHTML = `<div class="sb-msg">${icon('puzzle')}<span><b>${esc(t(done ? 'ext_bar_installed' : 'ext_bar_text'))}</b></span></div>
      <div class="sb-acts">${done ? '' : `<button class="btn primary sm" data-act="extStoreInstall">${esc(t('ext_bar_install'))}</button>`}
      <button class="btn sm" data-act="extBarHide">${esc(t('ext_bar_hide'))}</button></div>`;
    bar.hidden = false;
  }

  /* ───────────── حفظ كلمات السر والتعبئة التلقائية ───────────── */
  function onCredentials(tab, c) {
    if (PRIVATE || !S.savePasswords || !c || !c.password) return;
    const host = hostname(tab.url);
    if (!host || (S.neverSave || []).includes(host)) return;
    if (c.password.length > 500 || String(c.username || '').length > 300) return;
    api.pwCheck({ site: host, user: c.username || '', password: c.password }).then((r) => {
      if (!r || r.status === 'same' || r.status === 'none') return;
      tab.pendingSave = { host, user: c.username || '', password: c.password, status: r.status, id: r.id };
      setTimeout(() => { if (tab.id === activeId) renderSaveBar(); }, 700);
    });
  }

  function renderSaveBar() {
    const bar = $('#savebar');
    const tb = cur();
    const p = tb && tb.pendingSave;
    if (!p) { bar.hidden = true; return; }
    const upd = p.status === 'update';
    bar.innerHTML = `<div class="sb-msg">${icon('key')}<span><b>${esc(t(upd ? 'sp_update' : 'sp_title', { host: p.host }))}</b>${p.user ? ` <small>${esc(p.user)}</small>` : ''}</span></div>
      <div class="sb-acts"><button class="btn primary sm" data-act="spSave">${esc(t(upd ? 'sp_update_btn' : 'sp_save'))}</button>
      <button class="btn sm" data-act="spLater">${esc(t('sp_later'))}</button>
      <button class="btn sm" data-act="spNever">${esc(t('sp_never'))}</button></div>`;
    bar.hidden = false;
  }

  async function refreshMatches(tab) {
    tab.matches = tab.hasLogin ? await api.pwMatch(hostname(tab.url)) : [];
    if (tab.id === activeId) updateToolbar();
  }

  async function fillWith(tab, m) {
    const pass = await getPass(m.id, 'fill');
    if (pass === null) return;
    if (tab.ready) { tab.wv.send('safar:fill', { username: m.user, password: pass }); toast(t('af_filled')); }
  }

  function onFillClick() {
    const tb = cur();
    if (!tb || !tb.matches.length) return;
    if (tb.matches.length === 1) return fillWith(tb, tb.matches[0]);
    openPop($('#btnFill'), `<div class="pop-title">${esc(t('af_pick'))}</div>` + tb.matches.map((m) =>
      `<button class="mi" data-act="fillPick" data-id="${esc(m.id)}">${icon('key')}<span>${esc(m.user || m.site)}</span></button>`).join(''));
  }

  /* ───────────── التنزيلات: صف مشترك (اللوحة + قائمة شريط الأدوات) ومؤشر شريط الأدوات ───────────── */
  const dlPct = (d) => (d.total > 0 ? Math.min(100, Math.round((d.received / d.total) * 100)) : 0);
  const fmtEta = (sec) => { sec = Math.round(sec); if (!(sec > 0) || sec > 86400 * 2) return ''; const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60; return t('dl_left', { t: h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}` }); };
  // الحالة أجزاء معزولة (bdi) كي لا يختلط ترتيب الأرقام والكلمات في الواجهة العربية
  function dlStatusSegs(d) {
    if (d.state === 'progress') {
      if (d.phase === 'process') return [t('dl_processing')];
      const segs = d.paused ? [t('dl_paused')] : [];
      if (d.total > 0) segs.push(dlPct(d) + '%', `${fmtSize(d.received)} / ${fmtSize(d.total)}`); else segs.push(fmtSize(d.received));
      if (!d.paused && d.speed > 0) { segs.push(fmtSize(d.speed) + '/s'); if (d.total > d.received) { const e = fmtEta((d.total - d.received) / d.speed); if (e) segs.push(e); } }
      return segs;
    }
    if (d.state === 'completed') return [d.exists ? fmtSize(d.received) : t('dl_missing')];
    return [t(d.state === 'cancelled' ? 'dl_state_cancel' : 'dl_state_failed') + (d.error && d.state === 'failed' ? ' — ' + d.error : '')];
  }
  const dlStatus = (d) => dlStatusSegs(d).map((x) => `<bdi>${esc(x)}</bdi>`).join(' · ');
  const dlSig = (d) => [d.state, d.paused ? 1 : 0, d.phase || '', d.exists ? 1 : 0].join('|');
  function dlRow(d, compact) {
    const loc = S.language === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
    const when = compact ? '' : ' · ' + new Date(d.t).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' }) + (d.url ? ' · ' + d.url : '');
    const prog = d.state === 'progress'; const proc = prog && d.phase === 'process';
    const can = d.state === 'completed' && d.exists; const id = esc(d.id);
    return `<div class="item dlrow${compact ? ' cmp' : ''}" data-id="${id}" data-sig="${esc(dlSig(d))}"><i>${icon('download')}</i>
      <div class="it"><b title="${esc(d.name)}">${esc(d.name)}</b><small><span class="st">${dlStatus(d)}</span>${esc(when)}</small>
      ${prog ? `<div class="dl-bar${proc ? ' ind' : ''}${d.paused ? ' pz' : ''}"><i style="width:${proc ? 100 : dlPct(d)}%"></i></div>` : ''}</div>
      <div class="acts">
        ${prog && !proc ? (d.paused ? `<button class="ibtn sm" data-act="dlResume" data-id="${id}" title="${esc(t('dl_resume'))}">${icon('play')}</button>` : `<button class="ibtn sm" data-act="dlPause" data-id="${id}" title="${esc(t('dl_pause'))}">${icon('pause')}</button>`) : ''}
        ${prog ? `<button class="ibtn sm" data-act="dlCancel" data-id="${id}" title="${esc(t('dl_cancel'))}">${icon('x')}</button>` : ''}
        ${can ? `<button class="${compact ? 'ibtn sm' : 'btn sm'}" data-act="dlOpen" data-id="${id}" title="${esc(t('dl_open'))}">${compact ? icon('openf') : esc(t('dl_open'))}</button>
        <button class="ibtn sm" data-act="dlShow" data-id="${id}" title="${esc(t('dl_show'))}">${icon('folder')}</button>` : ''}
        ${compact ? '' : `<button class="ibtn sm" data-act="dlRemove" data-id="${id}" title="${esc(t('dl_remove'))}">${icon('trash')}</button>`}</div></div>`;
  }
  // تحديث في المكان: النِّسب والسرعة فقط إن لم تتغير بنية الصفوف (فلا تضيع النقرات أثناء التنزيل)
  function dlPatch(root, list) {
    const rows = [...root.querySelectorAll('.dlrow')];
    const byId = new Map(list.map((d) => [String(d.id), d]));
    if (!rows.length || rows.some((r) => { const d = byId.get(r.dataset.id); return !d || dlSig(d) !== r.dataset.sig; })) return false;
    for (const r of rows) {
      const d = byId.get(r.dataset.id);
      const st = r.querySelector('.st'); const html = dlStatus(d); if (st._h !== html) { st._h = html; st.innerHTML = html; }
      const bar = r.querySelector('.dl-bar i'); if (bar && d.phase !== 'process') bar.style.width = dlPct(d) + '%';
    }
    return true;
  }
  let dlSeen = false; let dlActive = 0;
  async function dlRefreshAll() {
    const list = await api.dlList();
    updDlInd(list);
    const pop = $('#pop');
    if (!pop.hidden && pop.dataset.kind === 'dls') { const box = pop.querySelector('.dlpop'); if (!box || !dlPatch(box, list.slice(0, 6))) renderDlPop(list); }
    if (panelSection === 'downloads') { const body = $('#panel .pbody') || document; if (!dlPatch(body, list)) refreshPanelBody(); }
  }
  function updDlInd(list) {
    const btn = $('#btnDls');
    const act = list.filter((d) => d.state === 'progress');
    if (act.length > dlActive) { dlSeen = true; btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse'); }
    dlActive = act.length;
    if (!list.length) dlSeen = false;
    btn.hidden = !(act.length || dlSeen);
    if (btn.hidden) return;
    const withTot = act.filter((d) => d.total > 0);
    const pct = withTot.length ? Math.min(100, Math.round((withTot.reduce((a, d) => a + d.received, 0) / withTot.reduce((a, d) => a + d.total, 0)) * 100)) : 0;
    if (!btn.firstChild) btn.innerHTML = icon('download') + '<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle class="rb" cx="18" cy="18" r="15.5"/><circle class="rf" cx="18" cy="18" r="15.5" pathLength="100"/></svg>';
    btn.classList.toggle('active', act.length > 0);
    btn.classList.toggle('indet', act.length > 0 && !withTot.length);
    btn.classList.toggle('allpaused', act.length > 0 && act.every((d) => d.paused));
    btn.querySelector('.rf').style.strokeDasharray = `${act.length ? Math.max(2, pct) : 0} 100`;
    btn.title = act.length ? t('dl_ind_active', { n: act.length, p: withTot.length ? pct + '%' : '' }).trim() : t('s_downloads');
  }
  function dlFlash(state) {
    if (state !== 'completed') return;
    const btn = $('#btnDls'); dlSeen = true; btn.classList.remove('done'); void btn.offsetWidth; btn.classList.add('done');
  }
  function renderDlPop(list) {
    const rows = list.slice(0, 6).map((d) => dlRow(d, true)).join('');
    openPop($('#btnDls'), `<div class="pop-title">${esc(t('s_downloads'))}</div><div class="dlpop">${rows || `<p class="note" style="padding:8px 14px">${esc(t('dl_empty'))}</p>`}</div>
      <div class="msep"></div><button class="mi" data-act="panel" data-arg="downloads">${icon('download')}<span>${esc(t('dl_all'))}</span></button>`);
    $('#pop').dataset.kind = 'dls';
  }
  async function openDlPop() { renderDlPop(await api.dlList()); }

  /* ───────────── تنزيل الفيديو والصوت ───────────── */
  let mediaCtx = null;
  const fmtDur = (s) => { s = Math.round(s || 0); if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const mediaAnchor = () => ($('#btnMedia').hidden ? $('#omnibox') : $('#btnMedia'));
  function mediaPop(html) { const a = mediaAnchor(); openPop(a, `<div class="mpop">${html}</div>`); $('#pop').dataset.kind = 'media'; }
  const mediaMsg = (txt, sub) => mediaPop(`<div class="mmsg">${esc(txt)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`);
  const mkey = (u) => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return String(u || ''); } };
  async function openMedia(tb) {
    tb = tb || cur();
    if (!tb || !tb.wcId || tb.internal || tb.isNew) return;
    const st = await api.mediaStatus();
    if (!st || !st.ytdlp) return mediaMsg(t('media_nobin'));
    mediaCtx = null; mediaMsg(t('media_scanning'));
    const [L, S] = await Promise.all([api.mediaList(tb.wcId, tb.url), api.mediaScan(tb.wcId).catch(() => null)]);
    const vids = (S && S.videos) || [];
    const bySrc = new Map(vids.filter((v) => v.src).map((v) => [mkey(v.src), v]));
    // الفيديو المعروض: الظاهر على الشاشة أولًا (المواقع تشغّل الفيديو التالي مسبقًا خارج الشاشة)، ثم الذي يعمل، ثم الأكبر ظهورًا
    const top = [...vids].sort((x, y) => ((y.vis > 0) - (x.vis > 0)) || (y.playing - x.playing) || (y.vis - x.vis))[0];
    const now = top && (top.playing || top.vis > 0) ? top : null;
    // صفحات الفيديو الواحد (يوتيوب، إنستجرام، تيك توك…): رابط الصفحة هو الفيديو المعروض نفسه، فهو أدق من أي رابط داخل الصفحة
    if (now && L.page && /(^|\.)(youtube\.com|youtu\.be|instagram\.com|tiktok\.com|facebook\.com|vimeo\.com|dailymotion\.com)$/.test(hostname(L.page))) now.link = '';
    const cands = []; const seen = new Set();
    const add = (c) => { const k = (c.kind === 'page' ? 'page' : 'media') + '|' + mkey(c.url); if (seen.has(k)) return; seen.add(k); cands.push(c); };
    if (now) {
      if (now.link) { const it = now.src ? L.items.find((i) => mkey(i.url) === mkey(now.src)) : null; add({ kind: 'page', url: now.link, title: now.title, now: true, src: now.src, size: it ? it.size : 0 }); }
      else if (L.page) add({ kind: 'page', url: L.page, title: now.title || (S && S.title) || '', now: true });
      else if (now.src) { const it = L.items.find((i) => mkey(i.url) === mkey(now.src)); add({ kind: 'file', url: now.src, size: it ? it.size : 0, audio: false, title: now.title || (S && S.title) || '', now: true }); }
    }
    if (L.page) add({ kind: 'page', url: L.page, title: '' });
    // فيديوهات أخرى في الصفحة لها رابط صفحة (منشورات الموجز): بأسمائها
    for (const v of vids) if (v !== now && v.link && cands.length < 10) add({ kind: 'page', url: v.link, title: v.title || '', src: v.src });
    for (const it of L.items) { const v = bySrc.get(mkey(it.url)); add({ ...it, title: v ? v.title : '' }); }
    const real = cands.length;
    if (!L.page) cands.push({ kind: 'page', url: tb.url, generic: true });
    mediaCtx = { tb, wcId: tb.wcId, pageUrl: tb.url, cands, title: tb.title || '' };
    if (real === 0 || (real === 1 && cands[0].now)) return mediaProbe(0);
    const typeLabel = (c) => c.kind === 'hls' ? t('media_hls') : c.kind === 'dash' ? t('media_dash') : t(c.audio ? 'media_audio_file' : 'media_file');
    const main = (c) => c.generic ? t('media_scan_page') : c.now ? (c.title || t('media_now')) : c.kind === 'page' ? (c.title || t('media_page')) : (c.title || typeLabel(c));
    const sub = (c) => [c.now ? '▶ ' + t('media_playing') : '', c.title && c.kind !== 'page' && !c.generic ? typeLabel(c) : '', hostname(c.url), c.kind === 'file' && c.size ? fmtSize(c.size) : '']
      .filter(Boolean).map((x) => `<bdi>${esc(x)}</bdi>`).join(' · ');
    mediaPop(`<div class="pop-title">${esc(t('media_pick'))}</div>` + cands.map((c, i) =>
      `<button class="mi${c.now ? ' now' : ''}" data-act="mediaPick" data-i="${i}">${icon(c.generic ? 'search' : 'download')}<span><b class="mt" dir="auto">${esc(main(c))}</b><small>${sub(c)}</small></span></button>`).join(''));
  }
  async function mediaProbe(i) {
    const c = mediaCtx && mediaCtx.cands[i]; if (!c) return;
    mediaCtx.cur = c;
    if (c.kind === 'file') {      // ملف مباشر: لا حاجة للفحص
      mediaCtx.info = { ok: true, title: c.title || mediaCtx.title, heights: [], audioBytes: 0, direct: true, size: c.size, audio: !!c.audio };
      return mediaOptions();
    }
    mediaMsg(t('media_scan'));
    const info = await api.mediaProbe({ wcId: mediaCtx.wcId, url: c.url, pageUrl: mediaCtx.pageUrl });
    if (!mediaCtx || mediaCtx.cur !== c) return;
    mediaCtx.info = info;
    if (!info.ok && c.src && info.error !== 'nobin') {      // تعذّر فحص صفحة الفيديو: ننزّل ملفه المعروض مباشرة
      const f = { kind: 'file', url: c.src, size: c.size || 0, audio: false, title: c.title, now: true };
      mediaCtx.cur = f; mediaCtx.info = { ok: true, title: c.title || mediaCtx.title, heights: [], audioBytes: 0, direct: true, size: f.size, audio: false };
      return mediaOptions();
    }
    if (!info.ok) {
      const d = String(info.detail || '');
      const msg = info.error === 'nobin' ? t('media_nobin') : /DRM/i.test(d) ? t('media_err_drm') : (c.generic ? t('media_none') : t('media_err'));
      return mediaMsg(msg, info.error === 'extract' && !/DRM/i.test(d) ? d : '');
    }
    mediaOptions();
  }
  function mediaOptions() {
    const { info, cur: c } = mediaCtx; const title = (c.kind === 'page' ? info.title || c.title || mediaCtx.title : c.title || mediaCtx.title || info.title) || hostname(c.url);
    const head = `<div class="mhead">${info.thumb ? `<img src="${esc(info.thumb)}" alt="" referrerpolicy="no-referrer">` : `<i>${icon('download')}</i>`}<div><b>${esc(title.slice(0, 90))}</b><small>${esc([fmtDur(info.duration), hostname(c.url)].filter(Boolean).join(' · '))}</small></div></div>`;
    let rows = '';
    if (info.direct) {
      if (!info.audio) rows += `<button class="mi" data-act="mediaGo" data-mode="video" data-h="0" data-b="${info.size || 0}">${icon('download')}<span>${esc(t('media_best'))}${info.size ? `<small>${esc(fmtSize(info.size))}</small>` : ''}</span></button>`;
    } else if (info.heights.length) {
      rows += info.heights.map((x) => `<button class="mi" data-act="mediaGo" data-mode="video" data-h="${x.h}" data-b="${x.bytes}">${icon('download')}<span>${x.h}p${x.bytes ? `<small>${esc(fmtSize(x.bytes))}</small>` : ''}</span></button>`).join('');
    } else if (info.hasVideo !== false) rows += `<button class="mi" data-act="mediaGo" data-mode="video" data-h="0" data-b="0">${icon('download')}<span>${esc(t('media_best'))}</span></button>`;
    if (info.direct ? true : info.hasAudio !== false) rows += `<button class="mi" data-act="mediaGo" data-mode="audio" data-h="0" data-b="${info.audioBytes || 0}">${icon('music')}<span>${esc(t('media_audio'))}${info.audioBytes ? `<small>${esc(fmtSize(info.audioBytes))}</small>` : ''}</span></button>`;
    mediaPop(head + (info.live ? `<div class="mnote">${esc(t('media_live'))}</div>` : '') + `<div class="pop-title">${esc(t('media_quality'))}</div>` + rows);
  }
  async function mediaGo(el) {
    const x = mediaCtx; if (!x || !x.cur) return;
    const r = await api.mediaStart({ wcId: x.wcId, url: x.cur.url, pageUrl: x.pageUrl, title: x.cur.kind === 'page' ? ((x.info && x.info.title) || x.cur.title || x.title) : (x.cur.title || x.title || (x.info && x.info.title)), mode: el.dataset.mode, height: Number(el.dataset.h) || 0, expected: Number(el.dataset.b) || 0 });
    closeMenu();
    toast(r && r.ok ? t('media_started') : t('media_err'));
  }

  /* ───────────── شريط طلب الإذن «سماح / حظر» ───────────── */
  const PERM_ICON = { geolocation: 'globe', camera: 'camera', microphone: 'mic', notifications: 'bell' };
  const permWhat = (kinds) => (kinds.includes('camera') && kinds.includes('microphone') ? t('pa_cammic') : kinds.map((k) => t('pa_' + k)).join(t('pa_and')));
  function renderPermBar() {
    const old = $('#permbar');
    const tb = cur(); const q = tb && tb.permQ && tb.permQ[0];
    if (!q) { if (old) { old.remove(); if (!$('#defbar')) $('#content').classList.remove('has-infobar'); } return; }
    if (old && Number(old.dataset.id) === q.id) return;
    if (old) old.remove();
    const d = $('#defbar'); if (d) hideDefBar();   // طلب الموقع أهم من سؤال المتصفح الافتراضي
    const bar = document.createElement('div'); bar.id = 'permbar'; bar.className = 'infobar permbar'; bar.dataset.id = q.id;
    const who = q.embedded ? t('pa_embedded', { host: q.host, top: q.embedded }) : q.host;
    bar.innerHTML = `${icon(PERM_ICON[q.kinds.includes('camera') ? 'camera' : q.kinds[0]] || 'shield')}<span><b><bdi>${esc(who)}</bdi></b> ${esc(t('pa_wants', { what: permWhat(q.kinds) }))}</span>
      <button class="btn sm" data-act="permAns" data-ans="block">${esc(t('pa_block'))}</button>
      <button class="btn primary sm" data-act="permAns" data-ans="allow">${esc(t('pa_allow'))}</button>
      <button class="ibtn sm" data-act="permAns" data-ans="dismiss" title="${esc(t('close'))}">${icon('x')}</button>`;
    $('#content').prepend(bar); $('#content').classList.add('has-infobar');
  }
  function permDrop(id) {
    for (const tb of tabs) if (tb.permQ && tb.permQ.length) tb.permQ = tb.permQ.filter((x) => x.id !== id);
    renderPermBar();
  }

  /* ───────────── قائمة القفل: معلومات الموقع والأذونات ───────────── */
  const SITE_KINDS = ['geolocation', 'camera', 'microphone', 'notifications'];
  let siteDirty = false;
  async function siteHtml() {
    const tb = cur();
    const info = tb && tb.wcId && !tb.isNew && !tb.internal ? await api.siteInfo(tb.wcId).catch(() => null) : null;
    if (!info) return `<div class="sitepop"><p class="note">${esc(t('si_none'))}</p></div>`;
    if (info.scheme === 'file') return `<div class="sitepop"><div class="si-conn">${icon('folder')}<div><b>${esc(t('si_file'))}</b><small>${esc(t('si_file_d'))}</small></div></div></div>`;
    let byp = false; try { byp = certBypass.has(new URL(tb.url).host); } catch { /* تجاهل */ }
    const secure = info.scheme === 'https' && !byp;
    const opt = (k, vals) => `<select data-sperm="${k}">${vals.map((v) => `<option value="${v}" ${info.perms[k] === v ? 'selected' : ''}>${esc(t('xsp_' + v))}</option>`).join('')}</select>`;
    const rows = SITE_KINDS.map((k) => `<div class="si-row">${icon(PERM_ICON[k])}<span>${esc(t('pk_' + k))}</span>${opt(k, ['ask', 'allow', 'block'])}</div>`).join('')
      + `<div class="si-row">${icon('vol')}<span>${esc(t('pk_sound'))}</span>${opt('sound', ['allow', 'mute'])}</div>`;
    return `<div class="sitepop">
      <div class="si-host"><bdi>${esc(info.host)}</bdi></div>
      <div class="si-conn ${secure ? 'ok' : 'bad'}">${icon(secure ? 'lock' : 'alert')}<div><b>${esc(t(secure ? 'si_secure' : 'si_insecure'))}</b><small>${esc(t(secure ? 'si_secure_d' : byp ? 'si_cert_bad' : 'si_insecure_d'))}</small></div></div>
      <div class="si-sec">${esc(t('si_perms'))}${info.priv ? ` <small>· ${esc(t('si_priv'))}</small>` : ''}</div>
      ${rows}
      <div class="si-acts">${siteDirty ? `<button class="btn primary sm" data-act="siteReload">${esc(t('si_reload'))}</button>` : ''}${info.custom ? `<button class="linkbtn" data-act="siteReset">${esc(t('si_reset'))}</button>` : ''}</div>
      <div class="si-sep"></div>
      <div class="si-cookie">🍪 ${esc(t('si_cookies', { n: info.cookies }))}</div>
      <div id="siClear"><button class="btn sm" data-act="siteClear">${esc(t('si_clear'))}</button></div>
    </div>`;
  }
  async function openSiteInfo(keepDirty) {
    if (!keepDirty) siteDirty = false;
    const a = $('#lockInd'); if (a.hidden) return;
    openPop(a, await siteHtml());
    const pop = $('#pop'); pop.dataset.kind = 'site';
    const r = a.getBoundingClientRect(); const w = pop.offsetWidth;
    const left = document.documentElement.dir === 'rtl' ? r.right - w : r.left;
    pop.style.right = 'auto'; pop.style.left = Math.round(Math.max(8, Math.min(left, innerWidth - w - 8))) + 'px';
  }
  async function siteRefresh() { if (!$('#pop').hidden && $('#pop').dataset.kind === 'site') { const h = await siteHtml(); if (!$('#pop').hidden && $('#pop').dataset.kind === 'site') $('#pop').innerHTML = h; } }

  /* المواقع التي غيّرت أذوناتها (من إعدادات الخصوصية) */
  async function openSitePerms() {
    const list = await api.siteList().catch(() => []);
    const box = $('#modal'); document.body.classList.add('modal-open');
    const val = (k, v) => `${t('pk_' + k)}: ${t('xsp_' + v)}`;
    box.innerHTML = `<div class="dlg sperms"><div class="tm-head"><h3>${esc(t('xsp_title'))}</h3><button class="ibtn sm" data-x aria-label="${esc(t('close'))}">${icon('x')}</button></div>
      <div class="sp-list">${list.length ? list.map((x) => `<div class="sp-row"><div><b><bdi>${esc(x.host)}</bdi></b><small>${esc(Object.entries(x.perms).map(([k, v]) => val(k, v)).join(' · '))}</small></div>
        <button class="btn sm" data-forget="${esc(x.host)}">${esc(t('xsp_forget'))}</button></div>`).join('') : `<p class="note">${esc(t('xsp_empty'))}</p>`}</div></div>`;
    box.hidden = false;
    const close = () => { box.hidden = true; box.innerHTML = ''; box._esc = null; document.body.classList.remove('modal-open'); };
    $('[data-x]', box).onclick = close; box._esc = close; box.onmousedown = (e) => { if (e.target === box) close(); };
    box.onclick = async (e) => { const b = e.target.closest('[data-forget]'); if (!b) return; await api.siteForget(b.dataset.forget); b.closest('.sp-row').remove(); for (const tb of tabs) siteQuick(tb); };
  }

  /* ───────────── قائمة الدرع: عدد ما حُجب في الصفحة + إيقاف الحماية للموقع ───────────── */
  async function shieldHtml() {
    const tb = cur();
    const info = tb && tb.wcId && !tb.isNew && !tb.internal ? await api.shieldInfo(tb.wcId).catch(() => null) : null;
    if (!info || !info.host) return `<div class="shpop"><p class="note">${esc(t('sh_nosite'))}</p></div>`;
    return `<div class="shpop">
      <div class="sh-head">${icon('shield')}<b><bdi>${esc(info.host)}</bdi></b></div>
      <label class="sh-sw"><span>${esc(t(info.allowed ? 'sh_off' : 'sh_on'))}</span><span class="sw"><input type="checkbox" id="shToggle" ${info.allowed ? '' : 'checked'} ${info.on ? '' : 'disabled'}><i></i></span></label>
      ${!info.on ? `<p class="note">${esc(t('sh_global_off'))}</p>` : info.allowed ? `<p class="note">${esc(t('sh_allowed_d'))}</p>`
        : `<div class="sh-count">${esc(t('sh_count', { n: info.total }))}</div>`}
    </div>`;
  }
  async function openShield() {
    const a = $('#shield');
    openPop(a, await shieldHtml());
    const pop = $('#pop'); pop.dataset.kind = 'shield';
    // تحت الدرع مباشرة: يبدأ من حافته باتجاه الكتابة ولا يخرج من النافذة
    const r = a.getBoundingClientRect(); const w = pop.offsetWidth;
    const left = document.documentElement.dir === 'rtl' ? r.right - w : r.left;
    pop.style.right = 'auto'; pop.style.left = Math.round(Math.max(8, Math.min(left, innerWidth - w - 8))) + 'px';
  }
  let shTimer = null;
  function shieldRefresh() {
    clearTimeout(shTimer);
    shTimer = setTimeout(async () => { if ($('#pop').hidden || $('#pop').dataset.kind !== 'shield') return; const h = await shieldHtml(); if (!$('#pop').hidden && $('#pop').dataset.kind === 'shield') $('#pop').innerHTML = h; }, 250);
  }

  /* ───────────── صورة داخل صورة ───────────── */
  const pipMsg = (r) => { if (r === 'none') toast(t('pip_none')); else if (r === 'blocked') toast(t('pip_blocked')); else if (r === 'err') toast(t('pip_err')); };
  async function doPip() {
    const tb = cur(); if (!tb || !tb.ready || tb.isNew || tb.internal) { toast(t('pip_none')); return; }
    pipMsg(await api.pipToggle(tb.wcId).catch(() => 'err'));
  }

  /* ───────────── لقطة شاشة: الجزء الظاهر أو الصفحة كاملة، مع معاينة ونسخ وحفظ ───────────── */
  function openShotChooser() {
    const tb = cur(); if (!tb || !tb.ready || tb.isNew || tb.internal) { toast(t('shot_none')); return; }
    const mi = (act, ic, label) => `<button class="mi" data-act="${act}">${icon(ic)}<span>${esc(label)}</span></button>`;
    openPop($('#btnMenu'), `<div class="pop-title">${esc(t('m_shot'))}</div>` + mi('shotVisible', 'eye', t('shot_visible')) + mi('shotFull', 'expand', t('shot_full')));
    $('#pop').dataset.kind = 'ctx';
  }
  async function takeShot(mode) {
    closeMenu();
    const tb = cur(); if (!tb || !tb.ready) return;
    if (mode === 'full') toast(t('shot_working'));
    const r = await api.shotTake(tb.wcId, mode).catch(() => null);
    if (!r) { toast(t('shot_err')); return; }
    const box = $('#modal'); document.body.classList.add('modal-open');
    const note = r.truncated ? t('shot_trunc') : r.fallback ? t('shot_fallback') : '';
    box.innerHTML = `<div class="dlg shotdlg"><div class="tm-head"><h3>${esc(t('m_shot'))}</h3><button class="ibtn sm" data-x aria-label="${esc(t('close'))}">${icon('x')}</button></div>
      <div class="shot-prev"><img src="${r.preview}" alt=""></div>
      <p class="note"><span class="ltr-num">${r.w} × ${r.h}</span> ${esc(t('shot_px'))}${note ? ' · ' + esc(note) : ''}</p>
      <div class="dlg-actions"><button type="button" class="btn" data-x>${esc(t('close'))}</button>
        <button type="button" class="btn" data-copy>${icon('copy')}${esc(t('shot_copy'))}</button>
        <button type="button" class="btn primary" data-save>${icon('download')}${esc(t('shot_save'))}</button></div></div>`;
    box.hidden = false;
    const close = () => { box.hidden = true; box.innerHTML = ''; box._esc = null; document.body.classList.remove('modal-open'); };
    for (const x of box.querySelectorAll('[data-x]')) x.onclick = close;
    box._esc = close; box.onmousedown = (e) => { if (e.target === box) close(); };
    $('[data-copy]', box).onclick = async () => { toast(t(await api.shotCopy(r.tok) ? 'copied' : 'shot_err')); };
    $('[data-save]', box).onclick = async () => { const s = await api.shotSave(r.tok).catch(() => null); if (s) { toast(t('shot_saved', { n: s.name })); close(); } else toast(t('shot_err')); };
  }

  /* ───────────── مدير المهام ───────────── */
  let tmTimer = null;
  function openTaskManager() {
    const box = $('#modal'); document.body.classList.add('modal-open');
    box.innerHTML = `<div class="dlg tm"><div class="tm-head"><h3>${esc(t('tm_title'))}</h3><button class="ibtn sm" data-x aria-label="${esc(t('close'))}">${icon('x')}</button></div>
      <div class="tm-cols"><span>${esc(t('tm_task'))}</span><span>${esc(t('tm_mem'))}</span><span>${esc(t('tm_cpu'))}</span><span>PID</span><span></span></div>
      <div class="tm-list" id="tmList"></div><p class="note tm-total" id="tmTotal"></p>
      <p class="note">${esc(t('tm_note'))}</p></div>`;
    box.hidden = false;
    const close = () => { clearInterval(tmTimer); tmTimer = null; box.hidden = true; box.innerHTML = ''; box._esc = null; document.body.classList.remove('modal-open'); };
    $('[data-x]', box).onclick = close; box._esc = close; box.onmousedown = (e) => { if (e.target === box) close(); };
    const KIND = { browser: 'tm_browser', gpu: 'tm_gpu', ui: 'tm_ui', ext: 'tm_ext', utility: 'tm_util', other: 'tm_other', tab: 'tm_tab' };
    const draw = async () => {
      const list = await api.tmList().catch(() => null); if (!list || !$('#tmList')) return;
      const disc = tabs.filter((x) => x.discarded);
      const rows = list.map((r) => {
        const label = r.kind === 'tab' || r.kind === 'ext' ? `${t(KIND[r.kind])}: ${r.names.join('، ')}` : r.kind === 'utility' ? `${t('tm_util')}: ${r.names.join('، ')}` : t(KIND[r.kind]);
        return `<div class="tm-row"><span class="tm-n" title="${esc(label)}">${esc(label)}</span><span><bdi>${esc(fmtSize(r.mem))}</bdi></span><span><bdi>${r.cpu.toFixed(1)}%</bdi></span><span>${r.pid}</span>
          <span>${r.killable ? `<button class="btn sm" data-act="tmKill" data-pid="${r.pid}">${esc(t('tm_end'))}</button>` : ''}</span></div>`;
      }).join('') + disc.map((x) => `<div class="tm-row dim"><span class="tm-n">${esc(t('tm_tab'))}: ${esc(tabTitle(x))}</span><span>${esc(t('tm_suspended'))}</span><span></span><span></span><span></span></div>`).join('');
      $('#tmList').innerHTML = rows;
      const tot = list.reduce((a, r) => a + r.mem, 0);
      $('#tmTotal').innerHTML = esc(t('tm_total', { m: '\u0000' })).replace('\u0000', `<bdi dir="ltr">${esc(fmtSize(tot))}</bdi>`) + (disc.length ? ' · ' + esc(t('tm_saved', { n: disc.length })) : '');
    };
    draw(); clearInterval(tmTimer); tmTimer = setInterval(draw, 1500);
  }

  /* ───────────── التحديث التلقائي ───────────── */
  let upd = null;
  const updText = (u) => {
    if (!u) return '';
    if (!u.supported) return t('upd_unsupported');
    const pct = u.size ? Math.min(100, Math.round((u.got / u.size) * 100)) + '%' : '';
    switch (u.state) {
      case 'checking': return t('upd_checking');
      case 'latest': return t('upd_latest');
      case 'downloading': return t('upd_dl', { v: u.version, p: pct });
      case 'available': return t('upd_avail', { v: u.version });
      case 'ready': return t('upd_ready', { v: u.version });
      case 'installing': return t('upd_installing');
      case 'error': return u.error === 'norelease' ? t('upd_err_norelease') : t('upd_err');
      default: return '';
    }
  };
  function setUpd(u) {
    upd = u || null;
    const b = $('#btnUpd');
    const ready = !!(upd && upd.state === 'ready');
    b.hidden = !ready;
    if (ready) { b.innerHTML = `${icon('download')}<span>${esc(t('upd_pill'))}</span>`; b.title = t('upd_ready', { v: upd.version }); }
    if (panelSection === 'about') {
      const st = $('#updStatus'); if (st) st.textContent = updText(upd);
      const act = $('#updAct'); if (act) act.innerHTML = updButton();
    }
  }
  const updButton = () => (upd && upd.state === 'ready' ? `<button class="btn primary sm" data-act="updRestart">${esc(t('upd_restart'))}</button>`
    : `<button class="btn sm" data-act="updCheck" ${!upd || !upd.supported || ['checking', 'downloading', 'installing'].includes(upd.state) ? 'disabled' : ''}>${esc(t('upd_check'))}</button>`);

  /* ───────────── الجلسة ───────────── */
  let sessTimer = null;
  function saveSessionSoon() {
    if (PRIVATE) return;
    clearTimeout(sessTimer);
    sessTimer = setTimeout(saveSessionNow, 700);
  }
  function saveSessionNow() {
    if (PRIVATE) return;
    clearTimeout(sessTimer);
    return api.saveSession(tabs.filter((x) => !x.isNew && x.url && !/^safar-source:/i.test(x.url)).map((x) => (x.pinned ? { url: x.url, pinned: true } : x.url)));
  }

  /* ───────────── الإجراءات ───────────── */
  const copyText = async (txt, secret) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast(secret ? `${t('copied')} · ${t('pw_clip_note')}` : t('copied'));
      if (secret) setTimeout(() => navigator.clipboard.writeText('').catch(() => {}), 30000);
    } catch { /* تجاهل */ }
  };

  const ACTIONS = {
    updCheck: async (el) => { el.disabled = true; setUpd({ ...(upd || {}), state: 'checking' }); setUpd(await api.updateCheck().catch(() => upd)); },
    updRestart: async () => { closeMenu(); await saveSessionNow(); await api.setSettings({ restoreOnce: true }).catch(() => {}); if (!(await api.updateRestart().catch(() => false))) { api.setSettings({ restoreOnce: false }).catch(() => {}); toast(t('upd_err')); } },
    permAns: (el) => {
      const tb = cur(); const q = tb && tb.permQ && tb.permQ[0]; if (!q) return;
      api.permAnswer(q.id, el.dataset.ans).then(() => { if (el.dataset.ans !== 'dismiss') siteQuick(tb); });
      permDrop(q.id);
    },
    siteReload: () => { const tb = cur(); closeMenu(); siteDirty = false; if (tb && tb.ready) tb.wv.reload(); },
    siteReset: async () => { const tb = cur(); if (!tb) return; await api.siteResetPerms(tb.wcId); siteDirty = true; siteQuick(tb); siteRefresh(); },
    siteClear: () => { const c = $('#siClear'); if (c) c.innerHTML = `<div class="si-confirm"><span>${esc(t('si_clear_q', { host: hostname(cur().url) }))}</span><button class="btn danger sm" data-act="siteClearYes">${esc(t('si_clear_yes'))}</button><button class="btn sm" data-act="siteClearNo">${esc(t('cancel'))}</button></div>`; },
    siteClearNo: () => siteRefresh(),
    siteClearYes: async () => { const tb = cur(); if (!tb) return; await api.siteClearData(tb.wcId); closeMenu(); toast(t('si_cleared')); if (tb.ready) tb.wv.reload(); },
    sitePermsList: () => openSitePerms(),
    shotMenu: () => { closeMenu(); openShotChooser(); },
    shotVisible: () => takeShot('visible'),
    shotFull: () => takeShot('full'),
    taskManager: () => { closeMenu(); openTaskManager(); },
    tmKill: async (el) => { el.disabled = true; await api.tmKill(Number(el.dataset.pid)).catch(() => {}); },
    tmDiscard: async (el) => { const n = Number(el.dataset.id); const tb = tabs.find((x) => x.id === n); if (tb) await discardTab(tb); el.disabled = true; },
    tabReload: (el) => { closeMenu(); const tb = tabs.find((x) => x.id === Number(el.dataset.id)); if (tb && tb.ready) tb.wv.reload(); },
    tabDup: (el) => { closeMenu(); const tb = tabs.find((x) => x.id === Number(el.dataset.id)); if (tb && tb.url) createTab(tb.url, { after: tb, pinned: tb.pinned }); },
    tabSplit: (el) => {
      closeMenu();
      const tb = tabs.find((x) => x.id === Number(el.dataset.id)); const p = splitPartner(tb); if (!p) return;
      const a = tb.id === activeId ? tb : p; const b = a === tb ? p : tb;
      split = { a: a.id, b: b.id };
      activate(tb.id);
    },
    tabSplitClose: () => { closeMenu(); closeSplit(); },
    tabNewWin: async (el) => {
      closeMenu();
      const tb = tabs.find((x) => x.id === Number(el.dataset.id)); if (!tb || tabs.length < 2) return;
      if (await api.newWindowWith([tb.url]).catch(() => false)) closeTab(tb.id);
    },
    tabPin: (el) => { closeMenu(); togglePin(Number(el.dataset.id)); },
    tabMute: (el) => { closeMenu(); toggleMute(Number(el.dataset.id)); },
    tabClose: (el) => { closeMenu(); closeTab(Number(el.dataset.id)); },
    tabCloseOthers: (el) => { closeMenu(); const id = Number(el.dataset.id); activate(id); closeTabs(tabs.filter((x) => x.id !== id && !x.pinned).map((x) => x.id)); },
    tabCloseRight: (el) => { closeMenu(); const i = tabs.findIndex((x) => x.id === Number(el.dataset.id)); closeTabs(tabs.slice(i + 1).map((x) => x.id)); },
    reopenTab: () => { closeMenu(); reopenClosed(); },
    newTab: () => { closeMenu(); createTab(null); },
    newPrivate: () => { closeMenu(); api.newPrivateWindow(); },
    panel: (el) => openPanel(el.dataset.arg),
    closePanel,
    toggleBmbar: () => setSetting({ showBookmarksBar: !S.showBookmarksBar }),
    find: () => { closeMenu(); openFind(); },
    print: () => { closeMenu(); const tb = cur(); if (tb && tb.ready) tb.wv.print(); },
    devtools: () => { closeMenu(); const tb = cur(); if (tb && tb.ready) tb.wv.openDevTools(); },
    zoomIn: () => zoomBy(0.1),
    zoomOut: () => zoomBy(-0.1),
    findNext: () => doFind(true),
    findPrev: () => doFind(false),
    findClose: closeFind,
    openUrl: (el) => { createTab(el.dataset.url); },
    safeBack: () => {   // الصفحة الخطرة لم تُفتح أصلًا: نبقى على الصفحة السابقة إن وُجدت
      const tb = cur(); if (!tb) return;
      tb.error = null; $('#errpage').hidden = true;
      let u = ''; try { u = tb.ready ? tb.wv.getURL() : ''; } catch { /* تجاهل */ }
      if (/^(https?|file):/i.test(u)) { tb.url = u; try { tb.title = tb.wv.getTitle() || tb.title; } catch { /* تجاهل */ } renderTabs(); updateToolbar(); }
      else resetToNew(tb);
    },
    certProceed: async () => { const tb = cur(); if (!tb || !tb.error) return; const u = tb.error.url; if (!(await api.certProceed(u))) return; try { certBypass.add(new URL(u).host); } catch { /* تجاهل */ } navigate(tb, u); },
    safeMore: () => { const m = $('#errpage .dz-more'); if (m) m.hidden = !m.hidden; },
    safeProceed: async () => { const tb = cur(); if (!tb || !tb.error) return; const u = tb.error.url; await api.safeProceed(u); navigate(tb, u); },
    safeRefresh: async (el) => { el.disabled = true; el.textContent = t('safe_updating'); await api.safeRefresh().catch(() => {}); refreshPanelBody(); },
    retry: () => { const tb = cur(); if (tb && tb.error) navigate(tb, tb.error.url); },
    httpFallback: async () => {
      const tb = cur();
      if (!tb) return;
      await api.allowHttp(hostname(tb.requested));
      navigate(tb, tb.requested);
    },
    clearData: async () => {
      const r = await modal({
        title: t('cd_title'), ok: t('clear'), danger: true,
        fields: [{ key: 'history', type: 'checkbox', label: t('cd_history'), value: true },
          { key: 'cookies', type: 'checkbox', label: t('cd_cookies'), value: true },
          { key: 'cache', type: 'checkbox', label: t('cd_cache'), value: true }]
      });
      if (!r) return;
      await api.clearData(r);
      if (r.history) histCache = [];
      toast(t('cd_done'));
    },

    pwUnlockHello: async () => {
      const r = await api.pwUnlock({ via: 'hello' });
      if (r.ok) return renderPanel();
      const m = $('#mpMsg'); if (m) { m.textContent = t(r.error === 'Canceled' ? 'pw_hello_cancel' : 'pw_hello_failed'); m.hidden = false; }
    },
    pwUnlockMaster: async () => {
      const r = await api.pwUnlock({ password: $('#mpUnlock').value });
      if (r.ok) return renderPanel();
      const m = $('#mpMsg'); m.textContent = r.error === 'wait' || r.wait ? t('pw_wait', { s: r.wait }) : t('pw_wrong'); m.hidden = false;
    },
    pwSetMaster: async () => {
      const m = $('#mpMsg'); const a = $('#mp1').value; const b = $('#mp2').value;
      const err = a.length < 8 ? t('pw_err_short') : a !== b ? t('pw_err_match') : '';
      if (err) { m.textContent = err; m.hidden = false; return; }
      const r = await api.pwSetMaster({ password: a });
      if (r.ok) renderPanel();
    },
    pwChangeMaster: async () => {
      const st = await api.pwStatus();
      const fields = (st.hasMaster ? [{ key: 'cur', type: 'password', label: t('pw_cur_master') }] : []).concat([
        { key: 'a', type: 'password', label: t('pw_new_master') }, { key: 'b', type: 'password', label: t('pw_master2') }]);
      const r = await modal({ title: t(st.hasMaster ? 'pw_change_master' : 'pw_create_master'), fields });
      if (!r) return;
      if (r.a.length < 8) return toast(t('pw_err_short'));
      if (r.a !== r.b) return toast(t('pw_err_match'));
      const res = await api.pwSetMaster({ password: r.a, current: r.cur });
      toast(res.ok ? t('saved') : t(res.error === 'wait' ? 'pw_wait' : 'pw_wrong', { s: res.wait || 0 }));
      renderPanel();
    },
    pwLockNow: async () => { await api.pwLock(); toast(t('pw_locked_toast')); renderPanel(); },
    pwAdd: async () => {
      const r = await modal({ title: t('pw_add'), fields: [
        { key: 'site', label: t('pw_site') }, { key: 'user', label: t('pw_user') }, { key: 'password', type: 'password', label: t('pw_pass') }] });
      if (r && r.site && r.password) { await api.pwSave(r); toast(t('saved')); renderPanel(); }
    },
    pwEdit: async (el) => {
      const id = el.dataset.id;
      const p = cache.pw.find((x) => x.id === id);
      if (!p) return;
      const pass = await getPass(id);
      if (pass === null) return;
      const r = await modal({ title: t('pw_edit'), fields: [
        { key: 'site', label: t('pw_site'), value: p.site }, { key: 'user', label: t('pw_user'), value: p.user },
        { key: 'password', type: 'password', label: t('pw_pass'), value: pass }] });
      if (r && r.site && r.password) { await api.pwSave({ id, ...r }); toast(t('saved')); renderPanel(); }
    },
    pwDelete: async (el) => {
      const p = cache.pw.find((x) => x.id === el.dataset.id);
      if (!p) return;
      const r = await modal({ title: t('delete'), message: t('confirm_delete', { n: p.site }), ok: t('delete'), danger: true });
      if (r) { await api.pwDelete(p.id); toast(t('deleted')); rp(); }
    },
    pwCopyUser: (el) => { const p = cache.pw.find((x) => x.id === el.dataset.id); if (p) copyText(p.user, false); },
    pwCopyPass: async (el) => { const p = await getPass(el.dataset.id); if (p !== null) copyText(p, true); },
    pwReveal: async (el) => {
      const item = el.closest('.item');
      const code = $('.pwv', item);
      if (!code.hidden) { code.hidden = true; code.textContent = ''; el.innerHTML = icon('eye'); return; }
      const pv = await getPass(el.dataset.id);
      if (pv === null) return;
      code.textContent = pv;
      code.hidden = false; el.innerHTML = icon('eyeoff');
      setTimeout(() => { code.hidden = true; code.textContent = ''; el.innerHTML = icon('eye'); }, 15000);
    },

    openBmTab: (el) => { closeMenu(); createTab(el.dataset.url); },
    openBmSplit: (el) => { closeMenu(); openSplit(el.dataset.url); },
    splitClose: () => closeSplit(),
    spellDict: async () => {
      const draw = (list) => {
        const box = $('#modal'); document.body.classList.add('modal-open');
        box.innerHTML = `<div class="dlg"><h3>${esc(t('spell_dict'))}</h3>${list.length ? `<div class="list" style="max-height:50vh;overflow:auto">${list.map((w) => `<div class="item"><div class="it"><b style="unicode-bidi:plaintext">${esc(w)}</b></div><button class="ibtn sm" data-w="${esc(w)}">${icon('trash')}</button></div>`).join('')}</div>` : `<p>${esc(t('spell_dict_empty'))}</p>`}
          <div class="dlg-actions">${list.length ? `<button type="button" class="btn danger" data-clear style="margin-inline-end:auto">${esc(t('spell_clear'))}</button>` : ''}<button type="button" class="btn primary" data-x>${esc(t('close'))}</button></div></div>`;
        box.hidden = false;
        const close = () => { box.hidden = true; box.innerHTML = ''; box._esc = null; document.body.classList.remove('modal-open'); };
        $('[data-x]', box).onclick = close; box._esc = close; box.onmousedown = (e) => { if (e.target === box) close(); };
        $$('[data-w]', box).forEach((b) => { b.onclick = async () => draw(await api.spellRemove(b.dataset.w)); });
        const c = $('[data-clear]', box); if (c) c.onclick = async () => draw(await api.spellClear());
      };
      draw(await api.spellList());
    },
    setTheme: (el) => setSetting({ colorTheme: el.dataset.id }),
    accReset: () => setSetting({ accentColor: '' }),
    bmTree: (el, e) => { if (e) e.stopPropagation(); const id = el.dataset.id; if (bmTreeClosed.has(id)) bmTreeClosed.delete(id); else bmTreeClosed.add(id); refreshPanelBody(); },
    bmRowMenu: (el, e) => { if (e) e.stopPropagation(); const r = el.getBoundingClientRect(); bmContext(el, { clientX: document.documentElement.dir === 'rtl' ? r.right : r.left, clientY: r.bottom }); },
    bmOrganize: (el) => {
      const mi = (act, ic, label) => `<button class="mi" data-act="${act}">${icon(ic)}<span>${esc(label)}</span></button>`;
      openPop(el, mi('bmAdd', 'plus', t('bm_add')) + mi('bmAddFolder', 'folder', t('bm_add_folder')) + '<div class="msep"></div>' + mi('bmImport', 'download', t('bm_import')) + mi('bmExport', 'download', t('bm_export')));
    },
    bmSel: (el) => { bmSel = el.dataset.id; bmQ = ''; refreshPanelBody(); },
    bmFold: (el) => { const id = el.dataset.id; if (bmOpen.has(id)) bmOpen.delete(id); else bmOpen.add(id); showBmPop(); },
    bmAdd: async () => {
      const r = await modal({ title: t('bm_add'), fields: [{ key: 'title', label: t('bm_title') }, { key: 'url', label: t('bm_url'), value: 'https://' },
        { key: 'folder', label: t('bm_folder'), type: 'select', options: folderOptions(), value: bmSel }] });
      const url = r && resolveInput(r.url);
      if (r && url && /^https?:/i.test(url) && !url.startsWith(ENGINES[S.searchEngine]?.url.split('?')[0] || '\u0000')) {
        const b = { id: uid(), title: r.title || hostname(url), url };
        if (r.folder !== 'bar') b.parent = r.folder;
        bookmarks.push(b);
        await saveBookmarks(); rp();
      }
    },
    bmAddFolder: async () => {
      const r = await modal({ title: t('bm_add_folder'), fields: [{ key: 'title', label: t('bm_name') }, { key: 'folder', label: t('bm_folder'), type: 'select', options: folderOptions(), value: bmSel }] });
      if (r && r.title.trim()) {
        const f = { id: uid(), title: r.title.trim().slice(0, 200), type: 'folder' };
        if (r.folder !== 'bar') f.parent = r.folder;
        bookmarks.push(f); await saveBookmarks(); rp();
      }
    },
    bmEdit: async (el) => {
      const b = bookmarks.find((x) => x.id === el.dataset.id);
      if (!b) return;
      const isF = b.type === 'folder';
      const fields = [{ key: 'title', label: isF ? t('bm_name') : t('bm_title'), value: b.title }];
      if (!isF) fields.push({ key: 'url', label: t('bm_url'), value: b.url });
      fields.push({ key: 'folder', label: t('bm_folder'), type: 'select', options: folderOptions(isF ? descIds(b.id) : null), value: parOf(b) });
      const r = await modal({ title: t(isF ? 'bm_edit_folder' : 'bm_edit'), fields });
      if (!r) return;
      if (!isF && !/^https?:\/\//i.test(r.url)) return;
      b.title = r.title.trim() || (isF ? b.title : hostname(r.url));
      if (!isF) b.url = r.url.trim();
      if (r.folder === 'bar') delete b.parent; else b.parent = r.folder;
      await saveBookmarks(); rp();
    },
    bmDelete: async (el) => {
      const b = bookmarks.find((x) => x.id === el.dataset.id);
      if (!b) return;
      const gone = b.type === 'folder' ? descIds(b.id) : new Set([b.id]);
      const r = await modal({ title: t('delete'), message: gone.size > 1 ? t('bm_confirm_folder', { n: b.title, c: gone.size - 1 }) : t('confirm_delete', { n: b.title }), ok: t('delete'), danger: true });
      if (r) { bookmarks = bookmarks.filter((x) => !gone.has(x.id)); await saveBookmarks(); toast(t('deleted')); renderPanel(); }
    },
    bmExport: () => api.exportBookmarks(),
    impRun: async (el) => {
      const sel = $('#impSel'); if (!sel) return;
      const [browser, profile] = sel.value.split('|');
      const on = (k) => { const c = $(`[data-imp="${k}"]`); return !!(c && c.checked); };
      el.disabled = true; const old = el.textContent; el.textContent = t('imp_working');
      const r = await api.importRun({ browser, profile, bm: on('bm'), hist: on('hist'), pw: on('pw') }).catch(() => ({ error: 'x' }));
      el.disabled = false; el.textContent = old;
      const parts = [];
      if (r.bookmarks) {
        const have = new Set(bmUrls().map((b) => norm(b.url) + '|' + parOf(b))); let n = 0;
        for (const b of r.bookmarks) { if (b.url && have.has(norm(b.url) + '|' + parOf(b))) continue; bookmarks.push(b); if (b.url) n++; }
        await saveBookmarks(); renderBmbar(); renderNtp(); parts.push(t('imp_r_bm', { n }));
      }
      if (r.history != null) parts.push(t('imp_r_hist', { n: r.history }));
      if (r.passwords != null) parts.push(t('imp_r_pw', { n: r.passwords }));
      if (r.pwSkipped) parts.push(t('imp_r_pwskip', { n: r.pwSkipped }));
      if (r.pwLocked) parts.push(t('imp_r_pwlocked'));
      if (r.error) parts.push(t('imp_r_err'));
      const box = $('#impRes'); if (box) { box.hidden = false; box.textContent = parts.join(' · ') || t('imp_r_nothing'); }
    },
    impCsv: async () => {
      const r = await api.pwImportCsv().catch(() => ({ error: 'x' }));
      if (!r) return;
      const box = $('#impRes'); if (!box) return;
      box.hidden = false; box.textContent = r.error ? t(r.error === 'locked' ? 'imp_r_pwlocked' : 'imp_r_err') : t('imp_r_csv', { n: r.passwords, f: r.found });
    },
    bmImport: async () => {
      const list = await api.importBookmarks();
      if (list && list.length) {
        const have = new Set(bmUrls().map((b) => norm(b.url) + '|' + parOf(b)));
        for (const b of list) { if (b.url && have.has(norm(b.url) + '|' + parOf(b))) continue; bookmarks.push(b); }
        await saveBookmarks(); rp();
      }
    },

    openBm: (el, e) => { closeMenu(); if (e && e.ctrlKey) createTab(el.dataset.url); else navigate(cur(), el.dataset.url); },
    fillPick: async (el) => { closeMenu(); const tb = cur(); const m = tb && tb.matches.find((x) => x.id === el.dataset.id); if (m) fillWith(tb, m); },

    spSave: async () => {
      const tb = cur(); const p = tb && tb.pendingSave;
      if (!p) return;
      await api.pwSave({ id: p.id, site: p.host, user: p.user, password: p.password, silent: true });
      tb.pendingSave = null; renderSaveBar(); toast(t('saved'));
      refreshMatches(tb);
    },
    extInstall: async () => {
      const msg = (txt) => { const m = $('#extMsg'); m.textContent = txt; m.hidden = !txt; };
      const v = $('#extId').value.trim();
      if (!v) return msg(t('ext_err_badid'));
      msg(''); toast(t('ext_installing'));
      const r = await api.extInstall(v);
      if (r.ok) { applyExtList(r.list); toast(t('ext_installed')); renderPanel(); } else msg(extErrText(r.error));
    },
    extFolder: async () => {
      const r = await api.extAddFolder();
      if (r.ok) { applyExtList(r.list); toast(t('ext_installed')); renderPanel(); }
      else if (r.error !== 'cancel') { const m = $('#extMsg'); m.textContent = extErrText(r.error); m.hidden = false; }
    },
    extDiag: async (el) => {
      const rows = await api.extDiag(el.dataset.key);
      const body = rows.length ? rows.map((r) => `[${r.level}] ${r.msg}${r.n > 1 ? ' x' + r.n : ''}`).join('\n') : t('ext_diag_none');
      await modal({ title: `${t('ext_diag')} - ${el.dataset.name}`, message: body, ok: 'OK' });
    },
    extRemove: async (el) => { applyExtList(await api.extRemove(el.dataset.key)); toast(t('ext_removed')); renderPanel(); },

    spLater: () => { const tb = cur(); if (tb) tb.pendingSave = null; renderSaveBar(); },
    spNever: async () => {
      const tb = cur(); const p = tb && tb.pendingSave;
      if (!p) return;
      tb.pendingSave = null; renderSaveBar();
      await setSetting({ neverSave: [...new Set([...(S.neverSave || []), p.host])] });
    },
    neverRemove: (el) => setSetting({ neverSave: (S.neverSave || []).filter((h) => h !== el.dataset.host) }),

    bkCreate: async () => {
      const msg = (txt) => { const m = $('#bkMsg'); m.textContent = txt; m.hidden = !txt; };
      const parts = $$('[data-bk]').filter((c) => c.checked).map((c) => c.dataset.bk);
      const p1 = $('#bkPass').value; const p2 = $('#bkPass2').value;
      if (!parts.length) return msg(t('bk_err_none'));
      if (p1.length < 8) return msg(t('bk_err_short'));
      if (p1 !== p2) return msg(t('pw_err_match'));
      msg('');
      let r = await api.backupCreate({ parts, password: p1 });
      if (r.error === 'locked') { if (!(await ensureUnlocked())) return; r = await api.backupCreate({ parts, password: p1 }); }
      if (r.ok) { toast(t('bk_done')); renderPanel(); }
      else if (r.error !== 'cancel') msg(bkErrText(r));
    },
    bkRestore: async () => {
      let o = await api.backupOpen();
      if (o.error === 'locked') { if (!(await ensureUnlocked())) return; o = await api.backupOpen(); }
      if (!o.ok) { if (o.error !== 'cancel') toast(bkErrText(o)); return; }
      const pw = await modal({ title: t('bk_restore_title'), message: o.name, ok: t('pw_unlock'), fields: [{ key: 'p', type: 'password', label: t('bk_enter_pass') }] });
      if (!pw) return;
      const info = await api.backupInspect({ token: o.token, password: pw.p });
      if (!info.ok) return toast(bkErrText(info));
      const loc = S.language === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
      const when = info.created ? new Date(info.created).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' }) : '';
      const fields = info.parts.map((p) => ({ key: p.id, type: 'checkbox', label: `${t('bk_p_' + p.id)}${p.id === 'settings' ? '' : ' (' + t('bk_items', { n: p.count }) + ')'}`, value: true }))
        .concat([{ key: '__replace', type: 'checkbox', label: t('bk_replace'), value: false }]);
      const sel2 = await modal({ title: t('bk_restore_pick'), message: t('bk_created_at', { d: when }), ok: t('bk_restore_btn'), fields });
      if (!sel2) return;
      const chosen = info.parts.map((p) => p.id).filter((id) => sel2[id]);
      if (!chosen.length) return toast(t('bk_err_none'));
      const r = await api.backupRestore({ token: o.token, parts: chosen, replace: !!sel2.__replace });
      if (r.ok) { toast(t('bk_restored')); renderPanel(); } else toast(bkErrText(r));
    },
    fullscreen: () => { closeMenu(); api.toggleFullscreen(); },

    dlOpen: (el) => api.dlOpen(el.dataset.id),
    dlShow: (el) => api.dlShow(el.dataset.id),
    dlRemove: async (el) => { await api.dlRemove(el.dataset.id); refreshPanelBody(); dlRefreshAll(); },
    dlClear: async () => { await api.dlClear(); refreshPanelBody(); dlRefreshAll(); },
    relaunch: () => api.relaunch(),
    defMake: () => makeDefault(),
    defNever: async () => { hideDefBar(); await setSetting({ defaultAsk: false }); },
    defClose: () => hideDefBar(),
    idmDetect: async () => { const p = await api.idmDetect(); if (p) await setSetting({ idmPath: p }); else toast(t('idm_notfound')); },
    idmBrowse: async () => { const p = await api.idmBrowse(); if (p) await setSetting({ idmPath: p }); },
    quitApp: () => api.quitApp(),
    dlCancel: async (el) => { await api.dlCancel(el.dataset.id); dlRefreshAll(); },
    dlPause: async (el) => { await api.dlPause(el.dataset.id); dlRefreshAll(); },
    dlResume: async (el) => { await api.dlResume(el.dataset.id); dlRefreshAll(); },
    mediaPick: (el) => mediaProbe(Number(el.dataset.i)),
    mediaGo,
    mediaUpdate: async (el) => {
      el.disabled = true; el.textContent = t('media_updating');
      const r = await api.mediaUpdate();
      toast(r && r.ok ? t('media_updated', { v: r.version || '' }) : t('media_update_fail'));
      refreshPanelBody();
    },

    extStoreInstall: async () => {
      const tb = cur(); const id = tb && storeIdOf(tb.url);
      if (!id) return;
      toast(t('ext_installing'));
      const r = await api.extInstall(id);
      if (r.ok) { applyExtList(r.list); toast(t('ext_installed') + ' — ' + t('ext_reload')); renderExtBar(); if (panelSection === 'extensions') refreshPanelBody(); }
      else toast(extErrText(r.error));
    },
    extBarHide: () => { const tb = cur(); if (tb) { tb.extHidden = storeIdOf(tb.url); renderExtBar(); } },
    extOpenStore: () => { closeMenu(); createTab('https://chromewebstore.google.com/'); },
    extPopup: async (el) => {
      const x = extList.find((y) => y.key === el.dataset.key);
      if (!x) return;
      if (!x.enabled) return toast(t('ext_disabled'));
      if (!x.popup) { closeMenu(); await api.extClick(x.key); return; }
      const anchor = el.dataset.anchor === 'puzzle' ? $('#btnExt') : el;
      const r = anchor.getBoundingClientRect();
      closeMenu();
      await api.extPopup({ key: x.key, rect: { left: r.left, right: r.right, bottom: r.bottom }, rtl: document.documentElement.dir === 'rtl' });
    },
    extPin: async (el) => { const x = extList.find((y) => y.key === el.dataset.key); if (x) applyExtList(await api.extPin(x.key, !x.pinned)); },
    extOptions: async (el) => { closeMenu(); await api.extOptions(el.dataset.key); },

    histDel: async (el) => { await api.removeHistory(el.dataset.id); histCache = histCache.filter((h) => h.id !== el.dataset.id); renderHistList(); },
    histClear: async () => {
      const r = await modal({ title: t('h_clear'), ok: t('clear'), danger: true, message: '' });
      if (r) { await api.clearHistory(); histCache = []; renderHistList(); toast(t('cd_done')); }
    }
  };

  /* ───────────── التكبير والبحث في الصفحة ───────────── */
  function zoomBy(d, reset) {
    const tb = cur();
    if (!tb || !tb.ready) return;
    const z = reset ? (S.defaultZoom || 100) / 100 : Math.min(5, Math.max(0.25, Math.round((tb.zoom + d) * 100) / 100));
    tb.zoom = z; tb.wv.setZoomFactor(z);
    const v = $('#zoomVal'); if (v) v.textContent = Math.round(z * 100) + '%';
    toast(Math.round(z * 100) + '%');
  }
  function openFind() { $('#findbar').hidden = false; $('#findInput').focus(); $('#findInput').select(); }
  function closeFind() {
    $('#findbar').hidden = true; $('#findCount').textContent = '';
    const tb = cur(); if (tb && tb.ready) tb.wv.stopFindInPage('clearSelection');
  }
  function doFind(forward, fresh) {
    const tb = cur(); const q = $('#findInput').value;
    if (!tb || !tb.ready) return;
    if (!q) { tb.wv.stopFindInPage('clearSelection'); $('#findCount').textContent = ''; return; }
    tb.wv.findInPage(q, { forward, findNext: !fresh });
  }

  /* ───────────── الاختصارات ───────────── */
  const tabStep = (d) => { const i = tabs.findIndex((x) => x.id === activeId); activate(tabs[(i + d + tabs.length) % tabs.length].id); };
  const SHORTCUTS = {
    'new-tab': () => ACTIONS.newTab(),
    'close-tab': () => closeTab(activeId),
    'focus-address': () => { if (window.__fsShow) window.__fsShow(); focusAddress(); },
    downloads: () => openPanel('downloads'),
    reload: () => reloadStop(),
    bookmark: toggleBookmark,
    find: openFind,
    history: () => openPanel('history'),
    settings: () => openPanel('general'),
    'zoom-in': () => zoomBy(0.1),
    'zoom-out': () => zoomBy(-0.1),
    'zoom-reset': () => zoomBy(0, true),
    'next-tab': () => tabStep(1),
    'prev-tab': () => tabStep(-1),
    print: () => ACTIONS.print(),
    'toggle-bookmarks-bar': () => ACTIONS.toggleBmbar(),
    'new-private': () => api.newPrivateWindow(),
    'reopen-tab': () => reopenClosed(),
    'task-manager': () => openTaskManager(),
    pip: () => doPip(),
    screenshot: () => openShotChooser(),
    'clear-data': () => ACTIONS.clearData(),
    back: () => goBack(), forward: () => goForward(), home: () => goHome(),
    devtools: () => ACTIONS.devtools(),
    escape: () => {
      const m = $('#modal');
      if (!m.hidden && m._esc) return m._esc();
      if (menuOpen()) return closeMenu();
      if (!$('#findbar').hidden) return closeFind();
      if (!$('#suggest').hidden) { closeSuggest(); }
      if (document.activeElement === $('#omni')) { $('#omni').blur(); updateToolbar(); }
    }
  };

  let htmlFs = false;
  function setFs(on) {
    const was = document.body.classList.contains('fs');
    document.body.classList.toggle('fs', !!on);
    if (!on) document.body.classList.remove('fs-show');
    if (on && !was) toast(t('fs_hint'));
  }

  function reloadStop() {
    const tb = cur();
    if (!tb || tb.isNew) return;
    if (tb.error) return navigate(tb, tb.error.url);
    if (!tb.ready) return;
    if (tb.loading) tb.wv.stop(); else tb.wv.reload();
  }
  function goBack() { const tb = cur(); if (tb && tb.ready && tb.wv.canGoBack()) tb.wv.goBack(); }
  function goForward() { const tb = cur(); if (tb && tb.ready && tb.wv.canGoForward()) tb.wv.goForward(); }
  function goHome() {
    const tb = cur();
    if (!tb) return;
    if (tb.internal) { createTab(S.homepage === 'custom' && /^https?:\/\//i.test(S.homeUrl) ? S.homeUrl : null); return; }
    if (S.homepage === 'custom' && /^https?:\/\//i.test(S.homeUrl)) navigate(tb, S.homeUrl);
    else resetToNew(tb), focusAddress();
  }

  /* ───────────── ربط الأحداث ───────────── */
  function bind() {
    $$('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });

    $('#btnBack').onclick = goBack;
    $('#btnForward').onclick = goForward;
    $('#btnReload').onclick = reloadStop;
    $('#btnHome').onclick = goHome;
    $('#btnStar').onclick = toggleBookmark;
    $('#btnNewTab').onclick = () => createTab(null);
    $('#btnMenu').onclick = () => (menuOpen() ? closeMenu() : openMenu());
    $('#btnExt').onclick = () => (menuOpen() ? closeMenu() : openExtMenu());
    $('#scrim').onmousedown = closeMenu;
    $('#shield').onclick = () => (!$('#pop').hidden && $('#pop').dataset.kind === 'shield' ? closeMenu() : openShield());

    // سحب التبويبات بأسلوب Chrome: التبويب يتبع الفأرة بسلاسة، والبقية تنزاح بحركة ناعمة، والترتيب يُعتمد عند الإفلات
    // (المثبّتة تبقى مع المثبّتة، وغير المثبّتة مع غير المثبّتة)
    let tdrag = null; let tdragJust = false;
    const tabEls = () => [...$('#tabs').children];
    $('#tabs').addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const tabEl = e.target.closest('.tab'); if (!tabEl || e.target.closest('.tclose, .taud')) return;
      tdrag = { id: Number(tabEl.dataset.id), x: e.clientX, y: e.clientY, on: false, el: tabEl, raf: 0, lx: e.clientX };
    });
    function tdragStart() {
      const d = tdrag; const me = tabs.find((x) => x.id === d.id); if (!me) { tdrag = null; return; }
      d.on = true; hideCard();
      if (activeId !== d.id) activate(d.id);
      d.el = $(`#tabs .tab[data-id="${d.id}"]`) || d.el;
      // صورة ثابتة للمواضع الأصلية؛ كل الحسابات تعتمد عليها فلا يتذبذب الترتيب
      d.items = tabEls().map((n) => { const r = n.getBoundingClientRect(); const tb = tabs.find((x) => x.id === Number(n.dataset.id)); return { n, id: Number(n.dataset.id), pinned: !!(tb && tb.pinned), l: r.left, w: r.width, c: r.left + r.width / 2 }; });
      d.me = d.items.find((it) => it.id === d.id);
      d.group = d.items.filter((it) => it.pinned === d.me.pinned);
      const gl = Math.min(...d.group.map((it) => it.l)); const gr = Math.max(...d.group.map((it) => it.l + it.w));
      d.minDx = gl - d.me.l; d.maxDx = gr - (d.me.l + d.me.w);
      const sorted = [...d.items].sort((a, b) => a.l - b.l);
      d.gap = sorted.length > 1 ? Math.max(0, sorted[1].l - (sorted[0].l + sorted[0].w)) : 2;
      d.target = d.group.indexOf(d.me);
      for (const it of d.items) { it.n.style.transition = it === d.me ? 'none' : 'transform .16s cubic-bezier(.2,.8,.2,1)'; it.n.style.willChange = 'transform'; }
      Object.assign(d.me.n.style, { zIndex: '3', position: 'relative' });
      d.me.n.classList.add('dragging');
      document.body.classList.add('tabdragging');
    }
    function tdragFrame() {
      const d = tdrag; if (!d) return; d.raf = 0;
      const dx = Math.max(d.minDx, Math.min(d.maxDx, d.lx - d.x));
      d.me.n.style.transform = `translateX(${dx}px)`;
      const cc = d.me.c + dx;   // مركز التبويب المسحوب الآن
      const from = d.group.indexOf(d.me);
      // التبويبات التي تجاوز المسحوبُ منتصفَها تنزاح مكانه
      const shift = d.me.w + d.gap;
      let target = from;
      for (const it of d.group) {
        if (it === d.me) continue;
        const passed = Math.sign(it.c - d.me.c) * (cc - it.c) >= -1;   // في اتجاهه ووصل منتصفه (حتى عند حافة المجموعة)
        it.n.style.transform = passed ? `translateX(${Math.sign(d.me.c - it.c) * shift}px)` : '';
        if (passed) target += d.group.indexOf(it) > from ? 1 : -1;
      }
      d.target = target;
    }
    window.addEventListener('pointermove', (e) => {
      const d = tdrag; if (!d) return;
      if (!d.on) {
        if (Math.abs(e.clientX - d.x) < 5 && Math.abs(e.clientY - d.y) < 5) return;
        tdragStart(); if (!tdrag) return;
      }
      d.lx = e.clientX;
      if (!d.raf) d.raf = requestAnimationFrame(tdragFrame);
    });
    const endTabDrag = () => {
      const d = tdrag; if (!d) return;
      tdrag = null;
      if (!d.on) return;
      if (d.raf) { cancelAnimationFrame(d.raf); tdragFrame.call(null); }
      tdragJust = true; setTimeout(() => { tdragJust = false; }, 0);
      document.body.classList.remove('tabdragging');
      const before = d.me.n.getBoundingClientRect().left;   // موضعه المرئي لحظة الإفلات
      // اعتماد الترتيب الجديد
      const me = tabs.find((x) => x.id === d.id);
      const from = d.group.indexOf(d.me);
      if (me && d.target !== from) {
        const other = tabs.find((x) => x.id === d.group[d.target].id);
        tabs.splice(tabs.indexOf(me), 1);
        const ti = tabs.indexOf(other);
        tabs.splice(d.target > from ? ti + 1 : ti, 0, me);
        saveSessionSoon();
      }
      for (const it of d.items) { it.n.style.transition = 'none'; it.n.style.transform = ''; }
      renderTabs();
      // FLIP: التبويب ينزلق من حيث أفلتّه إلى مكانه الجديد بدل القفز
      const n = $(`#tabs .tab[data-id="${d.id}"]`);
      if (n) {
        const after = n.getBoundingClientRect().left;
        n.style.transform = `translateX(${before - after}px)`;
        void n.offsetWidth;
        n.style.transition = 'transform .16s cubic-bezier(.2,.8,.2,1)'; n.style.transform = '';
        n.addEventListener('transitionend', () => { n.classList.remove('dragging'); n.style.zIndex = ''; }, { once: true });
        setTimeout(() => { n.classList.remove('dragging'); n.style.zIndex = ''; }, 300);
      }
      setTimeout(() => { for (const it of d.items) { it.n.style.transition = ''; it.n.style.willChange = ''; } }, 220);
    };
    window.addEventListener('pointerup', endTabDrag);
    window.addEventListener('pointercancel', endTabDrag);
    window.addEventListener('blur', endTabDrag);
    $('#tabs').addEventListener('click', (e) => {
      if (tdragJust) return;
      const tabEl = e.target.closest('.tab');
      if (!tabEl) return;
      const id = Number(tabEl.dataset.id);
      if (e.target.closest('.tclose')) closeTab(id);
      else if (e.target.closest('.taud')) toggleMute(id);
      else activate(id);
    });
    // بطاقة التبويب عند المرور: العنوان والموقع واستخدام الذاكرة (كما في Chrome)
    let cardTab = null; let cardT = null; let cardIv = null;
    const hideCard = () => { clearTimeout(cardT); clearInterval(cardIv); cardTab = null; $('#tabcard').hidden = true; };
    const fillMem = async (tb) => {
      const el = $('#tabcard .tc-mem');
      if (tb.discarded) { el.textContent = t('tab_discarded'); return; }
      if (!tb.wcId || tb.isNew || tb.internal) { el.textContent = ''; return; }
      const m = await api.tabMem(tb.wcId).catch(() => null);
      if (cardTab !== tb.id) return;
      el.innerHTML = m ? esc(t('tab_mem', { m: '\u0000' })).replace('\u0000', `<bdi dir="ltr">${esc(fmtSize(m.bytes))}</bdi>`) + (m.shared > 1 ? '<br>' + esc(t('tab_mem_shared', { n: m.shared })) : '') : '';
    };
    const showCard = (tabEl) => {
      const tb = tabs.find((x) => x.id === Number(tabEl.dataset.id)); if (!tb) return;
      cardTab = tb.id;
      const c = $('#tabcard');
      c.querySelector('b').textContent = tabTitle(tb);
      c.querySelector('.tc-host').textContent = tb.isNew || tb.internal ? '' : (/^file:/i.test(tb.url) ? safeDecode(tb.url) : hostname(tb.url) || tb.url);
      c.querySelector('.tc-mem').textContent = '';
      const r = tabEl.getBoundingClientRect();
      c.hidden = false;
      const w = c.offsetWidth;
      const rtl = document.documentElement.dir === 'rtl';
      c.style.left = Math.round(Math.max(6, Math.min(rtl ? r.right - w : r.left, innerWidth - w - 6))) + 'px';
      c.style.top = Math.round(r.bottom + 4) + 'px';
      fillMem(tb); clearInterval(cardIv); cardIv = setInterval(() => { const x = tabs.find((y) => y.id === cardTab); if (x) fillMem(x); }, 2000);
    };
    $('#tabs').addEventListener('mouseover', (e) => {
      const tabEl = e.target.closest('.tab'); if (!tabEl) return;
      if (cardTab === Number(tabEl.dataset.id)) return;
      clearTimeout(cardT);
      if (!$('#tabcard').hidden) showCard(tabEl); else cardT = setTimeout(() => showCard(tabEl), 450);
    });
    $('#tabs').addEventListener('mouseleave', hideCard);
    $('#tabs').addEventListener('mousedown', hideCard);
    window.addEventListener('blur', hideCard);
    $('#pop').addEventListener('change', async (e) => {
      if (e.target.id !== 'shToggle') return;
      const tb = cur(); const host = tb && hostname(tb.url); if (!host) return;
      const allow = !e.target.checked;
      await api.shieldAllow(host, allow);
      S.trackerAllow = allow ? [...new Set([...(S.trackerAllow || []), host])] : (S.trackerAllow || []).filter((x) => x !== host);
      updateToolbar();
      if (tb.ready) tb.wv.reload();
      setTimeout(shieldRefresh, 400);
    });
    $('#tabs').addEventListener('contextmenu', (e) => {
      const tabEl = e.target.closest('.tab'); if (!tabEl) return;
      e.preventDefault(); tabContext(Number(tabEl.dataset.id), e);
    });
    api.on('tab-audio', (d) => {
      const tb = tabs.find((x) => x.wcId === d.id); if (!tb) return;
      if (tb.audible !== !!d.audible) { tb.audible = !!d.audible; renderTabs(); }
    });
    $('#tabs').addEventListener('auxclick', (e) => {
      const tabEl = e.target.closest('.tab');
      if (tabEl && e.button === 1) closeTab(Number(tabEl.dataset.id));
    });
    $('#tabs').addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
    $('#titlebar').addEventListener('dblclick', (e) => { if (e.target.id === 'titlebar') createTab(null); });

    const omni = $('#omni');
    omni.addEventListener('focus', async () => { omni.select(); try { histCache = await api.getHistory(); } catch { /* تجاهل */ } });
    omni.addEventListener('input', buildSuggest);
    omni.addEventListener('blur', () => setTimeout(() => { closeSuggest(); updateToolbar(); }, 120));
    omni.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!sgItems.length) return;
        e.preventDefault();
        sgIndex = (sgIndex + (e.key === 'ArrowDown' ? 1 : -1) + sgItems.length + 1) % (sgItems.length + 1);
        if (sgIndex === sgItems.length) sgIndex = -1;
        markSuggest();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (sgIndex >= 0) return pickSuggest(sgIndex);
        const tb = cur(); closeSuggest(); navigate(tb, omni.value); omni.blur();
      }
    });
    $('#suggest').addEventListener('mousedown', (e) => {
      const el = e.target.closest('.sg');
      if (el) { e.preventDefault(); pickSuggest(Number(el.dataset.i)); }
    });

    $('#findInput').addEventListener('input', () => doFind(true, true));
    $('#findInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doFind(!e.shiftKey); } });

    // سحب المواقع داخل شريط المفضلة لتغيير ترتيبها
    let dragId = null;
    const bmBox = $('#bmitems');
    const clearDrop = () => { $$('.bmi', bmBox).forEach((x) => x.classList.remove('drop-before', 'drop-after', 'dragging')); bmBox.classList.remove('drop-end'); };
    const sideOf = (el, e) => { const r = el.getBoundingClientRect(); const mid = r.left + r.width / 2; return (document.documentElement.dir === 'rtl' ? e.clientX > mid : e.clientX < mid) ? 'before' : 'after'; };
    const intoFolder = (el, e) => { if (!el.dataset.folder) return false; const r = el.getBoundingClientRect(); return e.clientX > r.left + r.width * 0.25 && e.clientX < r.right - r.width * 0.25; };
    const bmOtherBtn = $('#bmOther');
    bmOtherBtn.addEventListener('dragover', (e) => { if (!dragId && !rowDrag) return; e.preventDefault(); e.stopPropagation(); bmOtherBtn.classList.add('drop-into'); });
    bmOtherBtn.addEventListener('dragleave', () => bmOtherBtn.classList.remove('drop-into'));
    bmOtherBtn.addEventListener('drop', async (e) => {
      const id = dragId || rowDrag; if (!id) return; e.preventDefault(); e.stopPropagation(); bmOtherBtn.classList.remove('drop-into');
      const b = bookmarks.find((x) => x.id === id); dragId = null; rowDrag = null; dragOff(); clearDrop(); clearRow();
      if (b) { b.parent = 'other'; await saveBookmarks(); toast(t('bm_moved', { f: t('bm_other') })); }
    });
    // السحب يعمل بين الشريط والقائمة المنسدلة في الاتجاهين: dragId (من الشريط) أو rowDrag (من القائمة)
    const anyDrag = () => dragId || rowDrag;
    const dragOn = () => document.body.classList.add('bmdragging');
    const dragOff = () => { document.body.classList.remove('bmdragging'); clearTimeout(springT); springT = null; };
    let springT = null;
    bmBox.addEventListener('dragstart', (e) => {
      const b = e.target.closest('.bmi'); if (!b) return;
      dragId = b.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.dataset.url || '');
      dragOn(); requestAnimationFrame(() => b.classList.add('dragging'));
    });
    bmBox.addEventListener('dragover', (e) => {
      const id = anyDrag(); if (!id) return;
      e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move';
      clearDrop(); const d = bmBox.querySelector(`.bmi[data-id="${CSS.escape(id)}"]`); if (d) d.classList.add('dragging');
      const t = e.target.closest('.bmi');
      if (t && t.dataset.id !== id) t.classList.add(intoFolder(t, e) ? 'drop-into' : sideOf(t, e) === 'before' ? 'drop-before' : 'drop-after');
      else if (!t) bmBox.classList.add('drop-end');
    });
    bmBox.addEventListener('drop', async (e) => {
      const id = anyDrag(); if (!id) return;
      e.preventDefault(); e.stopPropagation();
      dragId = null; rowDrag = null; dragOff();
      const t = e.target.closest('.bmi');
      const mv = bookmarks.find((b) => b.id === id);
      if (!mv) { clearDrop(); clearRow(); return; }
      if (t && t.dataset.folder && t.dataset.id !== id && intoFolder(t, e) && !descIds(id).has(t.dataset.folder)) {
        clearDrop(); clearRow();
        mv.parent = t.dataset.folder; await saveBookmarks(); toast(t('bm_moved', { f: folderName(t.dataset.folder) }));
        if (bmPop && !$('#pop').hidden) showBmPop();
        return;
      }
      if (mv.type === 'folder' && t && descIds(id).has(t.dataset.id)) { clearDrop(); clearRow(); return; }
      const from = bookmarks.indexOf(mv);
      bookmarks.splice(from, 1);
      delete mv.parent;   // إلى مستوى الشريط (حتى لو جاء من مجلد في القائمة)
      let to = bookmarks.length;
      if (t && t.dataset.id !== id) { to = bookmarks.findIndex((b) => b.id === t.dataset.id); if (sideOf(t, e) === 'after') to += 1; }
      else if (t) to = from;
      bookmarks.splice(Math.max(0, to), 0, mv);
      clearDrop(); clearRow();
      await saveBookmarks();
      if (bmPop && !$('#pop').hidden) showBmPop();
    });
    bmBox.addEventListener('dragend', () => { dragId = null; clearDrop(); dragOff(); });
    // سحب عنصر من الشريط فوق زر ⌄ يفتح القائمة المنسدلة للإفلات داخلها
    $('#bmMore').addEventListener('dragover', (e) => {
      if (!dragId) return; e.preventDefault();
      if (!springT && $('#pop').hidden) springT = setTimeout(() => { springT = null; if (dragId) openBmOverflow(); }, 450);
    });
    $('#bmMore').addEventListener('dragleave', () => { clearTimeout(springT); springT = null; });
    bmBox.addEventListener('dragleave', (e) => { if (!bmBox.contains(e.relatedTarget)) clearDrop(); });

    // سحب وإفلات داخل القائمة المنسدلة وصفحة إدارة المفضلة
    let rowDrag = null;
    const clearRow = () => $$('[data-bmdrag]').forEach((x) => x.classList.remove('drop-before', 'drop-after', 'drop-into', 'dragging'));
    const zoneOf = (el, e) => {
      const r = el.getBoundingClientRect(); const y = (e.clientY - r.top) / r.height;
      if (el.dataset.folder) return y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'into';
      return y < 0.5 ? 'before' : 'after';
    };
    document.addEventListener('dragstart', (e) => {
      const r = e.target.closest && e.target.closest('[data-bmdrag]'); if (!r) return;
      rowDrag = r.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.dataset.url || '');
      dragOn(); requestAnimationFrame(() => r.classList.add('dragging'));
    });
    document.addEventListener('dragover', (e) => {
      const id = rowDrag || dragId; if (!id) return;
      const r = e.target.closest && e.target.closest('[data-bmdrag]');
      if (!r && !e.target.closest('#pop, .bmlist')) return;
      e.preventDefault(); clearRow();
      const d = document.querySelector(`[data-bmdrag][data-id="${CSS.escape(id)}"]`); if (d) d.classList.add('dragging');
      if (r && r.dataset.id !== id) r.classList.add('drop-' + zoneOf(r, e));
    });
    document.addEventListener('drop', async (e) => {
      const id = rowDrag || dragId; if (!id) return;
      const r = e.target.closest && e.target.closest('[data-bmdrag]');
      rowDrag = null; dragId = null; dragOff(); clearDrop();
      if (!r || r.dataset.id === id) { clearRow(); return; }
      e.preventDefault(); const z = zoneOf(r, e); clearRow();
      await moveBm(id, r.dataset.id, z);
    });
    document.addEventListener('dragend', () => { rowDrag = null; clearRow(); dragOff(); });

    // ملء الشاشة: الشريطان يظهران عند الحافة العليا
    let fsTimer = null;
    const fsShow = () => { clearTimeout(fsTimer); document.body.classList.add('fs-show'); };
    const fsHide = () => {
      clearTimeout(fsTimer);
      fsTimer = setTimeout(() => {
        const a = document.activeElement;
        if (menuOpen() || (a && $('#chrome').contains(a) && a.tagName === 'INPUT')) return;
        document.body.classList.remove('fs-show');
      }, 350);
    };
    $('#fsEdge').addEventListener('mouseenter', fsShow);
    $('#chrome').addEventListener('mouseenter', fsShow);
    $('#chrome').addEventListener('mouseleave', fsHide);
    $('#chrome').addEventListener('focusin', fsShow);
    $('#chrome').addEventListener('focusout', fsHide);
    window.__fsShow = fsShow;

    // قائمة الزر الأيمن في شريط العنوان (مع «لصق وانتقل»)
    $('#omni').addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const o = $('#omni'); o.focus();
      api.omniMenu({ hasSel: o.selectionStart !== o.selectionEnd });
    });
    api.on('paste-go', (text) => { const tb = cur(); if (!tb || !text) return; $('#omni').value = text; navigate(tb, text); $('#omni').blur(); });
    $('#btnFill').onclick = onFillClick;
    $('#btnMedia').onclick = () => openMedia(cur());
    $('#bmMore').onclick = openBmOverflow;
    new ResizeObserver(() => layoutBmbar()).observe($('#bmbar'));
    $('#bmbar').addEventListener('click', (e) => {
      const m = e.target.closest('#bmOther'); if (m) return openBmFolder(m, 'other');
      const b = e.target.closest('.bmi'); if (!b) return;
      if (b.dataset.folder) return openBmFolder(b, b.dataset.folder);
      if (e.ctrlKey) createTab(b.dataset.url); else navigate(cur(), b.dataset.url);
    });
    $('#bmbar').addEventListener('auxclick', (e) => { const b = e.target.closest('.bmi'); if (b && b.dataset.url && e.button === 1) createTab(b.dataset.url); });
    // زر العجلة على مفضلة داخل القائمة المنسدلة (المزيد/المجلدات): فتح في تبويب جديد مع إبقاء القائمة مفتوحة
    $('#pop').addEventListener('mousedown', (e) => { if (e.button === 1 && e.target.closest('[data-act=openBm]')) e.preventDefault(); });
    $('#pop').addEventListener('auxclick', (e) => {
      const b = e.target.closest('[data-act=openBm]');
      if (b && b.dataset.url && e.button === 1) { e.preventDefault(); createTab(b.dataset.url); }
    });

    $('#ntp').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#ntpInput').value; if (v.trim()) navigate(cur(), v);
    });
    $('#ntp').addEventListener('click', (e) => { const el = e.target.closest('.tile'); if (el) navigate(cur(), el.dataset.url); });

    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const fn = ACTIONS[el.dataset.act];
      if (fn) fn(el, e);
    });

    $('#panel').addEventListener('change', async (e) => {
      const el = e.target;
      if (el.id === 'accPick') { await setSetting({ accentColor: el.value }); return; }
      if (el.dataset && el.dataset.spl) {
        const langs = $$('[data-spl]', $('#panel')).filter((x) => x.checked).map((x) => x.dataset.spl);
        await setSetting({ spellLangs: langs });
        return;
      }
      if (el.dataset && el.dataset.ext) { applyExtList(await api.extToggle(el.dataset.ext, el.checked)); toast(t('ext_reload')); return; }
      const key = el.dataset && el.dataset.set;
      if (!key) return;
      let val = el.type === 'checkbox' ? el.checked : el.value;
      if (key === 'defaultZoom' || key === 'pwLockMinutes' || key === 'memorySaverMin') val = Number(val);
      if (key === 'pwMethod' && val === 'master') {
        const st = await api.pwStatus();
        if (!st.hasMaster) { ACTIONS.pwChangeMaster(); el.value = S.pwMethod || 'auto'; return; }
      }
      if (key === 'homeUrl') val = String(val).trim();
      if (key.startsWith('perm.')) setSetting({ perm: { ...S.perm, [key.slice(5)]: val } });
      else if (key.startsWith('pd.')) setSetting({ permDefault: { ...S.permDefault, [key.slice(3)]: val } });
      else setSetting({ [key]: val });
    });
    $('#panel').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'mpUnlock') ACTIONS.pwUnlockMaster(); if (e.key === 'Enter' && e.target.id === 'mp2') ACTIONS.pwSetMaster(); });
    $('#panel').addEventListener('input', (e) => { if (e.target.id === 'histSearch') renderHistList(); if (e.target.id === 'bmSearch') { bmQ = e.target.value; const pos = e.target.selectionStart; refreshPanelBody().then(() => { const n = $('#bmSearch'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }); } });

    api.on('shortcut', (a) => { const fn = SHORTCUTS[a]; if (fn) fn(); });
    api.on('open-url', (u) => createTab(u));
    api.on('open-url-bg', (u) => createTab(u, { activate: false }));
    api.on('open-split', (u) => openSplit(u));
    api.on('show-qr', (u) => showQr(u));
    api.on('toast', (m) => toast(m));
    $('#bmbar').addEventListener('contextmenu', (e) => { const b = e.target.closest('.bmi'); if (b && b.dataset.id) { e.preventDefault(); bmContext(b, e); } });
    $('#pop').addEventListener('contextmenu', (e) => { const b = e.target.closest('.mi[data-url]'); if (b && b.dataset.act === 'openBm') { e.preventDefault(); bmContext(b, e); } });
    api.on('settings-changed', (s) => { const prev = S.language; S = s; afterSettings(prev); });
    api.on('update-state', setUpd);
    api.on('pip-result', pipMsg);
    api.on('perm-ask', (q) => {
      const tb = tabs.find((x) => x.wcId === q.wcId); if (!tb) { api.permAnswer(q.id, 'dismiss'); return; }
      tb.permQ = (tb.permQ || []).concat(q);
      if (tb.id === activeId) renderPermBar();
    });
    api.on('perm-cancel', ({ id }) => permDrop(id));
    api.on('site-perms-changed', () => { for (const tb of tabs) if (tb.ready) siteQuick(tb); siteRefresh(); });
    $('#lockInd').addEventListener('click', () => (!$('#pop').hidden && $('#pop').dataset.kind === 'site' ? closeMenu() : openSiteInfo()));
    $('#pop').addEventListener('change', async (e) => {
      const k = e.target.dataset && e.target.dataset.sperm; if (!k) return;
      const tb = cur(); if (!tb) return;
      await api.siteSetPerm(tb.wcId, k, e.target.value);
      if (k !== 'sound') siteDirty = true;
      siteQuick(tb); siteRefresh();
    });
    api.on('safe-blocked', (d) => {
      const tb = tabs.find((x) => x.wcId === d.id); if (!tb) return;
      tb.error = { code: -20, desc: 'ERR_BLOCKED_BY_CLIENT', url: d.url, safe: d.kind };
      tb.loading = false; tb.url = d.url;
      renderTabs(); if (tb.id === activeId) { updateToolbar(); renderError(); }
    });
    api.updateState().then(setUpd).catch(() => {});
    $('#btnUpd').onclick = () => ACTIONS.updRestart();
    api.on('data-changed', async (s) => {
      const prev = S.language; S = s;
      bookmarks = await api.getBookmarks();
      afterSettings(prev); ensureFavicons();
      if (panelSection) renderPanel();
    });
    api.on('media-changed', ({ id, count }) => {
      const tb = tabs.find((x) => x.wcId === id); if (!tb) return;
      tb.media = count; if (tb.id === activeId) updateToolbar();
    });
    api.on('open-ext-url', (u) => { const c = cur(); if (c && c.isNew && !c.internal) navigate(c, u); else createTab(u); });
    api.on('media-open', ({ id }) => { const tb = tabs.find((x) => x.wcId === id) || cur(); openMedia(tb); });
    api.on('blocked', ({ id, count }) => {
      const tb = tabs.find((x) => x.wcId === id);
      if (!tb) return;
      if (count >= tb.blocked) blockedTotal += count - tb.blocked;
      const grew = count > tb.blocked;
      tb.blocked = count;
      if (tb.id === activeId) {
        $('#shieldCount').textContent = count;
        $('#shield').title = t('shield_tip', { n: count });
        if (grew) { const c = $('#shield'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
      }
      const st = $('#ntpStat'); if (st) st.textContent = t('ntp_blocked', { n: blockedTotal });
      if (tb.id === activeId && !$('#pop').hidden && $('#pop').dataset.kind === 'shield') shieldRefresh();
    });
    api.on('fullscreen-changed', (on) => { setFs(on); if (!on) htmlFs = false; });
    api.on('ext-changed', async () => { try { applyExtList(await api.extList()); } catch { /* تجاهل */ } });
    api.on('ext-tab-cmd', ({ cmd, url, active, wcId, wcIds }) => {
      if (cmd === 'create') createTab(url || null, { activate: active !== false });
      else if (cmd === 'update') { const tb = tabs.find((x) => x.wcId === wcId); if (!tb) return; if (url) navigate(tb, url); if (active) activate(tb.id); }
      else if (cmd === 'remove') for (const id of wcIds || []) { const tb = tabs.find((x) => x.wcId === id); if (tb) closeTab(tb.id); }
    });
    api.on('downloads-changed', () => { dlRefreshAll(); });
    $('#btnDls').onclick = openDlPop;
    // سحب الإضافات وإفلاتها: ترتيبها في الشريط وفي قائمة الأحجية، والسحب من القائمة إلى الشريط يثبّتها
    let extDrag = null;
    const extDropClear = () => document.querySelectorAll('[data-extdrag].drop-before,[data-extdrag].drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
    const extZone = (e) => {
      const el = e.target.closest && e.target.closest('[data-extdrag]');
      if (el && el.dataset.extdrag !== extDrag) {
        const r = el.getBoundingClientRect(); const bar = !!el.closest('#extbtns');
        const rtl = document.documentElement.dir === 'rtl';
        const before = bar ? (rtl ? e.clientX > r.left + r.width / 2 : e.clientX < r.left + r.width / 2) : e.clientY < r.top + r.height / 2;
        return { el, key: el.dataset.extdrag, before, bar };
      }
      if (e.target.closest && e.target.closest('#extbtns')) return { el: null, key: null, before: false, bar: true };
      return null;
    };
    document.addEventListener('dragstart', (e) => {
      const el = e.target.closest && e.target.closest('[data-extdrag]'); if (!el) return;
      extDrag = el.dataset.extdrag; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-safar-ext', extDrag);
      requestAnimationFrame(() => el.classList.add('dragging'));
    });
    document.addEventListener('dragover', (e) => {
      if (!extDrag) return; const z = extZone(e); extDropClear();
      if (!z) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      if (z.el) z.el.classList.add(z.before ? 'drop-before' : 'drop-after');
    });
    document.addEventListener('drop', async (e) => {
      if (!extDrag) return; const z = extZone(e); const k = extDrag; extDropClear();
      if (!z) return; e.preventDefault();
      const keys = extList.map((x) => x.key).filter((x) => x !== k);
      let i = z.key ? keys.indexOf(z.key) + (z.before ? 0 : 1) : keys.length;
      if (i < 0) i = keys.length;
      keys.splice(i, 0, k);
      applyExtList(await api.extReorder(keys, z.bar ? k : null));
    });
    document.addEventListener('dragend', () => { if (!extDrag) return; extDrag = null; extDropClear(); document.querySelectorAll('[data-extdrag].dragging').forEach((n) => n.classList.remove('dragging')); });
    dlRefreshAll();
    api.on('download', ({ name, state }) => { if (state !== 'cancelled') toast(t(state === 'completed' ? 'dl_done' : state === 'ext' ? 'dl_ext' : state === 'idm' ? 'dl_idm' : 'dl_fail', { name })); dlFlash(state); });

    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.theme === 'system') applyTheme(); });
  }

  /* ───────────── المتصفح الافتراضي: شريط سؤال مثل Chrome ───────────── */
  let defPoll = null;
  function hideDefBar() { const b = $('#defbar'); if (b) b.remove(); $('#content').classList.remove('has-infobar'); clearInterval(defPoll); defPoll = null; }
  async function askDefault() {
    if (PRIVATE || S.defaultAsk === false) return;
    const st = await api.defaultStatus().catch(() => null);
    if (!st || !st.supported || st.isDefault || $('#defbar')) return;
    const bar = document.createElement('div'); bar.id = 'defbar'; bar.className = 'infobar';
    bar.innerHTML = `${icon('globe')}<span>${esc(t('def_ask'))}</span>
      <button class="btn primary sm" data-act="defMake">${esc(t('def_make'))}</button>
      <button class="btn sm" data-act="defNever">${esc(t('def_never'))}</button>
      <button class="ibtn sm" data-act="defClose" title="${esc(t('close'))}">${icon('x')}</button>`;
    $('#content').prepend(bar); $('#content').classList.add('has-infobar');
  }
  // عند العودة إلى نافذة سفر (بعد إعدادات ويندوز مثلًا): إن صار افتراضيًا يختفي الشريط فورًا
  window.addEventListener('focus', async () => {
    if (!$('#defbar') && panelSection !== 'general') return;
    const st = await api.defaultStatus().catch(() => null);
    if (st && st.isDefault) { if ($('#defbar')) { hideDefBar(); toast(t('def_done')); } if (panelSection === 'general') refreshPanelBody(); }
  });
  async function makeDefault() {
    await api.defaultMake();
    // ننتظر حتى يختار المستخدم سفر في إعدادات ويندوز، ثم نُخفي الشريط ونحدّث الإعدادات
    clearInterval(defPoll); let n = 0;
    defPoll = setInterval(async () => {
      const st = await api.defaultStatus().catch(() => null);
      if ((st && st.isDefault) || ++n > 90) { if (st && st.isDefault) { hideDefBar(); toast(t('def_done')); if (panelSection === 'general') refreshPanelBody(); } clearInterval(defPoll); defPoll = null; }
    }, 2000);
  }

  /* ───────────── البدء ───────────── */
  async function askFastStart() {
    if (PRIVATE || S.fastStartAsked || api.platform === 'linux') return;
    await api.setSettings({ fastStartAsked: true });
    S.fastStartAsked = true;
    const r = await modal({ title: t('fast_ask_title'), message: t('fast_start_d'), ok: t('fast_enable'), fields: [] });
    if (r) await setSetting({ fastStart: true });
  }

  async function init() {
    // كل الطلبات الأولية بالتوازي بدل التتابع
    const [st, bms, fv, exts] = await Promise.all([api.getSettings(), api.getBookmarks(), api.favGet().catch(() => ({})), api.extList().catch(() => [])]);
    S = st; bookmarks = bms; favs = fv || {};
    applyExtList(exts);
    bind();
    applyTheme(); applyLang();
    api.isFullscreen().then(setFs).catch(() => {});
    renderBmbar(); renderNtp();
    let restore = [];
    const ext = PRIVATE ? [] : await api.startUrls().catch(() => []);   // رابط فُتح من برنامج آخر
    if (!PRIVATE && (S.startup === 'restore' || S.restoreOnce)) restore = await api.getSession();   // restoreOnce: بعد إعادة التشغيل للتحديث
    if (!PRIVATE && S.restoreOnce) { S.restoreOnce = false; api.setSettings({ restoreOnce: false }).catch(() => {}); }
    if (ext.length && !restore.length) { ext.forEach((u, i) => createTab(u, { activate: i === ext.length - 1 })); setTimeout(() => { ensureFavicons(); askFastStart(); askDefault(); }, 1500); return; }
    if (restore.length) {
      await api.extWhenReady();   // كي تعمل سكربتات الإضافات في الصفحات المستعادة
      restore.forEach((r, i) => { const u = typeof r === 'string' ? r : r && r.url; const last = i === restore.length - 1; if (u) createTab(u, { activate: last, pinned: !!(r && r.pinned), lazy: !last && S.memorySaver !== false }); });
    } else if (S.homepage === 'custom' && /^https?:\/\//i.test(S.homeUrl) && !PRIVATE) createTab(S.homeUrl);
    else createTab(null);
    ext.forEach((u) => createTab(u));
    // الأعمال غير العاجلة بعد ظهور الواجهة
    setTimeout(() => { ensureFavicons(); askFastStart(); askDefault(); }, 1500);
  }
  init();
})();
