// يفتح الإصدار القديم المتثبت، يستنى التحديث، يضغط «حدث الآن»، ويتأكد إن البرنامج فتح بالإصدار الجديد
const { spawn, execSync } = require('child_process'), [exe, want] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
const die = m => { console.error('FAILED:', m); process.exit(1); }; setTimeout(() => die('timeout'), 1200000).unref();
const ver = () => execSync(`powershell -NoProfile -Command "(Get-Item '${exe}').VersionInfo.ProductVersion"`).toString().trim();
(async () => {
  console.log('installed', ver()); spawn(exe, ['--remote-debugging-port=9348'], { stdio: 'ignore', detached: true }).unref();
  let t; for (let i = 0; i < 90 && !t; i++) { await sleep(1000); try { t = (await (await fetch('http://127.0.0.1:9348/json')).json()).find(x => x.url.startsWith('app://studio')); } catch { } } if (!t) die('window did not open');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let n = 0; const q = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); q.get(m.id)?.(m.result?.result?.value); };
  const ev = x => new Promise(r => { q.set(++n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: x, returnByValue: true, userGesture: true } })); });
  let b = ''; for (let i = 0; i < 400 && !b; i++) { await sleep(1500); b = await ev(`$('#install')&&!$('#install').hidden?$('#install').textContent:''`); } if (!b) die('no update offered'); console.log('button:', b);
  await ev(`($('#updb')||$('#install')).click()`); for (let i = 0; i < 120; i++) { await sleep(2000); let v = ''; try { v = ver(); } catch { } if (v.startsWith(want)) { await sleep(8000); const run = execSync('tasklist /FI "IMAGENAME eq Taylor Media.exe"').toString().includes('Taylor Media.exe'); console.log('updated to', v, 'reopened', run); if (!run) die('did not reopen'); process.exit(0); } } die('still ' + ver());
})().catch(e => die(e.message));
