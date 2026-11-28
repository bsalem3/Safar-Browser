'use strict';
/*
 * يعمل داخل كل صفحة ويب (الإطار الرئيسي فقط) في عالم معزول عن سكربتات الصفحة.
 * - يلتقط بيانات الدخول عند إرسال النموذج ويرسلها إلى واجهة المتصفح لسؤال المستخدم.
 * - يعبّئ الحقول فقط عندما يضغط المستخدم زر المفتاح في شريط العنوان.
 */
const { ipcRenderer, contextBridge, webFrame } = require('electron');

// يوحّد «هوية» المتصفح مع Chrome الحقيقي (أو Firefox على صفحة دخول Google عند اختيار الوضع البديل)
// ويُنفَّذ في عالم الصفحة نفسه قبل أي سكربت من الصفحة.
function spoofPersona() {
  try {
    const ua = navigator.userAgent;
    const def = (obj, prop, getter) => Object.defineProperty(obj, prop, { get: getter, configurable: true, enumerable: true });
    if (/Firefox\//.test(ua)) {
      def(Navigator.prototype, 'userAgentData', () => undefined);
      def(Navigator.prototype, 'vendor', () => '');
      def(Navigator.prototype, 'productSub', () => '20100101');
      def(Navigator.prototype, 'oscpu', () => (/Windows/.test(ua) ? 'Windows NT 10.0; Win64; x64' : /Mac/.test(ua) ? 'Intel Mac OS X 10.15' : 'Linux x86_64'));
      try { delete window.chrome; } catch (e) { /* تجاهل */ }
      return;
    }
    if (!/Chrome\//.test(ua)) return;
    const orig = navigator.userAgentData;
    if (orig) {
      // علامة الـ GREASE تُثبَّت على قيمة واحدة لتطابق ترويسة Sec-CH-UA المرسلة
      const addBrand = (list, full) => {
        const l = list.map((b) => ((b.brand === 'Chromium' || b.brand === 'Google Chrome')
          ? { brand: b.brand, version: b.version } : { brand: 'Not?A_Brand', version: full ? '99.0.0.0' : '99' }));
        if (l.some((b) => b.brand === 'Google Chrome')) return l;
        const c = l.find((b) => b.brand === 'Chromium');
        return l.concat([{ brand: 'Google Chrome', version: c ? c.version : '0' }]);
      };
      const brands = addBrand(orig.brands, false);
      const origHE = orig.getHighEntropyValues.bind(orig);
      const proxy = new Proxy(orig, {
        get(t, p) {
          if (p === 'brands') return brands;
          if (p === 'getHighEntropyValues') {
            return (hints) => origHE(hints).then((v) => {
              const r = Object.assign({}, v);
              if (r.brands) r.brands = brands;
              if (r.fullVersionList) r.fullVersionList = addBrand(r.fullVersionList, true);
              return r;
            });
          }
          if (p === 'toJSON') return () => ({ brands, mobile: t.mobile, platform: t.platform });
          const v = t[p];
          return typeof v === 'function' ? v.bind(t) : v;
        }
      });
      def(Navigator.prototype, 'userAgentData', () => proxy);
    }
    if (!window.chrome) window.chrome = {};
    const c = window.chrome;
    const t0 = Date.now() / 1000;
    if (!c.app) {
      c.app = { isInstalled: false, InstallState: { DISABLED: 'disabled', INSTALLED: 'installed', NOT_INSTALLED: 'not_installed' },
        RunningState: { CANNOT_RUN: 'cannot_run', READY_TO_RUN: 'ready_to_run', RUNNING: 'running' },
        getDetails() { return null; }, getIsInstalled() { return false; }, installState(cb) { if (cb) cb('not_installed'); }, runningState() { return 'cannot_run'; } };
    }
    if (!c.csi) c.csi = function csi() { return { startE: Math.round(t0 * 1000), onloadT: Date.now(), pageT: performance.now(), tran: 15 }; };
    if (!c.loadTimes) {
      c.loadTimes = function loadTimes() {
        return { requestTime: t0, startLoadTime: t0, commitLoadTime: t0, finishDocumentLoadTime: 0, finishLoadTime: 0, firstPaintTime: 0,
          firstPaintAfterLoadTime: 0, navigationType: 'Other', wasFetchedViaSpdy: true, wasNpnNegotiated: true, npnNegotiatedProtocol: 'h2',
          wasAlternateProtocolAvailable: false, connectionInfo: 'h2' };
      };
    }
  } catch (e) { /* تجاهل */ }
}
try { contextBridge.executeInMainWorld({ func: spoofPersona }); } catch (e) { /* إصدار قديم */ }

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const TEXTY = ['text', 'email', 'tel', 'url', 'search', ''];

function findUser(pwd) {
  const scope = pwd.form || document;
  let best = null;
  for (const i of scope.querySelectorAll('input')) {
    const type = (i.getAttribute('type') || 'text').toLowerCase();
    if (!TEXTY.includes(type) || i.disabled || !visible(i)) continue;
    if (i.compareDocumentPosition(pwd) & Node.DOCUMENT_POSITION_FOLLOWING) best = i;
  }
  return best;
}

function passwordFields() {
  return [...document.querySelectorAll('input[type="password"]')].filter(visible);
}

let last = 0;
function capture(ev) {
  if (ev && ev.isTrusted === false) return;
  const filled = passwordFields().filter((p) => p.value);
  if (!filled.length) return;
  const now = Date.now();
  if (now - last < 600) return;
  last = now;
  const pwd = filled[0];
  const user = findUser(pwd);
  ipcRenderer.sendToHost('safar:credentials', { username: user ? user.value : '', password: pwd.value });
}

const TOGGLE = /show|hide|reveal|eye|toggle|visib|إظهار|اظهار|إخفاء|اخفاء/i;
document.addEventListener('submit', capture, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') capture(e);
}, true);
document.addEventListener('click', (e) => {
  const b = e.target && e.target.closest && e.target.closest('button, input[type="submit"], [role="button"]');
  if (!b) return;
  const meta = [b.getAttribute('aria-label'), b.title, b.className && String(b.className)].join(' ');
  if (TOGGLE.test(meta)) return;
  if (b.type === 'submit' || (b.textContent || '').trim().length > 0) capture(e);
}, true);

// إبلاغ الواجهة بوجود نموذج دخول (لإظهار زر التعبئة)
let lastState = null;
function report() {
  const has = passwordFields().length > 0;
  if (has !== lastState) { lastState = has; ipcRenderer.sendToHost('safar:form-state', { password: has }); }
}
// مراقبة خفيفة: إضافة/حذف العناصر فقط (لا تغيّرات style/class التي تحدث مع كل إطار حركة في المواقع الثقيلة)،
// بحدٍّ أقصى مرة كل 700ms، وتتوقف حين تكون الصفحة مخفية. ظهور حقل مخفي يُلتقط عند النقر أو التركيز.
let tm = null;
const schedule = () => { if (tm) return; tm = setTimeout(() => { tm = null; report(); }, 700); };
const mo = new MutationObserver(schedule);
const watch = () => { if (document.documentElement && !document.hidden) mo.observe(document.documentElement, { childList: true, subtree: true }); };
window.addEventListener('DOMContentLoaded', () => { report(); watch(); });
window.addEventListener('load', report);
document.addEventListener('visibilitychange', () => { if (document.hidden) mo.disconnect(); else { watch(); schedule(); } });
document.addEventListener('focusin', (e) => { if (e.target && e.target.tagName === 'INPUT') schedule(); }, true);
document.addEventListener('click', schedule, true);

function setVal(el, v) {
  if (!el) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

ipcRenderer.on('safar:fill', (_e, { username, password }) => {
  const pwd = passwordFields()[0];
  if (!pwd) return;
  const user = findUser(pwd);
  if (user && username) setVal(user, username);
  setVal(pwd, password);
});



/* ───────────────────────── المصحح الإملائي ─────────────────────────
 * Chromium لا يدعم العربية، لذلك نرسم التسطير بأنفسنا: طبقة شفافة فوق حقول النص (textarea/input)
 * وواجهة CSS Highlight في العناصر القابلة للتحرير. الفحص نفسه يتم في العملية الرئيسية بقاموس محلي.
 */
(function spellcheck() {
  if (window.top !== window) return;   // الإطار الرئيسي فقط
  const WORD = /[\p{L}\p{M}\p{N}_][\p{L}\p{M}\p{N}_'’\-]*/gu;
  const cache = new Map();           // كلمة -> خاطئة؟
  let enabled = true; let cur = null; let ov = null; let timer = null; let hit = null; let busy = false;
  let styled = false;
  const ensureStyle = () => {
    if (styled) return; styled = true;
    try {
      webFrame.insertCSS('.__safar_spell{position:fixed!important;z-index:2147483646!important;pointer-events:none!important;overflow:hidden!important;margin:0!important;border:0!important;color:transparent!important;background:none!important;box-sizing:border-box!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}'
        + '.__safar_spell *{color:transparent!important;-webkit-text-fill-color:transparent!important;background:none!important}'
        + '.__safar_spell .m{text-decoration:underline wavy #e5484d!important;text-decoration-skip-ink:none!important;text-underline-offset:2px!important}'
        + '::highlight(safar-spell){text-decoration:underline wavy #e5484d;text-decoration-skip-ink:none}');
    } catch { /* تجاهل */ }
  };

  const okType = (el) => {
    if (!el || el.nodeType !== 1) return false;
    if (el.getAttribute('spellcheck') === 'false' || el.readOnly || el.disabled) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName === 'INPUT') return ['text', 'search', ''].includes((el.getAttribute('type') || '').toLowerCase());
    return !!el.isContentEditable && el.getAttribute('contenteditable') !== 'false';
  };
  const editHost = (n) => {
    let el = n && (n.nodeType === 1 ? n : n.parentElement);
    if (!el) return null;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return okType(el) ? el : null;
    if (!el.isContentEditable) return null;
    while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
    return okType(el) ? el : null;
  };

  const tokens = (text) => { const out = []; let m; WORD.lastIndex = 0; while ((m = WORD.exec(text))) out.push({ w: m[0], i: m.index }); return out; };
  async function resolve(words) {
    const need = [...new Set(words)].filter((w) => !cache.has(w));
    if (!need.length) return true;
    let r = null;
    try { r = await ipcRenderer.invoke('spell:check', need); } catch { return false; }
    if (r === null) { enabled = false; return false; }
    enabled = true;
    const bad = new Set(r);
    if (cache.size > 8000) cache.clear();
    for (const w of need) cache.set(w, bad.has(w));
    return true;
  }

  const clearAll = () => { if (ov) { ov.remove(); ov = null; } try { CSS.highlights.delete('safar-spell'); } catch { /* تجاهل */ } };

  // الكلمة التي يُكتب فيها الآن لا تُعلَّم قبل إتمامها
  function typingRange(el, text) {
    try {
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
        if (el.selectionStart !== el.selectionEnd) return null;
        const c = el.selectionStart; const prev = text[c - 1];
        return prev && /[\p{L}\p{M}'’\-]/u.test(prev) && (c >= text.length || !/[\p{L}\p{M}]/u.test(text[c])) ? c : null;
      }
    } catch { /* تجاهل */ }
    return null;
  }

  function renderInput(el) {
    const text = el.value || '';
    if (!text.trim()) { if (ov) ov.remove(); ov = null; return; }
    ensureStyle();
    const toks = tokens(text); const caret = typingRange(el, text);
    if (!ov) { ov = document.createElement('div'); ov.className = '__safar_spell'; ov.setAttribute('aria-hidden', 'true'); document.documentElement.appendChild(ov); }
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    const st = ov.style;
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textAlign', 'direction', 'textTransform', 'textIndent', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'unicodeBidi', 'writingMode', 'fontVariantLigatures', 'fontKerning', 'wordBreak', 'overflowWrap', 'textRendering']) st[p] = cs[p];
    const isTa = el.tagName === 'TEXTAREA';
    st.whiteSpace = isTa ? 'pre-wrap' : 'pre';
    st.left = (r.left + el.clientLeft) + 'px'; st.top = (r.top + el.clientTop) + 'px';
    st.width = el.clientWidth + 'px'; st.height = el.clientHeight + 'px';
    st.display = r.width && r.height ? (isTa ? 'block' : 'flex') : 'none';
    if (!isTa) st.alignItems = 'center';
    let html = ''; let last = 0;
    const esc = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    for (const t of toks) {
      html += esc(text.slice(last, t.i));
      const end = t.i + t.w.length;
      const isBad = cache.get(t.w) && caret !== end;
      html += isBad ? `<span class="m" data-i="${t.i}">${esc(t.w)}</span>` : esc(t.w);
      last = end;
    }
    html += esc(text.slice(last));
    ov.innerHTML = isTa ? html : `<div style="white-space:pre;min-width:100%">${html}</div>`;
    ov.scrollTop = el.scrollTop; ov.scrollLeft = el.scrollLeft;
    if (!isTa && ov.firstChild) { ov.firstChild.style.marginLeft = (-el.scrollLeft) + 'px'; ov.scrollLeft = 0; }
  }

  function renderEditable(root) {
    ensureStyle();
    const ranges = []; let n = 0;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = tw.nextNode()) && n < 30000) {
      const t = node.nodeValue; n += t.length;
      for (const tk of tokens(t)) {
        if (!cache.get(tk.w)) continue;
        const rg = new Range(); rg.setStart(node, tk.i); rg.setEnd(node, tk.i + tk.w.length);
        ranges.push(rg);
      }
    }
    try { CSS.highlights.set('safar-spell', new Highlight(...ranges)); } catch { /* تجاهل */ }
  }

  async function refresh() {
    timer = null;
    const el = cur; if (!el || !el.isConnected) return clearAll();
    if (busy) { schedule(200); return; }
    busy = true;
    try {
      let words = [];
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') words = tokens((el.value || '').slice(0, 20000)).map((t) => t.w);
      else { const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let nd; let n = 0; while ((nd = tw.nextNode()) && n < 30000) { n += nd.nodeValue.length; words.push(...tokens(nd.nodeValue).map((t) => t.w)); } }
      await resolve(words);
      if (!enabled) { clearAll(); return; }
      if (cur !== el) return;
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') renderInput(el); else renderEditable(el);
    } finally { busy = false; }
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(refresh, ms == null ? 250 : ms); }
  const reposition = () => { if (cur && ov && (cur.tagName === 'TEXTAREA' || cur.tagName === 'INPUT')) renderInput(cur); };

  document.addEventListener('focusin', (e) => {
    const el = editHost(e.target);
    if (el !== cur) clearAll();
    cur = el; if (cur) schedule(50);
  }, true);
  document.addEventListener('focusout', () => { setTimeout(() => { if (!editHost(document.activeElement)) { cur = null; clearAll(); } }, 100); }, true);
  document.addEventListener('input', (e) => { if (cur && (e.target === cur || cur.contains(e.target))) schedule(); }, true);
  document.addEventListener('scroll', (e) => { if (cur && ov) { if (e.target === cur) { ov.scrollTop = cur.scrollTop; reposition(); } else reposition(); } }, true);
  window.addEventListener('resize', reposition);
  document.addEventListener('keyup', (e) => { if (cur && /^(Arrow|Home|End|Page)/.test(e.key)) schedule(); }, true);
  ipcRenderer.on('spell:reset', () => { cache.clear(); enabled = true; if (cur) schedule(30); else clearAll(); });

  // النقر بالزر الأيمن: نحدد الكلمة الخاطئة تحت المؤشر ونبلّغ الرئيسية قبل بناء القائمة
  document.addEventListener('contextmenu', (e) => {
    hit = null;
    const el = editHost(e.target);
    if (!el || !enabled) { ipcRenderer.sendSync('spell:hit', null); return; }
    const x = e.clientX; const y = e.clientY;
    const inRect = (rects) => { for (const q of rects) if (x >= q.left - 1 && x <= q.right + 1 && y >= q.top - 1 && y <= q.bottom + 1) return true; return false; };
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      if (ov) for (const sp of ov.querySelectorAll('.m')) {
        if (inRect(sp.getClientRects())) { const i = Number(sp.dataset.i); hit = { el, start: i, end: i + sp.textContent.length, word: sp.textContent }; break; }
      }
    } else {
      let hs = null; try { hs = CSS.highlights.get('safar-spell'); } catch { /* تجاهل */ }
      if (hs) for (const rg of hs) if (inRect(rg.getClientRects())) { hit = { el, range: rg.cloneRange(), word: rg.toString() }; break; }
    }
    ipcRenderer.sendSync('spell:hit', hit ? hit.word : null);
  }, true);

  ipcRenderer.on('spell:replace', (_e, text) => {
    const h = hit; if (!h || !h.el.isConnected) return;
    try {
      h.el.focus();
      if (h.range) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(h.range); }
      else h.el.setSelectionRange(h.start, h.end);
      if (!document.execCommand('insertText', false, text) && !h.range) h.el.setRangeText(text, h.start, h.end, 'end');
    } catch { /* تجاهل */ }
    hit = null; schedule(30);
  });
})();

// توفير الذاكرة: لا يُعلَّق تبويب كتب فيه المستخدم شيئًا لم يُرسل بعد
if (window === window.top) {
  let dirty = false;
  document.addEventListener('input', (e) => {
    if (dirty || !e.isTrusted) return;
    const el = e.target;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) { dirty = true; ipcRenderer.sendToHost('safar:dirty'); }
  }, true);
}
