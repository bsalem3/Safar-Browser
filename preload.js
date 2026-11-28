'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
const EVENTS = ['shortcut', 'open-url', 'open-url-bg', 'blocked', 'download', 'settings-changed', 'data-changed', 'downloads-changed', 'ext-changed', 'ext-tab-cmd', 'fullscreen-changed', 'paste-go', 'open-split', 'show-qr', 'toast', 'media-changed', 'media-open', 'open-ext-url', 'tab-audio', 'update-state'];

contextBridge.exposeInMainWorld('safar', {
  platform: process.platform,
  extWhenReady: () => inv('ext:whenReady'),
  getSettings: () => inv('settings:get'),
  setSettings: (p) => inv('settings:set', p),

  getBookmarks: () => inv('bm:get'),
  setBookmarks: (l) => inv('bm:set', l),
  exportBookmarks: () => inv('bm:export'),
  importBookmarks: () => inv('bm:import'),

  getHistory: () => inv('hist:get'),
  addHistory: (e) => inv('hist:add', e),
  removeHistory: (id) => inv('hist:remove', id),
  clearHistory: () => inv('hist:clear'),

  pwAvailable: () => inv('pw:available'),
  pwList: () => inv('pw:list'),
  pwGet: (id, purpose) => inv('pw:get', id, purpose),
  pwStatus: () => inv('pw:status'),
  pwUnlock: (o) => inv('pw:unlock', o),
  pwSetMaster: (o) => inv('pw:setMaster', o),
  pwLock: () => inv('pw:lock'),
  pwSave: (e) => inv('pw:save', e),
  pwDelete: (id) => inv('pw:delete', id),
  pwMatch: (host) => inv('pw:match', host),
  pwCheck: (o) => inv('pw:check', o),

  extList: () => inv('ext:list'),
  extAddFolder: (p) => inv('ext:addFolder', p),
  extInstall: (v) => inv('ext:installStore', v),
  extRemove: (k) => inv('ext:remove', k),
  extSetActive: (id) => inv('ext:setActive', id),
  extClick: (k) => inv('ext:click', k),
  spellList: () => inv('spell:list'),
  spellRemove: (w) => inv('spell:remove', w),
  spellClear: () => inv('spell:clear'),
  extDiag: (k) => inv('ext:diag', k),
  extPin: (k, pinned) => inv('ext:pin', { key: k, pinned }),
  extReorder: (keys, pin) => inv('ext:reorder', { keys, pin }),
  extPopup: (o) => inv('ext:popup', o),
  extOptions: (k) => inv('ext:options', k),
  extToggle: (k, enabled) => inv('ext:toggle', { key: k, enabled }),
  dlList: () => inv('dl:list'),
  gpuInfo: () => inv('app:gpuInfo'),
  relaunch: () => inv('app:relaunch'),
  quitApp: () => inv('app:quit'),
  startUrls: () => inv('app:startUrls'),
  defaultStatus: () => inv('default:status'),
  defaultMake: () => inv('default:make'),
  diagPage: (n) => inv('app:diag', n),
  mediaStatus: () => inv('media:status'),
  mediaList: (wcId, pageUrl) => inv('media:list', wcId, pageUrl),
  mediaScan: (wcId) => inv('media:scan', wcId),
  mediaProbe: (o) => inv('media:probe', o),
  mediaStart: (o) => inv('media:start', o),
  mediaCancel: (id) => inv('media:cancel', id),
  mediaUpdate: () => inv('media:update'),
  mediaVersion: () => inv('media:version'),
  dlOpen: (id) => inv('dl:open', id),
  dlShow: (id) => inv('dl:show', id),
  dlRemove: (id) => inv('dl:remove', id),
  idmDetect: () => inv('idm:detect'),
  idmBrowse: () => inv('idm:browse'),
  dlPause: (id) => inv('dl:pause', id),
  dlResume: (id) => inv('dl:resume', id),
  dlCancel: (id) => inv('dl:cancel', id),
  dlClear: () => inv('dl:clear'),

  backupInfo: () => inv('backup:info'),
  backupCreate: (o) => inv('backup:create', o),
  backupOpen: () => inv('backup:open'),
  backupInspect: (o) => inv('backup:inspect', o),
  backupRestore: (o) => inv('backup:restore', o),
  toggleFullscreen: () => inv('win:fullscreen'),
  setFullscreen: (on) => inv('win:setFullscreen', on),
  isFullscreen: () => inv('win:isFullscreen'),
  omniMenu: (o) => inv('omni:menu', o),

  favGet: () => inv('fav:get'),
  favSave: (o) => inv('fav:save', o),
  favEnsure: (o) => inv('fav:ensure', o),

  clearData: (o) => inv('data:clear', o),
  getSession: () => inv('session:get'),
  tabMem: (id) => inv('tab:mem', id),
  updateState: () => inv('update:state'),
  updateCheck: () => inv('update:check'),
  updateRestart: () => inv('update:restart'),
  saveSession: (u) => inv('session:save', u),
  allowHttp: (h) => inv('https:allow', h),
  newPrivateWindow: () => inv('win:private'),
  setOverlay: (o) => inv('win:overlay', o),
  version: () => inv('app:version'),

  on: (ch, fn) => {
    if (!EVENTS.includes(ch)) return () => {};
    const l = (_e, ...a) => fn(...a);
    ipcRenderer.on(ch, l);
    return () => ipcRenderer.removeListener(ch, l);
  }
});
