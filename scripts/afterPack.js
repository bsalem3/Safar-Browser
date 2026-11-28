// يحذف ملفات اللغات غير المستخدمة من Chromium (يبقي العربية والإنجليزية) لتصغير الحجم
const fs = require('fs');
const path = require('path');
exports.default = async function afterPack(ctx) {
  const dir = path.join(ctx.appOutDir, 'locales');
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    if (!['en-US.pak', 'ar.pak'].includes(f)) fs.rmSync(path.join(dir, f), { force: true });
  }
};
