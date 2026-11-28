// يدمج أيقونة المتصفح داخل Safar.exe بدون الحاجة إلى Wine أو rcedit
// الاستخدام: node scripts/patch-icon.js dist/win-unpacked/Safar.exe build/icon.ico
const fs = require('fs');
const ResEdit = require('resedit');
const [exePath, icoPath] = process.argv.slice(2);
const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath));
const res = ResEdit.NtExecutableResource.from(exe);
const icon = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const g = groups[0] || { id: 101, lang: 1033 };
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icon.icons.map((i) => i.data));
// اسم البرنامج في مدير المهام وشريط المهام (VersionInfo)
const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
const vi = vis[0] || ResEdit.Resource.VersionInfo.createEmpty();
vi.setFileVersion(1, 0, 0, 0, 1033);
vi.setProductVersion(1, 0, 0, 0, 1033);
const strs = { FileDescription: 'Safar', ProductName: 'Safar', InternalName: 'Safar', OriginalFilename: 'Safar.exe', CompanyName: 'Safar', LegalCopyright: 'Safar', FileVersion: '1.0.0', ProductVersion: '1.0.0' };
vi.setStringValues({ lang: 1033, codepage: 1200 }, strs);
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('icon embedded into', exePath, '| group', g.id, '| sizes', icon.icons.length);
