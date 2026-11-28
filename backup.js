'use strict';
/* ملف النسخة الاحتياطية .safarbak: JSON مشفّر بـ AES-256-GCM بمفتاح مشتق من كلمة مرور النسخة (scrypt) */
const crypto = require('crypto');
const KDF = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const AAD = Buffer.from('safar-backup-v1');

function encrypt(obj, pass) {
  const salt = crypto.randomBytes(16); const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(pass), salt, 32, KDF);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(AAD);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({ app: 'safar-backup', v: 1, N: KDF.N, r: KDF.r, p: KDF.p, salt: salt.toString('base64'),
    iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
}

function decrypt(text, pass) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('format'); }
  if (!o || o.app !== 'safar-backup' || o.v !== 1 || !o.salt || !o.iv || !o.tag || !o.data) throw new Error('format');
  try {
    const key = crypto.scryptSync(String(pass), Buffer.from(o.salt, 'base64'), 32, { N: o.N, r: o.r, p: o.p, maxmem: KDF.maxmem });
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(o.iv, 'base64'));
    d.setAAD(AAD); d.setAuthTag(Buffer.from(o.tag, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(o.data, 'base64')), d.final()]).toString('utf8'));
  } catch { throw new Error('badpass'); }
}
module.exports = { encrypt, decrypt };
