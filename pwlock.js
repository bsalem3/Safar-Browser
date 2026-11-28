'use strict';
/* كلمة المرور الرئيسية: تُخزَّن كبصمة scrypt مملّحة فقط، مع تأخير متزايد بعد المحاولات الفاشلة */
const crypto = require('crypto');
const KDF = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

function make(password) {
  const salt = crypto.randomBytes(16);
  return { salt: salt.toString('base64'), hash: crypto.scryptSync(String(password), salt, 32, KDF).toString('base64') };
}
function verify(password, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  try {
    const h = crypto.scryptSync(String(password), Buffer.from(rec.salt, 'base64'), 32, KDF);
    const want = Buffer.from(rec.hash, 'base64');
    return h.length === want.length && crypto.timingSafeEqual(h, want);
  } catch { return false; }
}

function limiter() {
  let fails = 0; let until = 0;
  return {
    wait() { return Math.max(0, Math.ceil((until - Date.now()) / 1000)); },
    fail() { fails++; if (fails >= 5) until = Date.now() + Math.min(300, 30 * 2 ** (fails - 5)) * 1000; },
    ok() { fails = 0; until = 0; }
  };
}
module.exports = { make, verify, limiter };
