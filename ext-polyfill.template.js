/*
 * طبقة توافق Chrome داخل الإضافة (تُنسخ إلى كل إضافة كـ __safar_polyfill.js).
 * تضيف الواجهات التي لا يوفرها محرك Electron وتتصل بالمتصفح عبر قناة محلية محمية بسر لكل تشغيل.
 */
(function () {
  'use strict';
  var g = typeof self !== 'undefined' ? self : window;
  if (g.__safarCompat) return;
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
  g.__safarCompat = true;

  var PORT = __PORT__;
  var SECRET = '__SECRET__';
  var isSW = typeof ServiceWorkerGlobalScope !== 'undefined' && g instanceof ServiceWorkerGlobalScope;
  var CTX = isSW ? 'sw' : 'p' + Math.random().toString(36).slice(2, 10);
  var manifest = chrome.runtime.getManifest();
  if (manifest.safar_dnr) {
    var __mf = Object.assign({}, manifest, { declarative_net_request: manifest.safar_dnr }); delete __mf.safar_dnr;
    try { chrome.runtime.getManifest = function () { return JSON.parse(JSON.stringify(__mf)); }; } catch (e) { try { Object.defineProperty(chrome.runtime, 'getManifest', { value: function () { return JSON.parse(JSON.stringify(__mf)); }, configurable: true, writable: true }); } catch (e2) {} }
  }
  var perms = new Set([].concat(manifest.permissions || [], manifest.optional_permissions || []));
  var has = function (p) { return perms.has(p); };

  async function rpc(path, body) {
    var r = await fetch('http://127.0.0.1:' + PORT + '/' + path, {
      method: 'POST', headers: { 'content-type': 'text/plain' },
      body: JSON.stringify(Object.assign({ s: SECRET, ctx: CTX }, body))
    });
    var j = await r.json();
    if (j && j.error) throw new Error(j.error);
    return j && j.result;
  }
  var call = function (m) { return rpc('call', { m: m, a: Array.prototype.slice.call(arguments, 1) }); };

  function setLastError(err) { try { Object.defineProperty(chrome.runtime, 'lastError', { value: err ? { message: err.message || String(err) } : undefined, configurable: true }); } catch (e) { /* تجاهل */ } }
  // يدعم أسلوبي الـ callback والـ Promise كما في Chrome
  function api(fn) {
    return function () {
      var args = Array.prototype.slice.call(arguments);
      var cb = args.length && typeof args[args.length - 1] === 'function' ? args.pop() : null;
      var p = Promise.resolve().then(function () { return fn.apply(null, args); });
      if (!cb) return p;
      p.then(function (r) { try { cb(r); } catch (e) { console.error(e); } },
        function (err) { setLastError(err); try { cb(); } catch (e) { console.error(e); } finally { setLastError(null); } });
      return undefined;
    };
  }
  var mirrored = [];
  function def(obj, key, val) {
    if (obj === chrome) mirrored.push(key);
    try { obj[key] = val; if (obj[key] === val) return true; } catch (e) { /* جرّب defineProperty */ }
    try { Object.defineProperty(obj, key, { value: val, configurable: true, writable: true, enumerable: true }); return true; } catch (e) { console.warn('safar: تعذّر تعريف ' + key); return false; }
  }
  function blobToDataURL(blob) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(blob); });
  }
  async function urlToDataURL(u) {
    if (!u || /^data:/.test(u)) return u || '';
    try { return await blobToDataURL(await (await fetch(/^[a-z]+:/i.test(u) ? u : chrome.runtime.getURL(u))).blob()); } catch (e) { return ''; }
  }

  /* ───────── الأحداث ───────── */
  var evMap = {};
  function Ev(key, opt) {
    opt = opt || {};
    var self = this; self.l = []; self.key = key;
    self.addListener = function (fn, a, b) {
      if (typeof fn !== 'function') return;
      self.l.push(fn);
      if (opt.listen) rpc('listen', { key: key, filter: a, extra: b }).catch(function () {});
      if (!isSW) startPoll();
    };
    self.removeListener = function (fn) { self.l = self.l.filter(function (x) { return x !== fn; }); };
    self.hasListener = function (fn) { return self.l.indexOf(fn) >= 0; };
    self.hasListeners = function () { return self.l.length > 0; };
    self.dispatch = function () { var args = arguments; self.l.slice().forEach(function (f) { try { f.apply(null, args); } catch (e) { console.error(e); } }); };
    evMap[key] = self;
  }
  var polling = false;
  function startPoll() {
    if (polling) return; polling = true;
    (async function loop() {
      for (;;) {
        try {
          var evs = await rpc('poll', {});
          (evs || []).forEach(function (e) { var ev = evMap[e.k]; if (ev) ev.dispatch.apply(null, e.a || []); });
        } catch (err) { await new Promise(function (r) { setTimeout(r, 1500); }); }
      }
    })();
  }
  if (isSW) startPoll();   // الاتصال المفتوح يُبقي الخلفية حيّة ويستقبل الأحداث

  /* ───────── alarms ───────── */
  if (has('alarms')) try {
    var alarms = new Map(); var onAlarm = new Ev('alarms.onAlarm');
    var save = function () {
      var list = []; alarms.forEach(function (a) { list.push({ name: a.name, scheduledTime: a.scheduledTime, periodInMinutes: a.periodInMinutes }); });
      try { chrome.storage.local.set({ __safar_alarms: list }); } catch (e) { /* تجاهل */ }
    };
    var arm = function (a) {
      clearTimeout(a.t);
      a.t = setTimeout(function () {
        onAlarm.dispatch({ name: a.name, scheduledTime: a.scheduledTime, periodInMinutes: a.periodInMinutes });
        if (a.periodInMinutes) { a.scheduledTime = Date.now() + a.periodInMinutes * 60000; arm(a); } else alarms.delete(a.name);
        save();
      }, Math.max(0, a.scheduledTime - Date.now()));
    };
    var view = function (a) { return a.periodInMinutes ? { name: a.name, scheduledTime: a.scheduledTime, periodInMinutes: a.periodInMinutes } : { name: a.name, scheduledTime: a.scheduledTime }; };
    var A = {
      create: function (n, i) {
        var name = ''; if (typeof n === 'string') name = n; else i = n; i = i || {};
        var old = alarms.get(name); if (old) clearTimeout(old.t);
        var when = i.when || Date.now() + (i.delayInMinutes != null ? i.delayInMinutes : i.periodInMinutes || 0) * 60000;
        var a = { name: name, scheduledTime: when, periodInMinutes: i.periodInMinutes }; alarms.set(name, a); arm(a); save();
      },
      get: api(function (n) { var a = alarms.get(n === undefined ? '' : n); return a ? view(a) : undefined; }),
      getAll: api(function () { var r = []; alarms.forEach(function (a) { r.push(view(a)); }); return r; }),
      clear: api(function (n) { var a = alarms.get(n === undefined ? '' : n); if (!a) return false; clearTimeout(a.t); alarms.delete(a.name); save(); return true; }),
      clearAll: api(function () { alarms.forEach(function (a) { clearTimeout(a.t); }); alarms.clear(); save(); return true; }),
      onAlarm: onAlarm
    };
    var createApi = A.create; A.create = function () { var r = createApi.apply(null, arguments); return r; };
    def(chrome, 'alarms', A);
    try {
      chrome.storage.local.get('__safar_alarms', function (r) {
        ((r && r.__safar_alarms) || []).forEach(function (s) { if (!alarms.has(s.name)) { var a = { name: s.name, scheduledTime: s.scheduledTime, periodInMinutes: s.periodInMinutes }; alarms.set(a.name, a); arm(a); } });
      });
    } catch (e) { /* تجاهل */ }
  } catch (e) { console.warn('safar alarms', e); }

  /* ───────── contextMenus ───────── */
  if (has('contextMenus') || has('menus')) try {
    var autoId = 0; var clickHandlers = {};
    var onClicked = new Ev('contextMenus.onClicked');
    onClicked.addListener(function (info, tab) { var h = clickHandlers[info.menuItemId]; if (h) { try { h(info, tab); } catch (e) { console.error(e); } } });
    var CM = {
      create: function (props, cb) {
        props = Object.assign({}, props);
        if (props.id === undefined) props.id = 'safar_menu_' + (++autoId);
        if (typeof props.onclick === 'function') { clickHandlers[props.id] = props.onclick; delete props.onclick; }
        call('contextMenus.create', props).then(function () { if (cb) cb(); }, function (e) { setLastError(e); if (cb) cb(); setLastError(null); });
        return props.id;
      },
      update: api(function (id, props) { props = Object.assign({}, props); if (typeof props.onclick === 'function') { clickHandlers[id] = props.onclick; delete props.onclick; } return call('contextMenus.update', id, props); }),
      remove: api(function (id) { delete clickHandlers[id]; return call('contextMenus.remove', id); }),
      removeAll: api(function () { clickHandlers = {}; return call('contextMenus.removeAll'); }),
      onClicked: onClicked, ACTION_MENU_TOP_LEVEL_LIMIT: 6,
      ContextType: { ALL: 'all', PAGE: 'page', FRAME: 'frame', SELECTION: 'selection', LINK: 'link', EDITABLE: 'editable', IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio', LAUNCHER: 'launcher', BROWSER_ACTION: 'browser_action', PAGE_ACTION: 'page_action', ACTION: 'action' },
      ItemType: { NORMAL: 'normal', CHECKBOX: 'checkbox', RADIO: 'radio', SEPARATOR: 'separator' }
    };
    def(chrome, 'contextMenus', CM); def(chrome, 'menus', CM);
  } catch (e) { console.warn('safar contextMenus', e); }

  /* ───────── action / browserAction ───────── */
  try {
    var key = manifest.action ? 'action' : manifest.browser_action ? 'browserAction' : manifest.page_action ? 'pageAction' : '';
    if (key) {
      var P = {
        setBadgeText: api(function (o) { return call('action.set', 'badgeText', String(o.text == null ? '' : o.text), o.tabId); }),
        getBadgeText: api(function (o) { return call('action.get', 'badgeText', o && o.tabId); }),
        setBadgeBackgroundColor: api(function (o) { return call('action.set', 'badgeBg', o.color, o.tabId); }),
        getBadgeBackgroundColor: api(function (o) { return call('action.get', 'badgeBg', o && o.tabId); }),
        setBadgeTextColor: api(function (o) { return call('action.set', 'badgeFg', o.color, o.tabId); }),
        setTitle: api(function (o) { return call('action.set', 'title', o.title, o.tabId); }),
        getTitle: api(function (o) { return call('action.get', 'title', o && o.tabId); }),
        setPopup: api(function (o) { return call('action.set', 'popup', o.popup, o.tabId); }),
        getPopup: api(function (o) { return call('action.get', 'popup', o && o.tabId); }),
        setIcon: api(async function (o) {
          var data = '';
          if (o.imageData) {
            var im = o.imageData.width ? o.imageData : o.imageData[Object.keys(o.imageData).map(Number).sort(function (a, b) { return b - a; })[0]];
            var cv = new OffscreenCanvas(im.width, im.height); cv.getContext('2d').putImageData(im, 0, 0);
            data = await blobToDataURL(await cv.convertToBlob({ type: 'image/png' }));
          } else if (o.path) {
            var p = typeof o.path === 'string' ? o.path : o.path[Object.keys(o.path).map(Number).sort(function (a, b) { return b - a; })[0]];
            data = await urlToDataURL(p);
          }
          return call('action.set', 'icon', data, o.tabId);
        }),
        enable: api(function (t) { return call('action.set', 'enabled', true, t); }),
        disable: api(function (t) { return call('action.set', 'enabled', false, t); }),
        isEnabled: api(function (o) { return call('action.get', 'enabled', o && (o.tabId || o)); }),
        openPopup: api(function () { return call('action.openPopup'); }),
        setIconBadge: undefined,
        onClicked: new Ev(key + '.onClicked')
      };
      def(chrome, key, P);
    }
  } catch (e) { console.warn('safar action', e); }

  /* ───────── cookies ───────── */
  if (has('cookies')) try {
    var CK = {
      get: api(function (d) { return call('cookies.get', d); }),
      getAll: api(function (d) { return call('cookies.getAll', d || {}); }),
      set: api(function (d) { return call('cookies.set', d); }),
      remove: api(function (d) { return call('cookies.remove', d); }),
      getAllCookieStores: api(function () { return [{ id: '0', tabIds: [] }]; }),
      onChanged: new Ev('cookies.onChanged')
    };
    def(chrome, 'cookies', CK);
  } catch (e) { console.warn('safar cookies', e); }

  /* ───────── notifications ───────── */
  if (has('notifications')) try {
    var nid = 0;
    var NT = {
      create: api(async function (id, opts) {
        if (typeof id === 'object') { opts = id; id = ''; }
        id = id || 'safar_n_' + (++nid);
        opts = Object.assign({}, opts); opts.iconUrl = await urlToDataURL(opts.iconUrl);
        await call('notifications.create', id, opts); return id;
      }),
      update: api(function (id, o) { return call('notifications.create', id, o).then(function () { return true; }); }),
      clear: api(function (id) { return call('notifications.clear', id); }),
      getAll: api(function () { return call('notifications.getAll'); }),
      getPermissionLevel: api(function () { return 'granted'; }),
      onClicked: new Ev('notifications.onClicked'), onClosed: new Ev('notifications.onClosed'),
      onButtonClicked: new Ev('notifications.onButtonClicked'), onPermissionLevelChanged: new Ev('notifications.onPermissionLevelChanged')
    };
    def(chrome, 'notifications', NT);
  } catch (e) { console.warn('safar notifications', e); }

  /* ───────── downloads ───────── */
  if (has('downloads')) try {
    var DL = {
      download: api(function (o) { return call('downloads.download', o); }),
      search: api(function (q) { return call('downloads.search', q || {}); }),
      cancel: api(function (id) { return call('downloads.cancel', id); }),
      pause: api(function (id) { return call('downloads.pause', id); }),
      resume: api(function (id) { return call('downloads.resume', id); }),
      erase: api(function (q) { return call('downloads.erase', q || {}); }),
      show: function (id) { call('downloads.show', id).catch(function () {}); },
      showDefaultFolder: function () { call('downloads.showDefaultFolder').catch(function () {}); },
      open: function (id) { call('downloads.open', id).catch(function () {}); },
      removeFile: api(function () { return undefined; }),
      acceptDanger: api(function () { return undefined; }),
      setShelfEnabled: function () {}, setUiOptions: api(function () { return undefined; }),
      getFileIcon: api(function () { return ''; }),
      onCreated: new Ev('downloads.onCreated', { listen: true }), onChanged: new Ev('downloads.onChanged', { listen: true }),
      onErased: new Ev('downloads.onErased'), onDeterminingFilename: new Ev('downloads.onDeterminingFilename', { listen: true }),
      State: { IN_PROGRESS: 'in_progress', INTERRUPTED: 'interrupted', COMPLETE: 'complete' },
      DangerType: { FILE: 'file', URL: 'url', CONTENT: 'content', UNCOMMON: 'uncommon', HOST: 'host', UNWANTED: 'unwanted', SAFE: 'safe', ACCEPTED: 'accepted' }
    };
    // onDeterminingFilename(item, suggest): التنزيل ينتظر suggest من كل مستمع (أو return true للانتظار غير المتزامن)
    (function () {
      var ev = DL.onDeterminingFilename;
      ev.dispatch = function (item) {
        var ls = ev.l.slice(); if (!ls.length) return;
        var left = ls.length; var sent = false; var last = null;
        var fin = function () { if (sent) return; sent = true; call('downloads.suggest', item.id, last).catch(function () {}); };
        ls.forEach(function (f) {
          var called = false;
          var suggest = function (s) { if (called) return; called = true; if (s) last = s; if (--left <= 0) fin(); };
          var r; try { r = f(item, suggest); } catch (e) { console.error(e); }
          if (r !== true && !called) { called = true; if (--left <= 0) fin(); }
        });
      };
    })();
    def(chrome, 'downloads', DL);
  } catch (e) { console.warn('safar downloads', e); }

  /* ───────── windows ───────── */
  try {
    var winObj = function (populate) {
      var w = { id: 1, focused: true, top: 0, left: 0, width: 1280, height: 800, incognito: false, type: 'normal', state: 'normal', alwaysOnTop: false };
      return populate ? call('tabs.list').then(function (tabs) { w.tabs = tabs; return w; }) : Promise.resolve(w);
    };
    if (!chrome.windows) {
      def(chrome, 'windows', {
        WINDOW_ID_NONE: -1, WINDOW_ID_CURRENT: -2,
        getCurrent: api(function (o) { return winObj(o && o.populate); }), getLastFocused: api(function (o) { return winObj(o && o.populate); }),
        get: api(function (id, o) { return winObj(o && o.populate); }), getAll: api(function (o) { return winObj(o && o.populate).then(function (w) { return [w]; }); }),
        create: api(async function (o) { o = o || {}; var urls = [].concat(o.url || []); await call('windows.create', urls, o); return winObj(false); }),
        update: api(function () { return winObj(false); }), remove: api(function () { return undefined; }),
        onCreated: new Ev('windows.onCreated'), onRemoved: new Ev('windows.onRemoved'), onFocusChanged: new Ev('windows.onFocusChanged'), onBoundsChanged: new Ev('windows.onBoundsChanged'),
        WindowType: { NORMAL: 'normal', POPUP: 'popup', PANEL: 'panel', APP: 'app', DEVTOOLS: 'devtools' }, WindowState: { NORMAL: 'normal', MINIMIZED: 'minimized', MAXIMIZED: 'maximized', FULLSCREEN: 'fullscreen', LOCKED_FULLSCREEN: 'locked-fullscreen' }
      });
    }
  } catch (e) { console.warn('safar windows', e); }

  /* ───────── tabs: التبويب النشط الحقيقي + أحداث + إنشاء/تحديث/إغلاق ───────── */
  try {
    var nativeTabs = chrome.tabs;
    var fixActive = async function (list) {
      var active = await call('tabs.activeId');
      return (list || []).filter(function (t) { return !String(t.url || '').startsWith('chrome-extension://'); })
        .map(function (t) { fixTab(t); t.active = t.id === active; t.highlighted = t.active; return t; });
    };
    // Electron يعطي تبويبات المحتوى windowId=0 بينما نوافذ سفر عندنا رقمها 1:
    // نوحّدها في كل ما يصل للإضافة (sender.tab في الرسائل والمنافذ ونتائج tabs) — IDM يعتمد عليها
    var fixTab = function (t) { if (t && typeof t === 'object' && !(t.windowId > 0)) { try { t.windowId = 1; } catch (e) {} } return t; };
    var wrapEv = function (ev, fix) {
      if (!ev || !ev.addListener || ev.__safarFix) return ev;
      var map = new Map();
      return {
        __safarFix: true,
        addListener: function (f) { if (typeof f !== 'function' || map.has(f)) return; var w = function () { try { fix.apply(null, arguments); } catch (e) {} return f.apply(this, arguments); }; map.set(f, w); ev.addListener(w); },
        removeListener: function (f) { var w = map.get(f); if (w) { map.delete(f); ev.removeListener(w); } },
        hasListener: function (f) { return map.has(f); },
        hasListeners: function () { return map.size > 0; }
      };
    };
    var fixSender = function (m, s) { if (s && s.tab) fixTab(s.tab); };
    var fixPort = function (p) { if (p && p.sender && p.sender.tab) fixTab(p.sender.tab); };
    ['onMessage', 'onMessageExternal'].forEach(function (k) { try { var w = wrapEv(chrome.runtime[k], fixSender); if (w !== chrome.runtime[k]) def(chrome.runtime, k, w); } catch (e) {} });
    ['onConnect', 'onConnectExternal'].forEach(function (k) { try { var w = wrapEv(chrome.runtime[k], fixPort); if (w !== chrome.runtime[k]) def(chrome.runtime, k, w); } catch (e) {} });
    var over = {
      query: api(async function (info) {
        info = info || {};
        var rest = Object.assign({}, info); delete rest.active; delete rest.currentWindow; delete rest.lastFocusedWindow; delete rest.windowId;
        var list = await fixActive(await nativeTabs.query(rest));
        if (info.active === true) list = list.filter(function (t) { return t.active; });
        if (info.active === false) list = list.filter(function (t) { return !t.active; });
        return list;
      }),
      get: api(async function (id) { var t = await nativeTabs.get(id); return (await fixActive([t]))[0] || t; }),
      getCurrent: api(function () { return undefined; }),
      create: api(function (p) { return call('tabs.create', p || {}); }),
      update: api(function (id, p) { if (typeof id === 'object') { p = id; id = undefined; } return call('tabs.update', id, p || {}); }),
      remove: api(function (ids) { return call('tabs.remove', [].concat(ids)); }),
      reload: api(function (id) { return call('tabs.reload', id); }),
      goBack: api(function (id) { return call('tabs.nav', id, 'back'); }), goForward: api(function (id) { return call('tabs.nav', id, 'forward'); }),
      duplicate: api(function (id) { return call('tabs.duplicate', id); }),
      onCreated: new Ev('tabs.onCreated'), onUpdated: new Ev('tabs.onUpdated'), onActivated: new Ev('tabs.onActivated'),
      onRemoved: new Ev('tabs.onRemoved'), onReplaced: new Ev('tabs.onReplaced'), onHighlighted: new Ev('tabs.onHighlighted'),
      TAB_ID_NONE: -1, TAB_STRIP_AUTO: 0
    };
    var proxy = new Proxy(nativeTabs, { get: function (t, p) { if (p in over) return over[p]; var v = t[p]; return typeof v === 'function' ? v.bind(t) : v; }, has: function (t, p) { return p in over || p in t; } });
    def(chrome, 'tabs', proxy);
  } catch (e) { console.warn('safar tabs', e); }

  /* ───────── webNavigation ───────── */
  if (has('webNavigation')) try {
    def(chrome, 'webNavigation', {
      onBeforeNavigate: new Ev('webNavigation.onBeforeNavigate'), onCommitted: new Ev('webNavigation.onCommitted'),
      onDOMContentLoaded: new Ev('webNavigation.onDOMContentLoaded'), onCompleted: new Ev('webNavigation.onCompleted'),
      onErrorOccurred: new Ev('webNavigation.onErrorOccurred'), onHistoryStateUpdated: new Ev('webNavigation.onHistoryStateUpdated'),
      onReferenceFragmentUpdated: new Ev('webNavigation.onReferenceFragmentUpdated'), onCreatedNavigationTarget: new Ev('webNavigation.onCreatedNavigationTarget'),
      onTabReplaced: new Ev('webNavigation.onTabReplaced'),
      getFrame: api(function (d) { return call('webNavigation.getFrame', d); }), getAllFrames: api(function (d) { return call('webNavigation.getAllFrames', d); })
    });
  } catch (e) { console.warn('safar webNavigation', e); }

  /* ───────── webRequest (مراقبة فقط) ───────── */
  if (has('webRequest')) try {
    var wr = { handlerBehaviorChanged: api(function () { return undefined; }), MAX_HANDLER_BEHAVIOR_CHANGED_CALLS_PER_10_MINUTES: 20 };
    // الثوابت التي تقرؤها الإضافات عند بدئها (مثل IDM): غيابها يُسقط الإضافة كلها
    var up = function (arr) { var o = {}; arr.forEach(function (v) { o[v.toUpperCase().replace(/-/g, '_')] = v; }); return o; };
    wr.ResourceType = up(['main_frame', 'sub_frame', 'stylesheet', 'script', 'image', 'font', 'object', 'object_subrequest', 'xmlhttprequest', 'ping', 'csp_report', 'media', 'websocket', 'webbundle', 'webtransport', 'other']);
    wr.OnBeforeRequestOptions = up(['blocking', 'requestBody', 'extraHeaders']);
    wr.OnBeforeSendHeadersOptions = up(['requestHeaders', 'blocking', 'extraHeaders']);
    wr.OnSendHeadersOptions = up(['requestHeaders', 'extraHeaders']);
    wr.OnHeadersReceivedOptions = up(['blocking', 'responseHeaders', 'extraHeaders']);
    wr.OnAuthRequiredOptions = up(['responseHeaders', 'blocking', 'asyncBlocking', 'extraHeaders']);
    wr.OnResponseStartedOptions = up(['responseHeaders', 'extraHeaders']);
    wr.OnBeforeRedirectOptions = up(['responseHeaders', 'extraHeaders']);
    wr.OnCompletedOptions = up(['responseHeaders', 'extraHeaders']);
    wr.OnErrorOccurredOptions = up(['extraHeaders']);
    wr.IgnoredActionType = up(['redirect', 'request_headers', 'response_headers', 'auth_credentials']);
    ['onBeforeRequest', 'onBeforeSendHeaders', 'onSendHeaders', 'onHeadersReceived', 'onAuthRequired', 'onBeforeRedirect', 'onResponseStarted', 'onCompleted', 'onErrorOccurred'].forEach(function (n) { wr[n] = new Ev('webRequest.' + n, { listen: true }); });
    // onAuthRequired: يدعم asyncBlocking ورد {authCredentials} (يلزم لوكلاء VPN ذات كلمة مرور)
    (function () {
      var ev = wr.onAuthRequired;
      ev.dispatch = function (d) {
        var id = d && d.__authId; var done = false;
        var fin = function (r) { if (done) return; done = true; call('webRequest.authResponse', id, r || {}).catch(function () {}); };
        ev.l.slice().forEach(function (f) {
          try {
            var r = f(d, fin);
            if (r && typeof r.then === 'function') r.then(fin, function () {});
            else if (r && (r.authCredentials || r.cancel)) fin(r);
          } catch (e) { console.error(e); }
        });
        setTimeout(function () { fin({}); }, 7000);
      };
    })();
    def(chrome, 'webRequest', wr);
  } catch (e) { console.warn('safar webRequest', e); }

  /* ───────── declarativeNetRequest ───────── */
  if (has('declarativeNetRequest') || has('declarativeNetRequestWithHostAccess') || has('declarativeNetRequestFeedback')) try {
    var __dnr = {
      __safar: true,
      updateDynamicRules: api(function (o) { return call('dnr.update', 'dynamic', o || {}); }), getDynamicRules: api(function () { return call('dnr.get', 'dynamic'); }),
      updateSessionRules: api(function (o) { return call('dnr.update', 'session', o || {}); }), getSessionRules: api(function () { return call('dnr.get', 'session'); }),
      updateStaticRules: api(function (o) { return call('dnr.staticRules', o || {}); }), getDisabledRuleIds: api(function (o) { return call('dnr.disabledIds', o || {}); }),
      updateEnabledRulesets: api(function (o) { return call('dnr.rulesets', o || {}); }), getEnabledRulesets: api(function () { return call('dnr.enabledRulesets'); }),
      getAvailableStaticRuleCount: api(function () { return call('dnr.available'); }), getMatchedRules: api(function (f) { return call('dnr.matched', f || {}); }),
      setExtensionActionOptions: api(function (o) { return call('dnr.badge', !!(o && o.displayActionCountAsBadgeText)); }), isRegexSupported: api(function (o) { try { new RegExp(o.regex); return { isSupported: true }; } catch (e) { return { isSupported: false, reason: 'syntaxError' }; } }),
      testMatchOutcome: api(function (q, o) { return call('dnr.test', Object.assign({}, q || {})); }),
      onRuleMatchedDebug: new Ev('declarativeNetRequest.onRuleMatchedDebug'),
      MAX_NUMBER_OF_STATIC_RULESETS: 100, MAX_NUMBER_OF_ENABLED_STATIC_RULESETS: 50, MAX_NUMBER_OF_REGEX_RULES: 1000, MAX_NUMBER_OF_DISABLED_STATIC_RULES: 5000, MAX_NUMBER_OF_DYNAMIC_RULES: 30000, MAX_NUMBER_OF_UNSAFE_DYNAMIC_RULES: 5000, MAX_NUMBER_OF_SESSION_RULES: 5000, GUARANTEED_MINIMUM_STATIC_RULES: 30000,
      RuleActionType: { BLOCK: 'block', REDIRECT: 'redirect', ALLOW: 'allow', UPGRADE_SCHEME: 'upgradeScheme', MODIFY_HEADERS: 'modifyHeaders', ALLOW_ALL_REQUESTS: 'allowAllRequests' },
      ResourceType: { MAIN_FRAME: 'main_frame', SUB_FRAME: 'sub_frame', STYLESHEET: 'stylesheet', SCRIPT: 'script', IMAGE: 'image', FONT: 'font', OBJECT: 'object', XMLHTTPREQUEST: 'xmlhttprequest', PING: 'ping', CSP_REPORT: 'csp_report', MEDIA: 'media', WEBSOCKET: 'websocket', OTHER: 'other' },
      HeaderOperation: { APPEND: 'append', SET: 'set', REMOVE: 'remove' }, DomainType: { FIRST_PARTY: 'firstParty', THIRD_PARTY: 'thirdParty' },
      RequestMethod: { CONNECT: 'connect', DELETE: 'delete', GET: 'get', HEAD: 'head', OPTIONS: 'options', PATCH: 'patch', POST: 'post', PUT: 'put', OTHER: 'other' }
    };
    // تثبيت الواجهة: لا يستطيع Chromium إعادة استبدالها بنظام الحجب الأصلي
    def(chrome, 'declarativeNetRequest', __dnr);
    try { Object.defineProperty(chrome, 'declarativeNetRequest', { get: function () { return __dnr; }, set: function () {}, configurable: false, enumerable: true }); } catch (e0) { /* تجاهل */ }
    try { if (typeof browser !== 'undefined' && browser && browser !== chrome) Object.defineProperty(browser, 'declarativeNetRequest', { get: function () { return __dnr; }, set: function () {}, configurable: false, enumerable: true }); } catch (e1) {}
  } catch (e) { console.warn('safar dnr', e); }

  /* ───────── nativeMessaging ───────── */
  if (has('nativeMessaging')) try {
    var rt = chrome.runtime;
    var connectNative = function (name) {
      var id = 'np_' + Math.random().toString(36).slice(2, 10);
      var onMessage = new Ev('native.msg.' + id); var onDisconnect = new Ev('native.end.' + id);
      var port = {
        name: name, onMessage: onMessage, onDisconnect: onDisconnect,
        postMessage: function (m) { call('native.send', id, m).catch(function (e) { setLastError(e); onDisconnect.dispatch(port); setLastError(null); }); },
        disconnect: function () { call('native.close', id).catch(function () {}); }
      };
      call('native.connect', id, name).catch(function (e) { setLastError(e); onDisconnect.dispatch(port); setLastError(null); });
      startPoll();
      return port;
    };
    var sendNative = function (name, msg, cb) {
      var p = call('native.once', name, msg);
      if (cb) { p.then(function (r) { cb(r); }, function (e) { setLastError(e); cb(); setLastError(null); }); return undefined; }
      return p;
    };
    def(rt, 'connectNative', connectNative); def(rt, 'sendNativeMessage', sendNative);
  } catch (e) { console.warn('safar native', e); }


  /* ───────── bookmarks / history (مرتبطتان بمفضلة المتصفح وسجله) ───────── */
  if (has('bookmarks')) try {
    var B = {
      getTree: api(function () { return call('bookmarks.getTree'); }),
      get: api(function (ids) { return call('bookmarks.get', [].concat(ids)); }),
      getChildren: api(function (id) { return call('bookmarks.getChildren', id); }),
      getSubTree: api(function (id) { return call('bookmarks.getSubTree', id); }),
      getRecent: api(function (n) { return call('bookmarks.getRecent', n); }),
      search: api(function (q) { return call('bookmarks.search', q); }),
      create: api(function (o) { return call('bookmarks.create', o || {}); }),
      update: api(function (id, ch) { return call('bookmarks.update', id, ch || {}); }),
      move: api(function (id, d) { return call('bookmarks.move', id, d || {}); }),
      remove: api(function (id) { return call('bookmarks.remove', id); }), removeTree: api(function (id) { return call('bookmarks.remove', id); }),
      onCreated: new Ev('bookmarks.onCreated'), onRemoved: new Ev('bookmarks.onRemoved'), onChanged: new Ev('bookmarks.onChanged'),
      onMoved: new Ev('bookmarks.onMoved'), onChildrenReordered: new Ev('bookmarks.onChildrenReordered'), onImportBegan: new Ev('bookmarks.onImportBegan'), onImportEnded: new Ev('bookmarks.onImportEnded'),
      MAX_WRITE_OPERATIONS_PER_HOUR: 1000000, MAX_SUSTAINED_WRITE_OPERATIONS_PER_MINUTE: 1000000
    };
    def(chrome, 'bookmarks', B);
  } catch (e) { console.warn('safar bookmarks', e); }
  if (has('history')) try {
    def(chrome, 'history', {
      search: api(function (q) { return call('history.search', q || {}); }),
      getVisits: api(function (d) { return call('history.getVisits', d); }),
      addUrl: api(function (d) { return call('history.addUrl', d); }),
      deleteUrl: api(function (d) { return call('history.deleteUrl', d); }),
      deleteRange: api(function () { return undefined; }), deleteAll: api(function () { return call('history.deleteAll'); }),
      onVisited: new Ev('history.onVisited'), onVisitRemoved: new Ev('history.onVisitRemoved')
    });
  } catch (e) { console.warn('safar history', e); }

  /* ───────── واجهات صغيرة ───────── */
  try {
    ['onInstalled', 'onStartup'].forEach(function (n) { var key = 'runtime.' + n; if (!evMap[key]) def(chrome.runtime, n, new Ev(key)); });
    if (has('proxy')) def(chrome, 'proxy', { settings: { get: api(function () { return call('proxy.get'); }), set: api(function (d) { return call('proxy.set', d || {}); }), clear: api(function () { return call('proxy.clear'); }), onChange: new Ev('proxy.settings.onChange', { listen: true }) }, onProxyError: new Ev('proxy.onProxyError') });
    if (has('offscreen')) def(chrome, 'offscreen', { createDocument: api(function (p) { return call('offscreen.create', p || {}); }), closeDocument: api(function () { return call('offscreen.close'); }), hasDocument: api(function () { return call('offscreen.has'); }),
      Reason: { TESTING: 'TESTING', AUDIO_PLAYBACK: 'AUDIO_PLAYBACK', IFRAME_SCRIPTING: 'IFRAME_SCRIPTING', DOM_SCRAPING: 'DOM_SCRAPING', BLOBS: 'BLOBS', DOM_PARSER: 'DOM_PARSER', USER_MEDIA: 'USER_MEDIA', DISPLAY_MEDIA: 'DISPLAY_MEDIA', WEB_RTC: 'WEB_RTC', CLIPBOARD: 'CLIPBOARD', LOCAL_STORAGE: 'LOCAL_STORAGE', WORKERS: 'WORKERS', BATTERY_STATUS: 'BATTERY_STATUS', MATCH_MEDIA: 'MATCH_MEDIA', GEOLOCATION: 'GEOLOCATION' } });
    // chrome.extension: واجهات قديمة ما زالت إضافات كثيرة تستدعيها عند بدئها (مثل IDM)
    (function () {
      var old = chrome.extension; var ex = {};
      if (old) for (var k in old) { try { ex[k] = old[k]; } catch (e) {} }
      var put = function (k, v) { if (typeof ex[k] === 'undefined') ex[k] = v; };
      put('isAllowedIncognitoAccess', api(function () { return Promise.resolve(false); }));
      put('isAllowedFileSchemeAccess', api(function () { return Promise.resolve(false); }));
      put('getURL', function (p) { return chrome.runtime.getURL(p); });
      put('inIncognitoContext', false);
      put('lastError', undefined);
      put('setUpdateUrlData', function () {});
      put('getViews', function () { return isSW ? [] : [self]; });
      put('getBackgroundPage', function () { return null; });
      put('getExtensionTabs', function () { return []; });
      put('ViewType', { TAB: 'tab', POPUP: 'popup' });
      if (!old || typeof old.isAllowedIncognitoAccess !== 'function') def(chrome, 'extension', ex);
    })();
    // WebSocket إلى برنامج محلي (127.0.0.1): عبر نفق سفر كي يصل بمعرّف الإضافة في Chrome
    if (typeof g.WebSocket === 'function' && !g.WebSocket.__safar) {
      var WS0 = g.WebSocket;
      var tun = function (url) {
        try {
          var u = new URL(String(url), location.href);
          if (u.protocol === 'ws:' && /^(127\.\d+\.\d+\.\d+|0\.\d+\.\d+\.\d+|localhost|\[::1\])$/i.test(u.hostname) && String(u.port) !== String(PORT))
            return 'ws://127.0.0.1:' + PORT + '/__ws?s=' + SECRET + '&t=' + encodeURIComponent(u.href);
        } catch (e) {}
        return url;
      };
      var WS = function WebSocket(url, protocols) { return protocols === undefined ? new WS0(tun(url)) : new WS0(tun(url), protocols); };
      WS.prototype = WS0.prototype; WS.CONNECTING = 0; WS.OPEN = 1; WS.CLOSING = 2; WS.CLOSED = 3; WS.__safar = true;
      try { Object.defineProperty(WS, Symbol.hasInstance, { value: function (o) { return o instanceof WS0; } }); } catch (e) {}
      g.WebSocket = WS;
    }
    if (!chrome.runtime.getContexts) def(chrome.runtime, 'getContexts', api(function (f) { return call('runtime.getContexts', f || {}); }));
    if (has('tabCapture') && !isSW && navigator.mediaDevices && !navigator.mediaDevices.__safarGum) {
      var gum0 = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async function (c) {
        try {
          if (c && typeof c === 'object') {
            var fix = async function (k) {
              var m = c[k] && c[k].mandatory; var id = m && m.chromeMediaSourceId;
              if (typeof id === 'string' && id.indexOf('safar-tc:') === 0) {
                var real = await call('tabCapture.realId', Number(id.slice(9)), location.href);
                c = Object.assign({}, c); c[k] = Object.assign({}, c[k], { mandatory: Object.assign({}, m, { chromeMediaSourceId: real }) });
              }
            };
            await fix('audio'); await fix('video');
          }
        } catch (e) { return Promise.reject(e); }
        return gum0(c);
      };
      navigator.mediaDevices.__safarGum = true;
    }
    if (has('tabCapture') && !chrome.tabCapture) {
      var capId = function (o) { return call('tabCapture.getMediaStreamId', o || {}, location.href); };
      def(chrome, 'tabCapture', {
        getMediaStreamId: api(function (o) { return capId(o); }),
        capture: function (o, cb) {
          o = o || {};
          capId({}).then(function (id) {
            var c = {};
            if (o.audio) c.audio = { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: id } };
            if (o.video) c.video = { mandatory: Object.assign({ chromeMediaSource: 'tab', chromeMediaSourceId: id }, o.videoConstraints && o.videoConstraints.mandatory || {}) };
            return navigator.mediaDevices.getUserMedia(c);
          }).then(function (st) { if (cb) cb(st); }, function (err) { setLastError(err); try { if (cb) cb(null); } finally { setLastError(null); } });
        },
        getCapturedTabs: api(function () { return []; }),
        onStatusChanged: new Ev('tabCapture.onStatusChanged')
      });
    }
    if (has('sessions') && !chrome.sessions) def(chrome, 'sessions', { getRecentlyClosed: api(function () { return []; }), getDevices: api(function () { return []; }), restore: api(function () { throw new Error('Not supported'); }), onChanged: new Ev('sessions.onChanged'), MAX_SESSION_RESULTS: 25 });
    if (has('topSites') && !chrome.topSites) def(chrome, 'topSites', { get: api(function () { return call('history.search', { text: '', maxResults: 500 }).then(function (r) { var seen = {}, out = []; r.forEach(function (h) { try { var o = new URL(h.url).origin; if (!seen[o]) { seen[o] = 1; out.push({ url: h.url, title: h.title || o }); } } catch (e) {} }); return out.slice(0, 10); }); }) });
    if (has('tabGroups') && !chrome.tabGroups) def(chrome, 'tabGroups', { query: api(function () { return []; }), get: api(function () { throw new Error('No group with id'); }), update: api(function () { throw new Error('Not supported'); }), move: api(function () { throw new Error('Not supported'); }), onCreated: new Ev('tabGroups.onCreated'), onRemoved: new Ev('tabGroups.onRemoved'), onUpdated: new Ev('tabGroups.onUpdated'), onMoved: new Ev('tabGroups.onMoved'), TAB_GROUP_ID_NONE: -1 });
    if (has('search') && !chrome.search) def(chrome, 'search', { query: api(function (q) { return call('tabs.create', { url: 'https://duckduckgo.com/?q=' + encodeURIComponent((q && q.text) || ''), active: true }); }) });
    if (has('readingList') && !chrome.readingList) def(chrome, 'readingList', { query: api(function () { return []; }), addEntry: api(function () { return undefined; }), removeEntry: api(function () { return undefined; }), updateEntry: api(function () { return undefined; }), onEntryAdded: new Ev('readingList.onEntryAdded'), onEntryRemoved: new Ev('readingList.onEntryRemoved'), onEntryUpdated: new Ev('readingList.onEntryUpdated') });
    if (!chrome.idle) def(chrome, 'idle', { queryState: api(function () { return 'active'; }), setDetectionInterval: function () {}, onStateChanged: new Ev('idle.onStateChanged') });
    if (!chrome.commands) def(chrome, 'commands', { getAll: api(function () { return []; }), onCommand: new Ev('commands.onCommand') });
    if (has('sidePanel') && !chrome.sidePanel) def(chrome, 'sidePanel', { setOptions: api(function () { return undefined; }), setPanelBehavior: api(function () { return undefined; }), getOptions: api(function () { return {}; }), open: api(function () { throw new Error('Side panel is not supported'); }) });
    if (has('identity') && !chrome.identity) def(chrome, 'identity', { getRedirectURL: function (p) { return 'https://' + chrome.runtime.id + '.chromiumapp.org/' + (p || ''); }, launchWebAuthFlow: api(function () { throw new Error('Not supported'); }), getAuthToken: api(function () { throw new Error('Not supported'); }) });
  } catch (e) { console.warn('safar misc', e); }

  /* انسخ الواجهات إلى browser إن كان كائنًا منفصلًا عن chrome */
  try {
    var br = g.browser;
    if (br && typeof br === 'object' && br !== chrome) {
      mirrored.forEach(function (k) { try { if (br[k] !== chrome[k]) def(br, k, chrome[k]); } catch (e) {} });
      if (br.runtime && br.runtime !== chrome.runtime) ['connectNative', 'sendNativeMessage'].forEach(function (k) { try { if (chrome.runtime[k]) br.runtime[k] = chrome.runtime[k]; } catch (e) {} });
    }
  } catch (e) {}
})();
