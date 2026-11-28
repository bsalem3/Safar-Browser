'use strict';
// المصحح الإملائي: عربي (قاموس Ayaspell مع معالجة البادئات واللواحق) + لغات لاتينية عبر Hunspell (nspell).
// يعمل بالكامل محليًا، ولا يُرسل شيء إلى أي خادم.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'dict');
const LATIN = ['en', 'fr', 'es', 'de'];
const engines = new Map();
let arSet = null;

function loadAr() {
  if (arSet) return arSet;
  arSet = new Set(fs.readFileSync(path.join(DIR, 'ar.txt'), 'utf8').split('\n'));
  return arSet;
}
function latin(lang) {
  if (engines.has(lang)) return engines.get(lang);
  let e = null;
  try {
    const nspell = require('nspell');
    e = nspell(fs.readFileSync(path.join(DIR, lang + '.aff')), fs.readFileSync(path.join(DIR, lang + '.dic')));
  } catch { e = null; }
  engines.set(lang, e);
  return e;
}

/* ───── العربية ───── */
const DIAC = /[ً-ْٰـ]/g;
const CONJ = ['', 'و', 'ف'];
const PREP = ['', 'ب', 'ك', 'ل', 'س'];
const PREFIXES = (() => {
  const out = new Set(['']);
  for (const c of CONJ) for (const p of PREP) for (const a of ['', 'ال']) out.add(c + p + a);
  for (const c of CONJ) { out.add(c + 'لل'); }
  for (const c of CONJ) for (const v of ['ي', 'ت', 'ن', 'أ', 'ا', 'سي', 'ست', 'سن', 'سأ']) out.add(c + v);
  return [...out];
})();
const SUF1 = ['', 'ة', 'ات', 'ان', 'ين', 'ون', 'ا', 'وا', 'ن', 'ت', 'تم', 'تن', 'تما', 'ية', 'ي', 'تان', 'تين', 'ني', 'نا', 'ما', 'و'];
const SUF2 = ['', 'ه', 'ها', 'هم', 'هن', 'هما', 'ك', 'كم', 'كن', 'كما', 'ي', 'نا', 'ني', 'ون', 'ين'];
const arCache = new Map();

function arStems(w) {
  const out = [];
  for (const p of PREFIXES) {
    if (p && !w.startsWith(p)) continue;
    const r1 = w.slice(p.length);
    if (r1.length < 2) continue;
    const defin = /(^|[^ا])ال$|لل$/.test(p) || p.endsWith('ال') || p.endsWith('لل');   // «ال» لا تجتمع مع ضمير متصل
    for (const s2 of SUF2) {
      if (s2 && (defin && /^(ه|ها|هم|هن|هما|ك|كم|كن|كما|ي|نا|ني)$/.test(s2))) continue;
      if (s2 && !r1.endsWith(s2)) continue;
      const r2 = s2 ? r1.slice(0, -s2.length) : r1;
      if (r2.length < 2) continue;
      for (const s1 of SUF1) {
        if (s1 && !r2.endsWith(s1)) continue;
        const r3 = s1 ? r2.slice(0, -s1.length) : r2;
        if (r3.length < 2) continue;
        out.push([p, r3, s1 + s2]);
      }
    }
  }
  return out;
}
function arForms(stem) {
  const f = [stem];
  if (/ت$/.test(stem)) f.push(stem.slice(0, -1) + 'ة');
  f.push(stem + 'ة', stem + 'ى', stem + 'ي', stem + 'ا', stem + 'و');
  if (/[ئؤ]$/.test(stem)) f.push(stem.slice(0, -1) + 'ء');
  if (/ى$/.test(stem)) f.push(stem.slice(0, -1) + 'ي');
  if (/ي$/.test(stem)) f.push(stem.slice(0, -1) + 'ى');
  return f;
}
function arOk(raw) {
  const w = raw.replace(DIAC, '');
  if (w.length <= 1) return true;
  if (arCache.has(w)) return arCache.get(w);
  const set = loadAr();
  let ok = set.has(w);
  if (!ok) {
    for (const [, stem] of arStems(w)) {
      if (arForms(stem).some((x) => set.has(x))) { ok = true; break; }
    }
  }
  if (arCache.size > 20000) arCache.clear();
  arCache.set(w, ok);
  return ok;
}
const AR_LETTERS = 'ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي';
function edits1(w) {
  const out = new Set();
  for (let i = 0; i <= w.length; i++) {
    if (i < w.length) out.add(w.slice(0, i) + w.slice(i + 1));
    if (i < w.length - 1) out.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
    for (const c of AR_LETTERS) {
      if (i < w.length) out.add(w.slice(0, i) + c + w.slice(i + 1));
      out.add(w.slice(0, i) + c + w.slice(i));
    }
  }
  return out;
}
function arSuggest(raw) {
  const w = raw.replace(DIAC, ''); const set = loadAr(); const res = []; const seen = new Set();
  const add = (s) => { if (!seen.has(s) && s !== w) { seen.add(s); res.push(s); } };
  const t0 = Date.now();
  // تصحيحات شائعة أولًا: ه↔ة، ى↔ي، همزات الألف
  const quick = [w.replace(/ه$/, 'ة'), w.replace(/ة$/, 'ه'), w.replace(/ى$/, 'ي'), w.replace(/ي$/, 'ى'), w.replace(/[أإآ]/g, 'ا'), w.replace(/ا/, 'أ'), w.replace(/ا/, 'إ')];
  for (const q of quick) if (q !== w && arOk(q)) add(q);
  const splits = arStems(w).sort((a, b) => (a[0].length + a[2].length) - (b[0].length + b[2].length)).slice(0, 12);
  for (const [p, stem, suf] of splits) {
    if (res.length >= 6 || Date.now() - t0 > 150) break;
    if (stem.length < 3) continue;
    for (const e of edits1(stem)) if (set.has(e)) add(p + e + suf);
    // أخطاء ه/ة قبل اللواحق
    if (suf && /ت$/.test(stem) === false && set.has(stem + 'ة')) add(p + stem + 'ة' + suf);
  }
  return res.slice(0, 5);
}

/* ───── القاموس الخاص ───── */
let userWords = new Set(); let userFile = '';
const normUser = (w) => String(w).replace(DIAC, '').toLowerCase();
function initUser(file) {
  userFile = file;
  try { userWords = new Set(JSON.parse(fs.readFileSync(file, 'utf8')).map(normUser)); } catch { userWords = new Set(); }
}
const saveUser = () => { try { fs.writeFileSync(userFile, JSON.stringify([...userWords].sort())); } catch { /* تجاهل */ } };
const userList = () => [...userWords].sort();
function addWord(w) { userWords.add(normUser(w)); arCache.clear(); saveUser(); }
function removeWord(w) { userWords.delete(normUser(w)); saveUser(); }
function clearWords() { userWords.clear(); saveUser(); }

/* ───── الفحص ───── */
const RE_AR = /[ء-ي]/;
const RE_LAT = /[A-Za-zÀ-ɏ]/;
function isMisspelled(word, langs) {
  let w = String(word).replace(/[’‘]/g, "'").replace(/^['\-]+|['\-]+$/g, '');
  if (w.length < 2) return false;
  if (/[0-9_@/\\.]/.test(w)) return false;
  if (userWords.has(normUser(w))) return false;
  if (RE_AR.test(w)) {
    if (!langs.includes('ar') || /[A-Za-z]/.test(w)) return false;
    return !arOk(w);
  }
  if (RE_LAT.test(w)) {
    const act = langs.filter((l) => LATIN.includes(l));
    if (!act.length) return false;
    if (w.length > 1 && w === w.toUpperCase()) return false;   // اختصارات مثل HTML
    for (const l of act) {
      const e = latin(l);
      if (!e) return false;
      if (e.correct(w) || e.correct(w.toLowerCase())) return false;
    }
    return true;
  }
  return false;
}
function check(words, langs) { return words.filter((w) => isMisspelled(w, langs)); }
function suggest(word, langs) {
  const w = String(word);
  if (RE_AR.test(w)) return langs.includes('ar') ? arSuggest(w) : [];
  const out = [];
  for (const l of langs.filter((x) => LATIN.includes(x))) {
    const e = latin(l);
    if (e) for (const s of e.suggest(w)) if (!out.includes(s)) out.push(s);
  }
  return out.slice(0, 6);
}

module.exports = { initUser, check, suggest, addWord, removeWord, clearWords, userList, LATIN };
