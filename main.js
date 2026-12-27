'use strict';
const { app, BrowserWindow, protocol, shell, ipcMain, Menu, session } = require('electron'), path = require('path'), fs = require('fs'), { Readable } = require('stream');
const ROOT = path.join(__dirname, 'app'), TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', cjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', wasm: 'application/wasm', mp3: 'audio/mpeg', woff2: 'font/woff2', woff: 'font/woff', png: 'image/png' };
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.commandLine.appendSwitch('enable-unsafe-swiftshader'); /* الأجهزة القديمة من غير كارت شاشة */
if (!app.requestSingleInstanceLock()) app.quit();
let win = null, upd = null, manual = false, ready = false, okClose = false, state = null; const tell = m => win && !win.isDestroyed() && win.webContents.send('update', m);

function create() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 980, minHeight: 640, show: false, backgroundColor: '#17191b', title: 'Taylor Media', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', additionalArguments: ['--tm-version=' + app.getVersion()] } });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://studio/')) e.preventDefault(); });
  /* القفل: البرنامج يسأل الأول عن الحفظ. لو الصفحة ما ردتش يقفل عادي */
  let ackT = null; ready = false; okClose = false; win.on('close', e => { if (okClose || !ready || win.webContents.isCrashed()) return; e.preventDefault(); if (win.isMinimized()) win.restore(); win.focus(); win.webContents.send('closing'); clearTimeout(ackT); ackT = setTimeout(() => { okClose = true; win?.destroy(); }, 10000); });
  ipcMain.on('close-ack', () => clearTimeout(ackT)); win.on('session-end', () => { okClose = true; }); win.webContents.on('render-process-gone', () => { ready = false; }); win.webContents.on('did-start-loading', () => { ready = false; });
  win.loadURL('app://studio/index.html');
}
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', async req => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname))); if (p !== ROOT && !p.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });
    let st; try { st = await fs.promises.stat(p); } catch { return new Response('', { status: 404 }); }
    return new Response(Readable.toWeb(fs.createReadStream(p)), { headers: { 'content-type': TYPES[path.extname(p).slice(1)] || 'application/octet-stream', 'content-length': String(st.size), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin', 'cache-control': 'no-cache' } });
  });
  const ok = new Set(['media', 'fullscreen', 'clipboard-sanitized-write', 'persistent-storage']); session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(ok.has(p) && wc.getURL().startsWith('app://studio/')));
  create(); updates();
});
ipcMain.on('hello', () => { ready = true; if (state) tell(state); }); ipcMain.on('close-ok', () => { okClose = true; win?.close(); }); ipcMain.on('quit', () => win?.close());
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on('window-all-closed', () => app.quit());

/* التحديث: ينزل في الخلفية، ويتركب لما المستخدم يضغط «حدث الآن» أو يقفل البرنامج */
function updates() {
  if (!app.isPackaged) return; try { upd = require('electron-updater').autoUpdater; } catch (e) { console.error(e); return; }
  upd.autoDownload = true; upd.autoInstallOnAppQuit = true; let got = null; const put = m => { state = m; tell(m); };
  upd.on('update-available', i => { if (!got) put({ s: 'available', v: i.version }); }); upd.on('download-progress', p => { if (!got) put({ s: 'progress', v: state?.v, p: p.percent }); }); upd.on('update-downloaded', i => { got = i.version; put({ s: 'ready', v: i.version, notes: i.releaseNotes || '' }); }); upd.on('update-not-available', () => { if (manual) tell({ s: 'none' }); manual = false; }); upd.on('error', e => { if (!got) { state = null; tell({ s: 'idle' }); } console.error('update', e?.message); if (manual) tell({ s: 'error' }); manual = false; });
  const check = () => upd.checkForUpdates().catch(() => { }); setTimeout(check, 1500); setInterval(check, 4 * 3600e3);
  ipcMain.on('check', () => { if (got) return tell(state); manual = true; check(); }); ipcMain.on('install', () => { if (got) { okClose = true; upd.quitAndInstall(true, true); } });
}
