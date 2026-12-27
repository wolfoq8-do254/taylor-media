// القفل والقوائم بماوس حقيقي: إلغاء، من غير حفظ، حفظ، وبعد كل مرة يفتح تاني ويتأكد من المشروع
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), [exe, ...extra] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)), PORT = 9349, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tmc-'));
let child; const die = m => { console.error('FAILED:', m); child?.kill('SIGKILL'); process.exit(1); }; setTimeout(() => die('timeout'), 300000).unref();
async function open() {
  let gone = false; child = spawn(exe, [...extra, '--remote-debugging-port=' + PORT, '--user-data-dir=' + dir], { stdio: 'ignore' }); child.on('exit', () => gone = true); child.on('error', e => die(e.message));
  let t; for (let i = 0; i < 90 && !t; i++) { await sleep(1000); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(x => x.url.startsWith('app://studio')); } catch { } } if (!t) die('window did not open');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let n = 0; const q = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); q.get(m.id)?.(m); q.delete(m.id); };
  const cmd = (method, params) => new Promise(r => { q.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), ev = async x => { const m = await cmd('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }), r = m.result; if (m.error || r.exceptionDetails) die(x.slice(0, 90) + ': ' + (r?.exceptionDetails?.exception?.description || m.error?.message)); return r.result.value; };
  const click = async s => { const p = await ev(`const e=${s};if(!e)return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`); if (!p) die('missing ' + s); const M = (type, o = {}) => cmd('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], ...o }); await M('mouseMoved'); await sleep(50); await M('mousePressed', { button: 'left', clickCount: 1 }); await sleep(50); await M('mouseReleased', { button: 'left', clickCount: 1 }); await sleep(350); };
  await ev(`while(!hist.length||!base||!($('#dlg').open))await new Promise(r=>setTimeout(r,100));$('#dlg').close();await new Promise(r=>setTimeout(r,300))`);
  return { ev, click, menu: async (i, name) => { await click(`$('#menu').children[${i}]`); await click(`[...document.querySelectorAll('#mpop button')].find(b=>b.querySelector('span').textContent===${JSON.stringify(name)})`); }, gone: async () => { for (let i = 0; i < 40 && !gone; i++) await sleep(250); return gone; } };
}
(async () => {
  let a = await open(); console.log('menus', await a.ev(`return [...$('#menu').children].map(b=>b.textContent).join(' ')`));
  await a.ev(`start(newProject('أول'));await new Promise(r=>setTimeout(r,400))`); await a.ev(`addMG('box');await new Promise(r=>setTimeout(r,700))`);
  await a.menu(0, 'حفظ'); if (await a.ev(`return unsaved()`)) die('save did not save');
  await a.ev(`addMG('burst');await new Promise(r=>setTimeout(r,700))`); if (!await a.ev(`return unsaved()`)) die('change not noticed');
  await a.menu(0, 'قفل البرنامج'); if (!await a.ev(`return $('#ask').open`)) die('did not ask'); await a.click(`$('#ask [data-v=x]')`); await sleep(1500); console.log('cancel keeps it open', await a.ev(`return P.clips.length`));
  await a.menu(0, 'قفل البرنامج'); await a.click(`$('#ask [data-v=no]')`); if (!await a.gone()) die('did not close');
  a = await open(); let r = await a.ev(`return [P.name,P.clips.length]`); console.log('without saving', JSON.stringify(r)); if (r[0] !== 'أول' || r[1] !== 1) die('not reverted');
  await a.ev(`addMG('burst');await new Promise(r=>setTimeout(r,700))`); await a.ev(`setTimeout(()=>taylor.quit(),50)`); await sleep(900); await a.ev(`$('#askn').value='تاني'`); await a.click(`$('#ask [data-v=yes]')`); if (!await a.gone()) die('did not close after save');
  a = await open(); r = await a.ev(`return [P.name,P.clips.length,unsaved()]`); console.log('saved', JSON.stringify(r)); if (r[0] !== 'تاني' || r[1] !== 2 || r[2]) die('not saved');
  await a.ev(`start(newProject('مؤقت'));await new Promise(r=>setTimeout(r,400));addMG('box');await new Promise(r=>setTimeout(r,700))`); await a.menu(0, 'قفل البرنامج'); await a.click(`$('#ask [data-v=no]')`); if (!await a.gone()) die('did not close');
  a = await open(); r = await a.ev(`return [P.name,(await DB.all('projects')).filter(p=>p.name==='مؤقت').length]`); console.log('new one dropped', JSON.stringify(r)); if (r[0] !== 'تاني' || r[1]) die('new project not dropped');
  await a.ev(`setTimeout(()=>taylor.quit(),50)`); if (!await a.gone()) die('asked with nothing to save'); console.log('CLOSE OK'); process.exit(0);
})().catch(e => die(e.message || 'connection lost'));
