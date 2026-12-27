'use strict';
const { app, BrowserWindow, protocol, shell, ipcMain, Menu, session } = require('electron'), path = require('path'), fs = require('fs'), { Readable } = require('stream');
const ROOT = path.join(__dirname, 'app'), TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', cjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', wasm: 'application/wasm', mp3: 'audio/mpeg', woff2: 'font/woff2', woff: 'font/woff', png: 'image/png' };
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.commandLine.appendSwitch('enable-unsafe-swiftshader'); /* الأجهزة القديمة من غير كارت شاشة */
if (!app.requestSingleInstanceLock()) app.quit();
let win = null, upd = null, manual = false; const tell = m => win && !win.isDestroyed() && win.webContents.send('update', m);

function create() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 980, minHeight: 640, show: false, backgroundColor: '#17191b', title: 'Taylor Media', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', additionalArguments: ['--tm-version=' + app.getVersion()] } });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://studio/')) e.preventDefault(); });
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
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on('window-all-closed', () => app.quit());

/* التحديث: ينزل في الخلفية، ويتركب لما المستخدم يضغط «حدث الآن» أو يقفل البرنامج */
function updates() {
  if (!app.isPackaged) return; try { upd = require('electron-updater').autoUpdater; } catch (e) { console.error(e); return; }
  upd.autoDownload = true; upd.autoInstallOnAppQuit = true; let ready = null;
  upd.on('update-downloaded', i => { ready = i.version; tell({ s: 'ready', v: i.version }); }); upd.on('update-not-available', () => { if (manual) tell({ s: 'none' }); manual = false; }); upd.on('error', e => { console.error('update', e?.message); if (manual) tell({ s: 'error' }); manual = false; });
  const check = () => upd.checkForUpdates().catch(() => { }); setTimeout(check, 8000); setInterval(check, 4 * 3600e3);
  ipcMain.on('check', () => { if (ready) return tell({ s: 'ready', v: ready }); manual = true; check(); }); ipcMain.on('install', () => { if (ready) upd.quitAndInstall(true, true); });
}
