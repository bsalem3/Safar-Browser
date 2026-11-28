'use strict';
/* الحماية من المواقع الخطرة: قوائم محلية تُحدَّث دوريًا (لا يُرسَل أي رابط تزوره إلى أي جهة)
   - التصيّد: phishing-filter (PhishTank + OpenPhish)
   - البرامج الضارة: urlhaus-filter (abuse.ch URLhaus، المواقع النشطة)
   المصدر: مشروع malware-filter (CC BY-SA 4.0)، مع عدة مرايا احتياطية */
const fs = require('fs');
const path = require('path');

const MIRRORS = ['https://malware-filter.gitlab.io/malware-filter/', 'https://curbengh.github.io/malware-filter/', 'https://malware-filter.pages.dev/'];
const LISTS = [
  { id: 'phish', file: 'phishing-filter-domains.txt' },
  { id: 'malware', file: 'urlhaus-filter-agh-online.txt' }
];
const MAX_AGE = 6 * 3600 * 1000;

// يقبل صيغ القوائم الشائعة: domain | 0.0.0.0 domain | ||domain^ | *.domain
const PLAIN = /^[A-Za-z0-9][A-Za-z0-9.-]*$/;
function parse(text) {
  const out = new Set();
  for (let line of String(text).split(/\r?\n/)) {
    line = line.trim();
    if (!line || line[0] === '#' || line[0] === '!' || line.startsWith('@@')) continue;
    if (PLAIN.test(line)) { if (line.includes('.')) out.add(line.toLowerCase()); continue; }   // الصيغة الأشيع: نطاق مجرد (أسرع بكثير)
    line = line.replace(/^(0\.0\.0\.0|127\.0\.0\.1)\s+/, '').replace(/^\|\|/, '').replace(/^\*\./, '');
    line = line.replace(/[\^$].*$/, '').replace(/\s.*$/, '').toLowerCase();
    if (!line || line.includes('/') || line === 'localhost' || line === '0.0.0.0') continue;
    if (!/^[a-z0-9._:[\]-]+$/.test(line) || !line.includes('.')) continue;
    out.add(line.replace(/\.$/, ''));
  }
  return out;
}

function create({ net, dir, onChange }) {
  const sets = {};
  const meta = { updated: {}, count: {} };
  let busy = null;
  const metaFile = path.join(dir, 'meta.json');
  try { Object.assign(meta, JSON.parse(fs.readFileSync(metaFile, 'utf8'))); } catch { /* أول تشغيل */ }

  function load() {
    for (const l of LISTS) {
      try { sets[l.id] = parse(fs.readFileSync(path.join(dir, l.file), 'utf8')); meta.count[l.id] = sets[l.id].size; } catch { sets[l.id] = sets[l.id] || new Set(); }
    }
  }

  async function fetchList(l) {
    for (const m of MIRRORS) {
      try {
        const r = await net.fetch(m + l.file, { headers: { 'User-Agent': 'Safar-SafeBrowsing' }, cache: 'no-store' });
        if (!r.ok) continue;
        const txt = await r.text();
        const set = parse(txt);
        if (set.size < 50) continue;   // ملف ناقص أو صفحة خطأ: لا نستبدل القائمة الحالية به
        return { txt, set };
      } catch { /* المرآة التالية */ }
    }
    return null;
  }

  function refresh(force) {
    if (busy) return busy;
    busy = (async () => {
      fs.mkdirSync(dir, { recursive: true });
      let changed = false;
      for (const l of LISTS) {
        if (!force && Date.now() - (meta.updated[l.id] || 0) < MAX_AGE && sets[l.id] && sets[l.id].size) continue;
        const got = await fetchList(l);
        if (!got) continue;
        fs.writeFileSync(path.join(dir, l.file), got.txt);
        sets[l.id] = got.set; meta.updated[l.id] = Date.now(); meta.count[l.id] = got.set.size; changed = true;
      }
      try { fs.writeFileSync(metaFile, JSON.stringify(meta)); } catch { /* تجاهل */ }
      if (changed && onChange) onChange();
      return status();
    })().finally(() => { busy = null; });
    return busy;
  }

  // يفحص الاسم ونطاقاته الأعلى (sub.bad.com ← bad.com)، دون الوصول إلى النطاق العلوي وحده (com)
  function check(host) {
    let h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!h) return null;
    for (;;) {
      if (sets.malware && sets.malware.has(h)) return 'malware';
      if (sets.phish && sets.phish.has(h)) return 'phish';
      const i = h.indexOf('.');
      if (i < 0) return null;
      h = h.slice(i + 1);
      if (!h.includes('.')) return null;
    }
  }

  function status() {
    const upd = Object.values(meta.updated).filter(Boolean);
    return { count: (sets.phish ? sets.phish.size : 0) + (sets.malware ? sets.malware.size : 0), updated: upd.length ? Math.min(...upd) : 0 };
  }

  load();
  return { check, refresh, status, load };
}

module.exports = { create, parse };
