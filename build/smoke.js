// يفتح البرنامج المتثبت ويجرب: فيديو بصوت، توليد الكتابة، قص الخلفية، التصدير. أي فشل يوقف الإصدار
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os'), [exe, ver, ...extra] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
const child = spawn(exe, [...extra, '--remote-debugging-port=9347', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'tm-'))], { stdio: 'ignore' });
const die = m => { console.error('FAILED:', m); child.kill(); process.exit(1); }; setTimeout(() => die('timeout'), 540000).unref(); child.on('error', e => die(e.message));
(async () => {
  let t; for (let i = 0; i < 90 && !t; i++) { await sleep(1000); try { t = (await (await fetch('http://127.0.0.1:9347/json')).json()).find(x => x.url.startsWith('app://studio')); } catch { } } if (!t) die('window did not open');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }); let n = 0; const q = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); q.get(m.id)?.(m); q.delete(m.id); };
  const ev = async (x, name) => { const s = Date.now(), m = await new Promise(r => { q.set(++n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); }), r = m.result; if (m.error || r.exceptionDetails) die(name + ': ' + (m.error?.message || r.exceptionDetails.exception?.description || r.exceptionDetails.text)); console.log(name, JSON.stringify(r.result.value), ((Date.now() - s) / 1000).toFixed(1) + 's'); return r.result.value; };
  const wait = `const until=async(f,ms,w)=>{const e=Date.now()+ms;while(!f()){if(Date.now()>e)throw new Error('timeout '+w);await new Promise(r=>setTimeout(r,100))}};`;
  await ev(wait + `await until(()=>typeof hist!=='undefined'&&hist.length>0,60000,'start');`, 'start');
  const v = await ev(`return taylor.version`, 'version'); if (ver && v !== ver) die(`version ${v}, expected ${ver}`);
  await ev(`return {gl:!!document.createElement('canvas').getContext('webgl2'),threads:crossOriginIsolated,h264:(await VideoEncoder.isConfigSupported({codec:'avc1.640028',width:1080,height:1920,bitrate:8e6})).supported}`, 'support');
  const b64 = fs.readFileSync(path.join(__dirname, 'test.mp4')).toString('base64');
  const im = await ev(wait + `if($('#dlg').open)$('#dlg').close();start(newProject('test'));const b=Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0)),d=new DataTransfer();d.items.add(new File([b],'test.mp4',{type:'video/mp4'}));$('#file').files=d.files;$('#file').dispatchEvent(new Event('change',{bubbles:true}));await until(()=>mainClips().length===1&&!media.get(P.media[0]).pend,60000,'import');return {audio:!!media.get(P.media[0]).audio,lane:document.querySelectorAll('.c.sh').length}`, 'video with sound'); if (!im.audio || im.lane !== 1) die('video sound missing');
  const c = await ev(wait + `capL='ar-EG';setTab('talk');$('#tgo').click();await until(()=>job,5000,'job start');await until(()=>!job,240000,'speech');return caps().map(c=>c.text)`, 'speech to text'); if (!c.length) die('no captions');
  await ev(`await CUT.load();return 'ok'`, 'background removal');
  const x = await ev(`mainClips()[0].dur=3;commit();const o=await exportVideo({w:720,h:1280,fps:30,mbps:6,stop:()=>false,onp:()=>{}});return {size:o.blob.size,video:o.vc,audio:o.ac}`, 'export'); if (x.size < 20000 || x.video !== 'avc' || x.audio !== 'aac') die('bad export');
  console.log('ALL OK'); child.kill(); process.exit(0);
})().catch(e => die(e.message || 'connection lost'));
