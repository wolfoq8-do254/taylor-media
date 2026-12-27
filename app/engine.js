'use strict';
/* المحرك: المشروع، الملفات، الرسم، الصوت، التحليل، التصدير */
const MB = window.Mediabunny;
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const copy = o => JSON.parse(JSON.stringify(o));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const RATIOS = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };
const media = new Map();
let P = null;

function newProject(name = 'مشروع جديد') {
  return { id: uid(), name, ratio: '9:16', bg: '#000000', beats: [], media: [], clips: [], tracks: [
    { id: 'txt', kind: 'over', name: 'نصوص' }, { id: 'ov', kind: 'over', name: 'طبقة' },
    { id: 'main', kind: 'main', name: 'الفيديو' },
    { id: 'a1', kind: 'audio', name: 'صوت ١' }, { id: 'a2', kind: 'audio', name: 'صوت ٢' }] };
}
function newClip(kind, o = {}) {
  return Object.assign({ id: uid(), kind, track: 'main', start: 0, dur: 3, in: 0, speed: 1, pitch: true, vol: 1, fi: 0, fo: 0,
    x: 0, y: 0, s: 1, r: 0, o: 1, fit: 'cover', flip: false, rad: 0, bgb: false, adj: {}, an: { i: 'none', o: 'none', d: .4 },
    tr: { t: 'none', d: .5 }, kf: [] }, o);
}
const newText = (text, o = {}) => newClip('text', Object.assign({ track: 'txt', text, font: 'Cairo', w: 800, size: 90, color: '#ffffff', hi: '#ffd84d',
  sw: 0, sc: '#000000', bg: '', bgo: 1, pad: 28, br: 18, sh: .5, al: 'center', maxw: .86, ta: 'none' }, o));

/* ---------- تخزين ---------- */
const DB = {
  p: null,
  open() { return this.p ??= new Promise((ok, no) => { const r = indexedDB.open('mina-studio', 1);
    r.onupgradeneeded = () => { for (const s of ['media', 'projects', 'kv']) r.result.createObjectStore(s); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async run(store, mode, f) { const db = await this.open(); return new Promise((ok, no) => { const tx = db.transaction(store, mode), r = f(tx.objectStore(store));
    tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => no(tx.error); }); },
  put(s, k, v) { return this.run(s, 'readwrite', o => o.put(v, k)); }, get(s, k) { return this.run(s, 'readonly', o => o.get(k)); },
  all(s) { return this.run(s, 'readonly', o => o.getAll()); }, del(s, k) { return this.run(s, 'readwrite', o => o.delete(k)); },
};

/* ---------- استيراد الملفات ---------- */
const kindOf = f => /^(video|audio|image)\//.exec(f.type)?.[1] || (/\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name) ? 'video' : /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(f.name) ? 'audio' : /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name) ? 'image' : null);
const once = (el, ev, ms = 20000) => new Promise((ok, no) => { setTimeout(() => no(new Error('تعذر فتح الملف')), ms); el.addEventListener(ev, ok, { once: true }); el.addEventListener('error', () => no(new Error('تعذر فتح الملف')), { once: true }); });
async function loadMedia(file, { id = uid(), name = file.name, onThumb, onAudio = window.onMediaAudio, waitAudio = false } = {}) {
  const type = kindOf(file); if (!type) throw new Error('نوع الملف غير مدعوم');
  const m = { id, name, type, blob: file, url: URL.createObjectURL(file), w: 0, h: 0, dur: 0, thumbs: [], audio: null };
  if (type === 'image') {
    m.img = new Image(); m.img.src = m.url; await m.img.decode();
    m.w = m.img.naturalWidth || 1000; m.h = m.img.naturalHeight || 1000; m.dur = 4;
    const c = mk(90 * m.w / m.h, 90); c.getContext('2d').drawImage(m.img, 0, 0, c.width, c.height); m.thumbs = [{ t: 0, c }];
  } else {
    let input = null, vt = null, ats = [];
    try { input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS });
      vt = type === 'video' ? await input.getPrimaryVideoTrack() : null; ats = await input.getAudioTracks().catch(() => []);
      m.dur = await input.computeDuration();
      if (vt) { m.w = vt.displayWidth; m.h = vt.displayHeight; m.vc = vt.codec || vt.internalCodecId || ''; if (await vt.canDecode().catch(() => false)) m.vt = vt; }
    } catch (e) { console.warn('container', e); m.cerr = String(e?.message || e).slice(0, 80); }
    if (type === 'video' && !m.vt) { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = m.url; await once(v, 'loadeddata').catch(() => { }); if (!v.videoWidth) { v.removeAttribute('src'); throw new Error(/hevc|hvc1|hev1/i.test(m.vc) ? 'الفيديو بصيغة HEVC والجهاز ما بيفتحهاش. من الآيفون: الإعدادات، الكاميرا، التنسيقات، الأكثر توافقا. أو حوله MP4 (H.264)' : 'صيغة الفيديو دي ما بتفتحش هنا. حوله MP4 (H.264)'); }
      m.w = v.videoWidth; m.h = v.videoHeight; m.dur = m.dur || v.duration; }
    const getAudio = async () => { try { m.audio = await decodeAudio(file, ats, type, m); } catch (e) { console.warn('audio', e); m.aerr = ats[0]?.codec || ats[0]?.internalCodecId || 'غير معروف'; } };
    m.hasA = ats.length > 0;
    if (type === 'audio') { await getAudio(); if (!m.audio) throw new Error('تعذر قراءة الصوت'); m.dur = m.audio.duration; }
    else { m.pend = true; m.sound = getAudio().then(() => { m.pend = false; m.env = m.peaks = null; onAudio?.(m); }); if (waitAudio) await m.sound; }
    if (type === 'video') m.ready = makeThumbs(m, onThumb).catch(e => console.warn('thumbs', e));
  }
  media.set(id, m); return m;
}
/* نسأل مشغل المتصفح نفسه: الملف فيه صوت ولا لأ. بعض الموبايلات بتكتب الملف بشكل ما يفهموش قارئ الملفات */
async function hasSound(m) {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = m.url;
  try { await once(v, 'loadeddata', 10000); if (v.captureStream?.().getAudioTracks().length) return true; await v.play().catch(() => { }); for (let i = 0; i < 12; i++) { if (v.webkitAudioDecodedByteCount > 0 || v.mozHasAudio) return true; await new Promise(r => setTimeout(r, 100)); } return false; } catch { return false; } finally { v.pause(); v.removeAttribute('src'); v.load(); }
}
async function decodeAudio(file, tracks, type, m) {
  const viaBrowser = async () => { if (file.size > 1.5e9) throw new Error('big'); const c = new OfflineAudioContext(2, 1, 48000); return stereo(await c.decodeAudioData(await file.arrayBuffer())); };
  if (type === 'audio') { try { return await viaBrowser(); } catch { } }
  if (!tracks.length) { if (type !== 'video') return viaBrowser(); if (!await hasSound(m)) return null; m.hasA = true; window.onMediaAudio?.(m, 1); return viaBrowser(); }
  let err = null; for (const track of tracks) { /* الآيفون الجديد يحط مسارين: نجرب لين نلاقي اللي يشتغل */ try { if (!(await track.canDecode())) continue; const b = await readTrack(track); if (b) return b; } catch (e) { err = e; console.warn('track', e); } }
  try { return await viaBrowser(); } catch (e) { throw err || e; }
}
const withLimit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };
async function readTrack(track) {
  const dur = await track.computeDuration(), it = new MB.AudioBufferSink(track).buffers(); let out = null, sr = 0, n = 0;
  try { for (;;) { const { done, value } = await withLimit(it.next(), 12000); if (done) break; const b = value.buffer; if (!out) { sr = b.sampleRate; /* المعدل الحقيقي بعد الفك، مش المكتوب في الملف */ out = new AudioBuffer({ length: Math.ceil(dur * sr) + 1, sampleRate: sr, numberOfChannels: b.numberOfChannels > 1 ? 2 : 1 }); }
      const at = Math.round(value.timestamp * sr), d = mixDown(b, out.numberOfChannels); for (let c = 0; c < out.numberOfChannels; c++) { let x = d[c], a = at; if (a < 0) { x = x.subarray(-a); a = 0; } if (a < out.length && x.length) out.copyToChannel(x.subarray(0, out.length - a), c, a); } n++; } } finally { it.return?.().catch?.(() => { }); }
  return n ? out : null;
}
function mixDown(b, ch) { const N = b.numberOfChannels, g = i => b.getChannelData(Math.min(i, N - 1)); if (N <= 2) return ch === 2 ? [g(0), g(1)] : [g(0)]; const L = Float32Array.from(g(0)), R = Float32Array.from(g(1)), add = (o, x, k) => { for (let i = 0; i < o.length; i++) o[i] += x[i] * k; }; if (N === 4) { add(L, g(2), .7); add(R, g(3), .7); } else { add(L, g(2), .75); add(R, g(2), .75); if (N >= 6) { add(L, g(4), .6); add(R, g(5), .6); } if (N >= 8) { add(L, g(6), .6); add(R, g(7), .6); } } for (const o of [L, R]) for (let i = 0; i < o.length; i++) o[i] = clamp(o[i], -1, 1); return [L, R]; }
function stereo(b) { if (b.numberOfChannels <= 2) return b; const o = new AudioBuffer({ length: b.length, sampleRate: b.sampleRate, numberOfChannels: 2 }), d = mixDown(b, 2); o.copyToChannel(d[0], 0); o.copyToChannel(d[1], 1); return o; }
async function makeThumbs(m, cb) {
  const n = clamp(Math.ceil(m.dur * 1.5), 4, 60), ts = Array.from({ length: n }, (_, i) => i * m.dur / n), h = 90, w = Math.round(h * m.w / m.h);
  if (m.vt) { let i = 0; for await (const r of new MB.CanvasSink(m.vt, { width: w, height: h, fit: 'fill' }).canvasesAtTimestamps(ts)) { if (r) m.thumbs.push({ t: ts[i], c: r.canvas }); if (++i % 8 === 1) cb?.(m); } }
  else { const v = document.createElement('video'); v.muted = true; v.src = m.url; await once(v, 'loadeddata');
    for (const t of ts.filter((_, i) => i % 3 === 0)) { v.currentTime = t; await once(v, 'seeked'); const c = mk(w, h); c.getContext('2d').drawImage(v, 0, 0, w, h); m.thumbs.push({ t, c }); cb?.(m); } }
  cb?.(m);
}
const thumbAt = (m, t) => { let b = m.thumbs[0]; for (const x of m.thumbs) if (x.t <= t + .01) b = x; else break; return b?.c; };

/* ---------- ألوان بكرت الشاشة ---------- */
let fxOff = false; /* لمقارنة الأصل */
const FX = (() => {
  let cv, gl, pr, U = {}, tex, lt, lutId = null;
  const keys = ['br', 'co', 'sa', 'te', 'ti', 'hi', 'sh', 'fa', 'vi', 'gr', 'sp', 'st', 'cl', 'gw', 'ha', 'dh', 'sk'], EXU = ['lg', 'wl', 'wg', 'wn', 'wo', 'wq', 'cu', 'cq', 'hs', 'hq']; let ct, cuId = null;
  const VS = `#version 300 es
in vec2 p;out vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0,1);}`;
  const FS = `#version 300 es
precision highp float;precision highp sampler3D;in vec2 uv;out vec4 o;uniform sampler2D t;uniform sampler3D l;uniform vec2 px;
uniform float st,br,co,sa,te,ti,hi,sh,fa,vi,gr,sp,lm,ls,tm,cl,gw,ha,dh,sk;uniform vec4 ck;uniform vec2 cs;
uniform int lg,wq,cq,hq;uniform vec3 wl,wg,wn,wo,hs[8];uniform sampler2D cu;
float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec2 C(vec3 c){return vec2(-.169*c.r-.331*c.g+.5*c.b,.5*c.r-.419*c.g-.081*c.b);}
vec3 LG(vec3 x){vec3 l;
if(lg==1)l=mix((x*1023.-95.)*.01125/(171.2103-95.),pow(vec3(10.),(x*1023.-420.)/261.5)*.19-.01,step(171.2103/1023.,x));
else if(lg==2)l=mix((x-.125)/5.6,pow(vec3(10.),(x-.598206)/.241514)-.00873,step(.181,x));
else if(lg==3)l=mix((x-.12512219)/1.9754798,(pow(vec3(10.),(x-.12240537)/.36726845)-1.)/14.98325,step(.15277891,x));
else l=mix((x-.0929)/6.025,(pow(vec3(10.),3.89616*x-2.27752)-.0108)/.9892,step(.14,x));
l=mat3(1.6269,-.1785,-.0444,-.5401,1.4179,-.1960,-.0868,-.2394,1.2404)*max(l,0.);l=max(l,0.)*.62;return l/(l+.155)*1.019;}
vec3 H1(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x);}
vec3 H2(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
vec3 HS(vec3 c){float C8[8]=float[8](0.,30.,60.,120.,180.,220.,275.,320.);vec3 h=H1(c);float d=h.x*360.;vec3 k=vec3(0.);for(int i=0;i<8;i++){float A=C8[i],B=i<7?C8[i+1]:360.;if(d>=A&&d<B){float f=smoothstep(0.,1.,(d-A)/(B-A));k=mix(hs[i],hs[(i+1)%8],f);}}
float w=smoothstep(.04,.25,h.y);h.x=fract(h.x+k.x*w*.11+1.);h.y=clamp(h.y*(1.+k.y*w*(k.y>0.?1.2:1.)),0.,1.);vec3 o=H2(h);return o*(1.+k.z*w*h.y*.8);}
void main(){vec4 s=texture(t,uv);vec3 c=s.rgb;float a=s.a;if(lg>0)c=LG(c);
if(sk>0.){vec3 b=textureLod(t,uv,2.2).rgb*.6+textureLod(t,uv,3.).rgb*.4;vec2 q=C(c);float w=(1.-smoothstep(.04,.13,distance(q,vec2(-.075,.085))))*(1.-smoothstep(.03,.12,abs(L(c)-L(b))));c=mix(c,b+(c-b)*.25,w*sk);}
if(ck.a>.5){float d=distance(C(c),C(ck.rgb));a*=smoothstep(cs.x,cs.x+cs.y+.001,d);
 if(ck.g>ck.r&&ck.g>ck.b)c.g=min(c.g,max(c.r,c.b)*1.05);else if(ck.b>ck.r)c.b=min(c.b,max(c.r,c.g)*1.05);}
if(sp>0.){vec3 n=texture(t,uv+vec2(px.x,0)).rgb+texture(t,uv-vec2(px.x,0)).rgb+texture(t,uv+vec2(0,px.y)).rgb+texture(t,uv-vec2(0,px.y)).rgb;c+=(c*4.-n)*sp*.6;}
if(cl!=0.){float b=L(textureLod(t,uv,5.).rgb)*.6+L(textureLod(t,uv,4.).rgb)*.4;c+=(L(s.rgb)-b)*cl*.75;}
if(dh!=0.){float v=min(min(textureLod(t,uv,6.).r,textureLod(t,uv,6.).g),textureLod(t,uv,6.).b)*.55*dh;c=(c-v)/max(.3,1.-v);}
if(wq>0){c=c*wn+wo;c=c+wl*(1.-c);c=pow(max(c,0.),1./wg);}
c*=1.+br*.7;c=(c-.5)*(1.+co*.8)+.5;float y=L(c);
c+=sh*.3*(1.-smoothstep(0.,.55,y))*max(y+.15,.15)*2.;c+=hi*.3*smoothstep(.45,1.,y);
c.r+=te*.12;c.b-=te*.12;c.g-=ti*.1;c=mix(vec3(L(c)),c,1.+sa);c+=mix(vec3(-.07,.02,.09),vec3(.1,.02,-.09),smoothstep(.15,.8,y))*st;c=mix(c,c*.78+.15,fa);c=clamp(c,0.,1.);
if(cq>0)c=vec3(texture(cu,vec2(c.r*.99609+.00195,.5)).r,texture(cu,vec2(c.g*.99609+.00195,.5)).g,texture(cu,vec2(c.b*.99609+.00195,.5)).b);
if(hq>0)c=clamp(HS(c),0.,1.);
if(gw>0.){vec3 b=vec3(0.);for(int i=3;i<8;i++)b+=max(textureLod(t,uv,float(i)).rgb-.52,0.);c=1.-(1.-c)*(1.-clamp(b*gw*.42,0.,1.));}
if(ha>0.){float b=max(L(textureLod(t,uv,4.).rgb)-.55,0.)+max(L(textureLod(t,uv,5.5).rgb)-.5,0.);c+=vec3(1.,.28,.08)*b*ha*.6*(1.-L(c)*.6);}
if(lm>0.)c=mix(c,texture(l,c*(ls-1.)/ls+.5/ls).rgb,lm);
c*=1.-vi*smoothstep(.3,.8,distance(uv,vec2(.5)));
if(gr>0.)c+=(fract(sin(dot(floor(uv/px)+tm*7.,vec2(12.9898,78.233)))*43758.5453)-.5)*gr*.3;
c=clamp(c,0.,1.);o=vec4(c*a,a);}`;
  function init() {
    cv = mk(16, 16); gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!gl) return false;
    pr = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); }
    gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const k of [...keys, ...EXU, 't', 'l', 'px', 'lm', 'ls', 'tm', 'ck', 'cs']) U[k] = gl.getUniformLocation(pr, k);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.activeTexture(gl.TEXTURE1); lt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, lt);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, 1, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
    gl.activeTexture(gl.TEXTURE2); ct = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ct); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(U.t, 0); gl.uniform1i(U.l, 1); gl.uniform1i(U.cu, 2); return true;
  }
  const LGS = { slog3: 1, vlog: 2, clog3: 3, dlog: 4 }, need = a => a && !fxOff && (keys.some(k => a[k]) || a.ck || a.lg && LGS[a.lg] || a.wh || a.cv || a.hs || (a.lut && luts.has(a.lut)));
  return { need, apply(src, w, h, a, tm) {
    if (!need(a)) return src; if (!gl && !init()) return src;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { return src; }
    const mip = a.cl || a.gw || a.ha || a.dh || a.sk; if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const k of keys) gl.uniform1f(U[k], (a[k] || 0) / 100);
    gl.uniform1i(U.lg, LGS[a.lg] || 0); gl.uniform1i(U.wq, a.wh ? 1 : 0); gl.uniform1i(U.cq, a.cv ? 1 : 0); gl.uniform1i(U.hq, a.hs ? 1 : 0);
    if (a.wh) { const v = (k, z, f) => { const q = a.wh[k] || [0, 0, 0, 0]; return [0, 1, 2].map(i => f(q[i] * z + q[3])); }; gl.uniform3fv(U.wl, v('l', .55, x => x * .3)); gl.uniform3fv(U.wg, v('g', .55, x => Math.pow(2, x * 1.1))); gl.uniform3fv(U.wn, v('n', .55, x => Math.pow(2, x))); gl.uniform3fv(U.wo, v('o', .5, x => x * .25)); }
    if (a.hs) gl.uniform3fv(U.hs, a.hs.flat().map(v => v / 100));
    if (a.cv) { const id = JSON.stringify(a.cv); if (id !== cuId) { const m = curveLut(a.cv.m), R = curveLut(a.cv.r), G = curveLut(a.cv.g), B = curveLut(a.cv.b), d = new Uint8Array(1024); for (let i = 0; i < 256; i++) { const q = f => Math.round(clamp(m(f(i / 255)), 0, 1) * 255); d[i * 4] = q(R); d[i * 4 + 1] = q(G); d[i * 4 + 2] = q(B); d[i * 4 + 3] = 255; } gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, ct); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); cuId = id; } }
    const L = a.lut && luts.get(a.lut); gl.uniform1f(U.lm, L ? (a.lm ?? 100) / 100 : 0); gl.uniform1f(U.ls, L ? L.n : 2);
    if (L && lutId !== a.lut) { gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, L.n, L.n, L.n, 0, gl.RGB, gl.UNSIGNED_BYTE, L.d); lutId = a.lut; }
    const c = a.ck ? hex(a.ck) : [0, 0, 0]; gl.uniform4f(U.ck, c[0], c[1], c[2], a.ck ? 1 : 0); gl.uniform2f(U.cs, (a.cs ?? 18) / 100, (a.cm ?? 8) / 100);
    gl.uniform2f(U.px, 1 / w, 1 / h); gl.uniform1f(U.tm, Math.floor(tm * 24) % 97); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); return cv;
  } };
})();
/* منحنى ناعم يعدي على كل النقط من غير ما يتموج */
function curveLut(p) {
  if (!p || p.length < 2) return x => x; const n = p.length, h = [], d = [], m = [];
  for (let i = 0; i < n - 1; i++) { h[i] = Math.max(1e-4, p[i + 1][0] - p[i][0]); d[i] = (p[i + 1][1] - p[i][1]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return x => { if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (p[i + 1][0] < x) i++; const t = (x - p[i][0]) / h[i], a = t * t, b = a * t; return (2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h[i] * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h[i] * m[i + 1]; };
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const rgba = (h, a) => { const c = hex(h); return `rgba(${c.map(v => Math.round(v * 255))},${a})`; };
const luts = new Map();
function parseCube(txt) {
  let n = 0; const v = [];
  for (const l of txt.split(/\r?\n/)) { if (/^LUT_3D_SIZE/.test(l)) n = +l.split(/\s+/)[1]; else if (/^\s*[-\d.]/.test(l)) for (const x of l.trim().split(/\s+/).slice(0, 3)) v.push(clamp(Math.round(+x * 255), 0, 255)); }
  if (!n || v.length !== n * n * n * 3) throw new Error('ملف LUT غير صالح'); return { n, d: new Uint8Array(v) };
}

/* ---------- حساب الحركة ---------- */
const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2, outE = p => 1 - Math.pow(1 - p, 3);
const back = p => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);
/* منحنى بيزيه حر، ونابض فيزيائي: بداية ونهاية زي الأجسام الحقيقية */
const bez = (x1, y1, x2, y2) => p => { if (p <= 0) return 0; if (p >= 1) return 1; let a = 0, b = 1, t = p; for (let i = 0; i < 22; i++) { const u = 1 - t, x = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t; if (x < p) a = t; else b = t; t = (a + b) / 2; } const u = 1 - t; return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t; };
const spring = (z, w) => { const d = w * Math.sqrt(1 - z * z), f = p => 1 - Math.exp(-z * w * p) * (Math.cos(d * p) + z * w / d * Math.sin(d * p)), e = f(1); return p => p <= 0 ? 0 : p >= 1 ? 1 : f(p) + (1 - e) * p; };
const film = bez(.62, .02, .14, 1), softS = spring(.72, 11), popS = spring(.5, 13);
const ezC = new Map(), ezf = k => { if (typeof k === 'string' && k[1] === ':') { if (!ezC.has(k)) ezC.set(k, bez(...k.slice(2).split(',').map(Number))); return ezC.get(k); } return EZ[k] || ease; };
const KF = ['x', 'y', 's', 'r', 'o'];
const KX = ['vol', 'blr', 'amt'], KA = [...KF, ...KX]; /* خصائص يحركها الكي فريم */
const poseOf = (c, k) => ({ x: k.x, y: k.y, s: k.s, r: k.r, o: k.o, vol: k.vol ?? c.vol, blr: k.blr ?? c.blr ?? 0, amt: k.amt ?? c.amt ?? 0 });
function pose(c, lt) {
  const k = c.kf; if (!k.length) return poseOf(c, c);
  if (lt <= k[0].t) return poseOf(c, k[0]); const z = k[k.length - 1]; if (lt >= z.t) return poseOf(c, z);
  let i = 0; while (k[i + 1].t < lt) i++; const A = k[i], a = poseOf(c, A), b = poseOf(c, k[i + 1]), q = (lt - A.t) / (k[i + 1].t - A.t), dt = k[i + 1].t - A.t, sm = c.sm !== false && k.length > 2 && !c.lin && !c.ez && (!A.ez || A.ez === 'ease'), o = {};
  if (sm) { /* الحركة تعدي على النقط من غير ما تقف */ const Z = k[i - 1] && poseOf(c, k[i - 1]), N = k[i + 2] && poseOf(c, k[i + 2]), q2 = q * q, q3 = q2 * q, tn = (u, v, w, d1, d2) => { const a = (v - u) / d1, b = (w - v) / d2; return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
    for (const f of KA) { const d = b[f] - a[f], m0 = Z ? tn(Z[f], a[f], b[f], A.t - k[i - 1].t || 1e-3, dt) * dt : 0, m1 = N ? tn(a[f], b[f], N[f], dt, k[i + 2].t - k[i + 1].t || 1e-3) * dt : 0; o[f] = a[f] + d * (3 * q2 - 2 * q3) + m0 * (q3 - 2 * q2 + q) + m1 * (q3 - q2); } return o; }
  const p = A.ez === 'hold' ? 0 : A.ez ? ezf(A.ez)(q) : c.lin ? q : ezf(c.ez)(q);
  for (const f of KA) o[f] = a[f] + (b[f] - a[f]) * p; return o;
}
const M0 = () => ({ a: 1, dx: 0, dy: 0, s: 1, r: 0, bl: 0, sx: 1, sy: 1, clip: null });
function animMod(m, type, p, W, H) { /* p من 0 (مخفي) إلى 1 (ظاهر) */
  const q = softS(p);
  if (type === 'fade') m.a *= p; else if (type === 'up') { m.dy += (1 - q) * H * .18; m.a *= p; } else if (type === 'down') { m.dy -= (1 - q) * H * .18; m.a *= p; }
  else if (type === 'left') { m.dx += (1 - q) * W; } else if (type === 'right') { m.dx -= (1 - q) * W; }
  else if (type === 'pop') { m.s *= Math.max(.01, popS(p)); m.a *= Math.min(1, p * 4); } else if (type === 'zoom') { m.s *= 1 + (1 - q) * .6; m.a *= p; }
  else if (type === 'blur') { m.bl += (1 - q) * W * .04; m.a *= p; } else if (type === 'spin') { m.r += (1 - q) * -90; m.s *= .3 + .7 * q; m.a *= p; }
}
let transMod = function (m, type, p, inc, W, H) {
  const q = film(p), d = inc ? 1 - q : -q;
  if (type === 'fade') { if (inc) m.a *= p; } else if (type === 'slideL') m.dx += d * W; else if (type === 'slideR') m.dx -= d * W; else if (type === 'slideU') m.dy += d * H;
  else if (type === 'whip') { m.dx += d * W; m.bl += Math.sin(p * Math.PI) * W * .035; }
  else if (type === 'zoom') { if (inc) { m.s *= 1.5 - .5 * q; m.a *= p; } else m.s *= 1 + .5 * q; m.bl += Math.sin(p * Math.PI) * W * .008; }
  else if (type === 'spin') { m.r += (inc ? -(1 - q) : q) * 60; m.s *= 1 + Math.sin(p * Math.PI) * .8; if (inc) m.a *= clamp(p * 3 - 1, 0, 1); }
  else if (type === 'blur') { m.bl += Math.sin(p * Math.PI) * W * .05; if (inc) m.a *= p; }
  else if (type === 'flash') { if (inc && p < .5) m.a = 0; }
  else if (type === 'wipe' && inc) m.clip = g => g.rect(W * (1 - q), 0, W * q, H);
  else if (type === 'circle' && inc) m.clip = g => g.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * q, 0, 7);
};

/* ---------- الرسم ---------- */
const activeAt = (c, t) => t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6;
const srcTime = (c, t) => c.in + (t - c.start) * c.speed;
const total = () => P.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0);
const mainClips = () => P.clips.filter(c => c.track === 'main').sort((a, b) => a.start - b.start);
const isMedia = c => c.kind === 'video' || c.kind === 'image' || c.kind === 'audio';
const baseK = (c, w, h, W, H) => (c.fit === 'cover' ? Math.max : Math.min)(W / w, H / h);
function mainRect(t, W, H) {
  const c = mainClips().filter(c => activeAt(c, t)).pop(); const m = c && media.get(c.media);
  if (!m || !m.w || c.kind === 'ba') return { cx: W / 2, cy: H / 2, w: W, h: H, r: 0 };
  const k = pose(c, t - c.start), q = (c.cr || [0, 0, 0, 0]).map(v => v / 100), L = c.cell || [0, 0, 1, 1], b = baseK(c, m.w * Math.max(.02, 1 - q[0] - q[1]), m.h * Math.max(.02, 1 - q[2] - q[3]), W * L[2], H * L[3]) * k.s; return { cx: W * (L[0] + L[2] / 2) + k.x * W + (q[1] - q[0]) / 2 * m.w * b, cy: H * (L[1] + L[3] / 2) + k.y * H + (q[3] - q[2]) / 2 * m.h * b, w: m.w * b, h: m.h * b, r: k.r };
}
let tmpA, tmpB;
function render(g, W, H, t, frame, boxes) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
  for (let i = P.tracks.length - 1; i >= 0; i--) {
    const T = P.tracks[i]; if (T.kind === 'audio' || T.hide) continue;
    const list = P.clips.filter(c => c.track === T.id).sort((a, b) => a.start - b.start), on = list.filter(c => activeAt(c, t));
    for (const c of on) {
      const [m, post] = modsAt(c, t, T, list, W, H); if (m.a <= 0) { if (post) transPost(g, W, H, post[0], post[1], t); continue; }
      const n = MBL.n(c, t, T, list, W, H); if (n > 1) blurLayer(g, W, H, c, t, T, list, frame, boxes, n); else drawClip(g, W, H, c, t, m, frame, boxes);
      if (post) transPost(g, W, H, post[0], post[1], t);
    }
  }
}
function modsAt(c, t, T, list, W, H) {
  const m = M0(), lt = t - c.start; let post = null;
  if (T.kind === 'main') { const k = list.indexOf(c), nx = list[k + 1];
    if (k > 0 && c.tr.t !== 'none' && c.ov && lt < c.ov) { transMod(m, c.tr.t, lt / c.ov, true, W, H); post = [c.tr.t, lt / c.ov]; }
    if (nx && nx.tr.t !== 'none' && nx.ov && t >= nx.start) transMod(m, nx.tr.t, (t - nx.start) / nx.ov, false, W, H); }
  if (c.lp && c.lp !== 'none') loopMod(m, c, lt, W, H);
  if (c.an.i !== 'none' && lt < c.an.d) animMod(m, c.an.i, lt / c.an.d, W, H);
  if (c.an.o !== 'none' && c.dur - lt < c.an.d) animMod(m, c.an.o, (c.dur - lt) / c.an.d, W, H);
  if (c.cam && c.cam !== 'none') camMod(m, c, t, W, H);
  return [m, post];
}
/* كاميرا حقيقية: ضوضاء ناعمة بدل القفزات العشوائية */
const nz1 = (x, s) => { const i = Math.floor(x), f = x - i, h = n => { const v = Math.sin((n + s * 57.31) * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; }, u = f * f * f * (f * (f * 6 - 15) + 10); return h(i) + (h(i + 1) - h(i)) * u; }, fbm = (x, s) => nz1(x, s) * .62 + nz1(x * 2.1, s + 9) * .27 + nz1(x * 4.3, s + 21) * .11;
const CAMS = { none: 'بدون', calm: 'مصور بإيده', walk: 'مصور بيمشي', drive: 'من جوه سيارة', orbit: 'طفو حوالين المنتج', quake: 'اهتزاز قوي' };
function camMod(m, c, t, W, H) {
  const a = (c.camA ?? 50) / 50, S = Math.min(W, H), z = c.id.charCodeAt(0) + c.id.charCodeAt(2); let x = 0, y = 0, r = 0, s = 0;
  if (c.cam === 'calm') { x = fbm(t * .55, z) * .014; y = fbm(t * .5, z + 3) * .012; r = fbm(t * .4, z + 7) * .7; s = .03; }
  else if (c.cam === 'walk') { const q = t * 1.75 * Math.PI; y = Math.abs(Math.sin(q)) * -.014 + .007 + fbm(t * .8, z) * .008; x = Math.sin(q / 1) * .009 + fbm(t * .6, z + 3) * .01; r = Math.sin(q) * .45 + fbm(t * .6, z + 7) * .5; s = .045; }
  else if (c.cam === 'drive') { x = fbm(t * 1.3, z) * .006 + nz1(t * 14, z) * .0022; y = fbm(t * 2.1, z + 3) * .008 + nz1(t * 17, z + 5) * .0034; r = fbm(t * .9, z + 7) * .3; s = .025; }
  else if (c.cam === 'orbit') { x = Math.sin(t * .7 + z) * .022; y = Math.sin(t * .47 + z) * .012; r = Math.sin(t * .37) * .9; s = .06 + .02 * Math.sin(t * .31); }
  else { const d = Math.exp(-((t - c.start) % 1.6) * 1.6); x = nz1(t * 19, z) * .03 * d; y = nz1(t * 21, z + 3) * .035 * d; r = nz1(t * 17, z + 7) * 2 * d; s = .08; }
  m.dx += x * S * a; m.dy += y * S * a; m.r += r * a; m.s *= 1 + s * a;
}
/* ضباب الحركة: كل طبقة بتتحرك تترسم كذا مرة على مدة فتح الغالق، زي الكاميرا */
const MBL = { max: 8, off: false, sh: () => MBL.off ? 0 : (P.mbl ?? 50) / 100 / 30,
  st(c, t, T, list, W, H) { const [m] = modsAt(c, t, T, list, W, H), k = pose(c, t - c.start); return [k.x * W + m.dx, k.y * H + m.dy, k.s * m.s, k.r + m.r]; },
  n(c, t, T, list, W, H) { const h = this.sh(); if (h <= 0 || c.kind === 'fx' || c.kind === 'blur' || !(c.kf.length > 1 || c.an.i !== 'none' || c.an.o !== 'none' || c.lp && c.lp !== 'none' || c.cam && c.cam !== 'none' || T.kind === 'main')) return 1;
    const lo = c.start, hi = c.start + c.dur - 1e-4, A = this.st(c, clamp(t - h / 2, lo, hi), T, list, W, H), B = this.st(c, clamp(t + h / 2, lo, hi), T, list, W, H), R = Math.max(W, H) * .45 * Math.max(A[2], .05), d = Math.hypot(B[0] - A[0], B[1] - A[1]) + Math.abs(B[2] - A[2]) * Math.max(W, H) * .5 + Math.abs(B[3] - A[3]) * Math.PI / 180 * R; return d < Math.min(W, H) / 260 ? 1 : clamp(Math.ceil(d / (Math.min(W, H) / 130)) + 1, 3, this.max); } };
let mbA, mbB;
function blurLayer(g, W, H, c, t, T, list, frame, boxes, n) {
  for (const z of [0, 1]) { const q = z ? mbB ??= mk(1, 1) : mbA ??= mk(1, 1); if (q.width !== W || q.height !== H) { q.width = W; q.height = H; } } const a = mbA.getContext('2d'), b = mbB.getContext('2d'), h = MBL.sh(), lo = c.start, hi = c.start + c.dur - 1e-4, cache = {}, cc = c.bm && c.bm !== 'source-over' ? { ...c, bm: 'source-over' } : c;
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, W, H);
  for (let j = 0; j < n; j++) { const tt = clamp(t + h * ((j + .5) / n - .5), lo, hi), [m] = modsAt(c, tt, T, list, W, H); a.setTransform(1, 0, 0, 1, 0, 0); a.globalAlpha = 1; a.filter = 'none'; a.globalCompositeOperation = 'source-over'; a.clearRect(0, 0, W, H); if (m.a > 0) drawClip(a, W, H, cc, t, m, frame, j === n >> 1 ? boxes : null, cache, tt);
    const w = 1 / (j + 1); if (j) { b.globalCompositeOperation = 'destination-out'; b.globalAlpha = w; b.fillRect(0, 0, W, H); } b.globalCompositeOperation = 'lighter'; b.globalAlpha = w; b.drawImage(mbA, 0, 0); }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); if (cc !== c) g.globalCompositeOperation = c.bm; g.drawImage(mbB, 0, 0); g.restore();
}
function drawClip(g, W, H, c, t, m, frame, boxes, cache, tk = t) {
  const lt = tk - c.start, k = pose(c, lt), s = k.s * m.s;
  if (c.kind === 'blur') return drawBlur(g, W, H, c, t, k, boxes); if (c.kind === 'fx') return drawFx(g, W, H, c.kf.length ? { ...c, amt: k.amt } : c, lt, t, k.o * m.a); if (k.blr > .5) m.bl += k.blr / 100 * W * .06;
  g.save(); if (m.clip) { g.beginPath(); m.clip(g); g.clip(); }
  const cx = (c.cell ? W * (c.cell[0] + c.cell[2] / 2) : W / 2) + k.x * W + m.dx, cy = (c.cell ? H * (c.cell[1] + c.cell[3] / 2) : H / 2) + k.y * H + m.dy, al = clamp(k.o * m.a, 0, 1);
  if (c.kind === 'text') { g.globalAlpha = al; drawText(g, W, H, c, lt, cx, cy, s, k.r + m.r, m.bl, boxes); g.restore(); return; }
  let w = W, h = H, src = null; const pic = c.kind === 'video' || c.kind === 'image', L = c.cell, CW = L ? W * L[2] : W, CH = L ? H * L[3] : H;
  if (pic) { if (cache?.src) ({ src, w, h } = cache); else { const f = frame(c, t, 0); if (!f) { g.restore(); return; } w = f.w; h = f.h; src = f.src; if (c.rm) src = CUT.apply(src, f.pw || w, f.ph || h, c); src = FX.apply(src, f.pw || w, f.ph || h, c.adj, t); if (cache) Object.assign(cache, { src, w, h }); } }
  if (c.kind === 'mg') [w, h] = mgSize(c, W, H);
  const cr = pic && c.cr ? c.cr.map(v => v / 100) : [0, 0, 0, 0], qx = Math.max(.02, 1 - cr[0] - cr[1]), qy = Math.max(.02, 1 - cr[2] - cr[3]); w *= qx; h *= qy;
  const SW = src ? src.videoWidth || src.naturalWidth || src.width : 0, SH = src ? src.videoHeight || src.naturalHeight || src.height : 0, sx = SW * cr[0], sy = SH * cr[2], sw = SW * qx, sh = SH * qy;
  const b = pic ? baseK(c, w, h, CW, CH) : 1, dw = w * b, dh = h * b;
  if (L) { g.beginPath(); g.rect(W * L[0], H * L[1], CW, CH); g.clip(); }
  if (c.bgb && src) { const z = tmpB ??= mk(1, 1); z.width = 54; z.height = Math.round(54 * H / W); const q = Math.max(54 / w, z.height / h); z.getContext('2d').drawImage(src, (54 - w * q) / 2, (z.height - h * q) / 2, w * q, h * q);
    g.save(); g.globalAlpha = al; g.filter = `blur(${W * .03}px) brightness(.7)`; g.drawImage(z, -W * .08, -H * .08, W * 1.16, H * 1.16); g.restore(); }
  g.globalAlpha = al; if (m.bl > .5) g.filter = `blur(${m.bl}px)`;
  g.translate(cx, cy); g.rotate((k.r + m.r) * Math.PI / 180); g.scale(s * m.sx, s * m.sy);
  if (c.bm && c.bm !== 'source-over') g.globalCompositeOperation = c.bm;
  if (src && c.shd) { g.shadowColor = `rgba(0,0,0,${c.shd / 110})`; g.shadowBlur = Math.min(W, H) * .05; g.shadowOffsetY = Math.min(W, H) * .012; if (c.rad || c.mk && c.mk !== 'none') { g.save(); g.fillStyle = '#000'; if (c.mk && c.mk !== 'none') maskPath(g, c.mk, dw, dh, (c.mks ?? 90) / 100); else { g.beginPath(); g.roundRect(-dw / 2, -dh / 2, dw, dh, Math.min(dw, dh) / 2 * c.rad / 100); } g.fill(); g.restore(); g.shadowColor = 'transparent'; } }
  if (src && c.brw && !c.rm) { const e = c.brw * Math.min(W, H) / 1080 / s; g.save(); g.lineWidth = e * 2; g.lineJoin = 'round'; g.strokeStyle = c.brc || '#ffffff'; if (c.mk && c.mk !== 'none') maskPath(g, c.mk, dw, dh, (c.mks ?? 90) / 100); else { g.beginPath(); g.roundRect(-dw / 2, -dh / 2, dw, dh, Math.min(dw, dh) / 2 * (c.rad || 0) / 100); } g.stroke(); g.restore(); g.shadowColor = 'transparent'; }
  if (c.rad) { g.beginPath(); g.roundRect(-dw / 2, -dh / 2, dw, dh, Math.min(dw, dh) / 2 * c.rad / 100); g.clip(); }
  if (c.flip) g.scale(-1, 1);
  if (src && c.stb) { const q = stabAt(c, t); g.beginPath(); g.rect(-dw / 2, -dh / 2, dw, dh); g.clip(); g.scale(q[3], q[3]); g.translate(q[0] * dw, q[1] * dh); g.rotate(q[2]); }
  if (src) { if (c.mk && c.mk !== 'none') maskSoft(g, src, sx, sy, sw, sh, dw, dh, c, s); else g.drawImage(src, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh); }
  else if (c.kind === 'solid') { if (c.c2) { const q = g.createLinearGradient(0, -H / 2, 0, H / 2); q.addColorStop(0, c.c1); q.addColorStop(1, c.c2); g.fillStyle = q; } else g.fillStyle = c.c1; g.fillRect(-W / 2, -H / 2, W, H); }
  else if (c.kind === 'mg') drawMG(g, W, H, c, lt);
  else if (c.kind === 'ba') drawBA(g, W, H, c, t, lt, frame);
  g.restore(); boxes?.push({ id: c.id, cx, cy, w: dw * s, h: dh * s, r: k.r });
}
/* تثبيت الفيديو: التصحيح محفوظ مع المقطع بوقت المصدر */
function stabAt(c, t) { const b = c.stb, n = b.x.length, f = clamp((srcTime(c, t) - b.t0) / b.dt, 0, n - 1), i = Math.min(n - 2, Math.floor(f)), q = f - i, l = a => n < 2 ? a[0] || 0 : a[i] + (a[i + 1] - a[i]) * q; return [l(b.x), l(b.y), l(b.r), b.z]; }
function drawBA(g, W, H, c, t, lt, frame) {
  const p = lt / c.dur, v = c.mode === 'vert', L = v ? H : W; let q;
  if (c.mv === 'fix') q = c.pos / 100; else if (c.mv === 'once') q = ease(clamp((p - .2) / .55, 0, 1)); else q = p < .15 ? .5 : p < .45 ? .5 - .42 * ease((p - .15) / .3) : p < .8 ? .08 + .84 * ease((p - .45) / .35) : .92 - .42 * ease((p - .8) / .2);
  const side = (i, a, b) => { g.save(); g.beginPath(); v ? g.rect(-W / 2, -H / 2 + a, W, b - a) : g.rect(-W / 2 + a, -H / 2, b - a, H); g.clip();
    const f = frame(c, t, i); if (f) { const src = FX.apply(f.src, f.pw || f.w, f.ph || f.h, i ? c.adj : null, t), k = Math.max(W / f.w, H / f.h); g.drawImage(src, -f.w * k / 2, -f.h * k / 2, f.w * k, f.h * k); } g.restore(); };
  const cut = q * L; side(1, 0, cut); side(0, cut, L);
  const u = Math.min(W, H) / 1080, z = cut - L / 2; g.fillStyle = c.line || '#fff'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14 * u;
  v ? g.fillRect(-W / 2, z - 4 * u, W, 8 * u) : g.fillRect(z - 4 * u, -H / 2, 8 * u, H);
  g.beginPath(); v ? g.arc(0, z, 38 * u, 0, 7) : g.arc(z, 0, 38 * u, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#17191b';
  g.save(); v ? g.translate(0, z) : g.translate(z, 0); if (v) g.rotate(Math.PI / 2); for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 24 * u, 0); g.lineTo(d * 9 * u, -12 * u); g.lineTo(d * 9 * u, 12 * u); g.fill(); } g.restore();
  g.font = `800 ${46 * u}px Cairo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  const tag = (s, x, y, a) => { if (!s || a <= 0) return; const w = g.measureText(s).width + 52 * u; g.save(); g.globalAlpha *= a; g.fillStyle = 'rgba(16,18,20,.78)'; g.beginPath(); g.roundRect(x - w / 2, y - 40 * u, w, 80 * u, 40 * u); g.fill(); g.fillStyle = '#fff'; g.fillText(s, x, y + 4 * u); g.restore(); };
  const vis = d => clamp((d - .16) * 9, 0, 1), top = -H / 2 + H * .17;
  if (v) { tag(c.la, 0, H / 2 - H * .24, vis(1 - q)); tag(c.lb, 0, top, vis(q)); } else { tag(c.lb, -W / 2 + W * .16, top, vis(q * 1.05)); tag(c.la, W / 2 - W * .16, top, vis((1 - q) * 1.05)); }
}
function drawBlur(g, W, H, c, t, k, boxes) {
  const R = mainRect(t, W, H), a = R.r * Math.PI / 180, ox = k.x * R.w, oy = k.y * R.h;
  const cx = R.cx + ox * Math.cos(a) - oy * Math.sin(a), cy = R.cy + ox * Math.sin(a) + oy * Math.cos(a), w = c.bw * R.w * k.s, h = c.bh * R.h * k.s;
  const x = cx - w / 2, y = cy - h / 2; if (w < 2 || h < 2) return;
  g.save(); g.beginPath(); c.shape === 'oval' ? g.ellipse(cx, cy, w / 2, h / 2, (k.r + R.r) * Math.PI / 180, 0, 7) : (g.translate(cx, cy), g.rotate((k.r + R.r) * Math.PI / 180), g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * .14), g.rotate(-(k.r + R.r) * Math.PI / 180), g.translate(-cx, -cy)); g.clip();
  if (c.mode === 'cover') { g.fillStyle = c.color || '#111'; g.fillRect(x - w, y - h, w * 3, h * 3); }
  else { const e = .3, X = x - w * e, Y = y - h * e, WW = w * (1 + 2 * e), HH = h * (1 + 2 * e), n = clamp(Math.round(18 - c.amt / 100 * 14), 3, 18), z = tmpA ??= mk(1, 1); z.width = Math.max(2, Math.round(n * Math.max(1, w / h))); z.height = Math.max(2, Math.round(n * Math.max(1, h / w)));
    const q = z.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, X, Y, WW, HH, 0, 0, z.width, z.height); g.imageSmoothingEnabled = c.mode !== 'pixel'; if (c.mode !== 'pixel') g.filter = `blur(${Math.min(w, h) / n * .8}px)`; g.drawImage(z, X, Y, WW, HH); }
  g.restore(); boxes?.push({ id: c.id, cx, cy, w, h, r: k.r });
}
const lum = h => { const [r, g, b] = hex(h); return .299 * r + .587 * g + .114 * b; };
const LAT = /^[\x21-\x7e]+$/, RTL = /[\u0590-\u08ff]/;
function words(line) { const o = []; for (const w of line.split(/ +/).filter(Boolean)) { const l = LAT.test(w); if (l && o.length && o[o.length - 1].l) o[o.length - 1].s += ' ' + w; else o.push({ s: w, l }); } return o; }
function layout(g, c, size, max) {
  g.font = `${c.w} ${size}px "${c.font}", Cairo, sans-serif`; const rtl = RTL.test(c.text), sp = g.measureText(' ').width || size * .25, lines = [];
  for (const raw of c.text.split('\n')) { let cur = { ws: [], w: 0 }; for (const w of rtl ? words(raw) : raw.split(/ +/).filter(Boolean).map(s => ({ s }))) { const ww = g.measureText(w.s).width; if (cur.ws.length && cur.w + sp + ww > max) { lines.push(cur); cur = { ws: [], w: 0 }; } cur.w += (cur.ws.length ? sp : 0) + ww; cur.ws.push({ s: w.s, w: ww }); } lines.push(cur); }
  return { rtl, sp, lines, w: Math.max(...lines.map(l => l.w)), lh: size * 1.42 };
}
const NUMW = /[\d٠-٩%٪$]/;
function drawText(g, W, H, c, lt, cx, cy, s, r, bl, boxes) {
  const u = Math.min(W, H) / 1080, size = c.size * u; g.direction = RTL.test(c.text) ? 'rtl' : 'ltr';
  const L = layout(g, c, size, c.maxw * W / Math.max(.2, Math.min(1, s))), hh = L.lh * L.lines.length, pad = c.bg ? c.pad * u : 0;
  g.translate(cx, cy); g.rotate((r + (c.tilt || 0)) * Math.PI / 180); g.scale(s, s); if (c.skew) g.transform(1, 0, -c.skew / 100, 1, 0, 0); if (bl > .5) g.filter = `blur(${bl}px)`;
  const bgFill = (x, y, w, h, col) => { if (c.bg2) { const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, rgba(col, c.bgo)); q.addColorStop(1, rgba(c.bg2, c.bgo)); g.fillStyle = q; } else g.fillStyle = rgba(col, c.bgo); g.beginPath(); g.roundRect(x, y, w, h, c.br * u); g.fill(); if (c.bgs) { g.lineWidth = c.bgs * u; g.strokeStyle = c.bgsc || '#ffffff'; g.stroke(); } };
  const mode = c.bgm || 'block'; if (c.bg && mode === 'block') bgFill(-L.w / 2 - pad * 1.3, -hh / 2 - pad * .5, L.w + pad * 2.6, hh + pad, c.bg);
  const all = L.lines.flatMap(l => l.ws), n = all.length, chars = all.reduce((a, w) => a + w.s.length, 0) || 1; let i = 0, cc = 0;
  g.textBaseline = 'middle'; g.lineJoin = 'round'; g.textAlign = L.rtl ? 'right' : 'left';
  const wordN = c.text.split(/\s+/).filter(Boolean).length; let wi = 0; const step = Math.min(.22, c.dur * .6 / Math.max(1, n)), typed = c.ta === 'type' ? Math.floor(lt / Math.min(.055, c.dur * .6 / chars)) : 1e9, timed = c.wt?.length === wordN ? c.wt : null;
  L.lines.forEach((l, li) => {
    const y = -hh / 2 + L.lh * (li + .5) + size * .04, off = c.al === 'center' ? (L.w - l.w) / 2 : (c.al === 'right') === L.rtl ? 0 : L.w - l.w;
    let x = L.rtl ? L.w / 2 - off : -L.w / 2 + off;
    if (c.bg && mode === 'line' && l.w) bgFill((L.rtl ? x - l.w : x) - pad, y - L.lh * .46 - pad * .12, l.w + pad * 2, L.lh * .92, c.bg);
    for (const w of l.ws) {
      let str = w.s, a = 1, z = 1, dy = 0, col = c.kw && NUMW.test(w.s) ? c.kwc || '#ffd84d' : c.color, wb = 0, zy = 1, rot = 0, wx0 = 0, box = null, und = 0, glw = c.glow, fil = -1, sc = c.sc;
      const nw = w.s.split(' ').length, t0 = timed ? timed[wi][0] : cc / chars * c.dur, t1 = timed ? Math.max(timed[wi + nw - 1][1], timed[wi + nw]?.[0] - .02 || 0) : (cc + w.s.length) / chars * c.dur, on = lt >= t0 && lt < t1, past = lt >= t1, inT = d => clamp((lt - (timed ? Math.max(0, t0 - .05) : i * step)) / (timed ? Math.min(d, .2) : d), 0, 1); wi += nw;
      const q0 = Math.exp(-Math.max(0, lt - t0) * 9);
      switch (c.ta) {
        case 'word': { const p = inT(.22); a = p; z = .6 + .4 * back(p); break; } case 'rise': { const p = inT(.3); a = p; dy = (1 - outE(p)) * size * .7; break; } case 'drop': { const p = inT(.5); a = Math.min(1, p * 5); dy = -(1 - EZ.bounce(p)) * size * 1.6; break; }
        case 'blurin': { const p = inT(.4); a = p; wb = (1 - p) * size * .3; z = 1.3 - .3 * outE(p); break; } case 'flip': { const p = inT(.4); a = Math.min(1, p * 4); zy = Math.max(.01, back(p)); break; } case 'spinin': { const p = inT(.45); a = p; rot = (1 - back(p)) * -1.6; z = .3 + .7 * p; break; }
        case 'side': { const p = inT(.35); a = p; wx0 = (1 - outE(p)) * size * 2.2 * (i % 2 ? 1 : -1); break; } case 'elast': { const p = inT(.8); z = Math.max(.01, EZ.elastic(p)); a = Math.min(1, p * 8); break; } case 'slam': { const p = inT(.2); a = Math.min(1, p * 3); z = 1 + (1 - outE(p)) * 1.8; break; }
        case 'wave': dy = Math.sin(lt * 5 - i * .8) * size * .14; break; case 'jit': { const n = Math.floor(lt * 10); rot = (rnd(n + i * 7) - .5) * .12; dy = (rnd(n + i * 3) - .5) * size * .08; break; } case 'type': str = w.s.slice(0, Math.max(0, typed - cc)); break;
        case 'kara': if (on) { col = c.hi; z = 1.08; } break; case 'pump': if (on) { col = c.hi; z = 1 + .35 * q0; } break; case 'hibox': if (on) box = c.hi; break; case 'spoken': if (on || past) col = c.hi; if (on) z = 1 + .12 * q0; break;
        case 'dim': a = on ? 1 : past ? .85 : .32; if (on) { col = c.hi; z = 1 + .1 * q0; } break; case 'sweep': fil = past ? 1 : on ? clamp((lt - t0) / Math.max(.08, t1 - t0), 0, 1) : 0; break; case 'under': if (on || past) und = on ? outE(clamp((lt - t0) / .18, 0, 1)) : 1; if (on) col = c.hi; break;
        case 'solo': { const last = i === n - 1; if (!(lt >= t0 - .02 && (lt < t1 || last))) a = 0; else { z = 1.35 + .5 * q0; col = i % 2 ? c.hi : col; } break; } case 'jump': if (on) { col = c.hi; dy = -bell((lt - t0) / Math.min(.34, t1 - t0)) * size * .34; } break; case 'tiltw': if (on) { col = c.hi; rot = -.1 * (i % 2 ? -1 : 1); z = 1.16; } break;
        case 'glowk': if (on) { glw = c.hi; col = '#ffffff'; z = 1.06; } else a = .8; break; case 'boxpop': if (on) { box = c.hi; z = 1 + .16 * q0; rot = -.035; } break; case 'stamp': a = lt >= t0 - .04 ? 1 : 0; z = 1 + .7 * q0; if (on) col = c.hi; break; case 'build': a = lt >= t0 - .04 ? 1 : 0; dy = q0 * size * .25; if (on) col = c.hi; break;
      }
      if (a > 0 && str) { const wx = c.ta === 'solo' ? 0 : L.rtl ? x - w.w / 2 : x + w.w / 2, Y = c.ta === 'solo' ? 0 : y; g.save(); g.translate(wx + wx0, Y + dy); if (rot) g.rotate(rot); g.scale(z, z * zy); g.globalAlpha *= a; if (wb > .5) g.filter = `blur(${wb}px)`;
        if (c.bg && mode === 'word') { const hot = on && ['kara', 'pump', 'hibox', 'spoken', 'boxpop', 'jump', 'dim', 'tiltw'].includes(c.ta); bgFill(-w.w / 2 - size * .16, -L.lh * .45, w.w + size * .32, L.lh * .88, hot ? c.hi : c.bg); if (hot) col = inkOf(c.hi); else if (past && c.ta === 'spoken') col = c.color; }
        if (box && !(c.bg && mode === 'word')) { g.fillStyle = box; g.beginPath(); g.roundRect(-w.w / 2 - size * .14, -L.lh * .46, w.w + size * .28, L.lh * .9, size * (c.bxr ?? 16) / 100); g.fill(); } if (box) { col = inkOf(box); sc = c.bxs ? sc : box; }
        if (und) { g.fillStyle = c.hi; const ww = w.w * und; g.beginPath(); g.roundRect(L.rtl ? w.w / 2 - ww : -w.w / 2, size * .5, ww, size * .1, size * .05); g.fill(); }
        const tx = L.rtl ? w.w / 2 : -w.w / 2;
        if (c.hs) { const d = c.hs * u; g.fillStyle = c.hsc || '#000000'; if (c.sw) { g.lineWidth = c.sw * u * 2; g.strokeStyle = c.hsc || '#000000'; g.strokeText(str, tx + d, d); } g.fillText(str, tx + d, d); }
        if (c.sw2) { g.lineWidth = ((c.sw || 0) + c.sw2) * u * 2; g.strokeStyle = c.sc2 || '#ffffff'; g.strokeText(str, tx, 0); }
        if (c.ex) { const n = Math.round(c.ex * u); g.fillStyle = c.exc || '#7c1a10'; for (let e = n; e > 0; e -= Math.max(1, u)) g.fillText(str, tx + e * .7, e); }
        if (glw) { g.save(); g.shadowColor = glw; g.fillStyle = glw; for (const q of [.5, .25]) { g.shadowBlur = size * q; g.fillText(str, tx, 0); } g.restore(); } else if (c.sh && !c.ex && !c.hs && !c.sw2) { g.shadowColor = `rgba(0,0,0,${c.sh})`; g.shadowBlur = size * .16; g.shadowOffsetY = size * .035; }
        if (c.sw) { g.lineWidth = c.sw * u * 2; g.strokeStyle = sc; g.strokeText(str, tx, 0); g.shadowColor = 'transparent'; }
        const paint = k => { if (c.g2 && k === c.color) { const q = g.createLinearGradient(0, -size * .5, 0, size * .5); q.addColorStop(0, k); q.addColorStop(1, c.g2); g.fillStyle = q; } else g.fillStyle = k; g.fillText(str, tx, 0); };
        if (c.hol && !(on && c.ta !== 'none' && col === c.hi)) hollow(g, str, tx, 0, size, Math.max(1.2, size * .022), col); else paint(col);
        if (fil > 0) { g.save(); g.shadowColor = 'transparent'; g.beginPath(); const ww = (w.w + 4) * fil; g.rect(L.rtl ? w.w / 2 + 2 - ww : -w.w / 2 - 2, -L.lh, ww, L.lh * 2); g.clip(); g.fillStyle = c.hi; g.fillText(str, tx, 0); g.restore(); }
        g.restore(); }
      x += (L.rtl ? -1 : 1) * (w.w + L.sp); cc += w.s.length; i++;
    }
  });
  boxes?.push({ id: c.id, cx, cy, w: (L.w + pad * 2.6 + 10) * s, h: (hh + pad) * s, r });
}

/* ---------- الصوت ---------- */
function envOf(m) { if (m.env || !m.audio) return m.env; const b = m.audio, n = Math.floor(b.sampleRate / 50), L = Math.floor(b.length / n), e = m.env = new Float32Array(L), pk = m.peaks = new Float32Array(L), d = b.getChannelData(0);
  for (let i = 0; i < L; i++) { let s = 0, p = 0; for (let j = i * n, z = j + n; j < z; j += 2) { const v = d[j]; s += v * v; const a = v < 0 ? -v : v; if (a > p) p = a; } e[i] = Math.sqrt(s / (n / 2)); pk[i] = p; } return e; }
function loudSegs(m, sens = 50, minSil = .35, pad = .1, a = 0, b = m.dur) {
  const e = envOf(m); if (!e) return []; const i0 = Math.floor(a * 50), i1 = Math.min(e.length, Math.ceil(b * 50)), s = Array.from(e.subarray(i0, i1)).sort((x, y) => x - y); if (!s.length) return [];
  const lo = s[Math.floor(s.length * .1)], hi = s[Math.floor(s.length * .95)], th = Math.max(.004, lo + (hi - lo) * (.03 + sens / 100 * .22)), out = [];
  for (let i = i0; i < i1; i++) if (e[i] > th) { const t = i / 50, z = out[out.length - 1]; if (z && t - z[1] < minSil) z[1] = t + .02; else out.push([t, t + .02]); }
  return out.filter(x => x[1] - x[0] > .08).map(([x, y]) => [Math.max(a, x - pad), Math.min(b, y + pad)]);
}
function findBeats(m) {
  const b = m.audio, sr = b.sampleRate, d = b.getChannelData(0), hop = Math.floor(sr / 100), n = Math.floor(b.length / hop), f = new Float32Array(n); let lp = 0, pr = 0; const k = 1 - Math.exp(-2 * Math.PI * 160 / sr);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop, z = j + hop; j < z; j++) { lp += k * (d[j] - lp); s += lp * lp; } const v = Math.log(1e-5 + s / hop); f[i] = i ? Math.max(0, v - pr) : 0; pr = v; }
  const mean = f.reduce((a, x) => a + x, 0) / n, g = f.map(x => Math.max(0, x - mean)); let best = 0, lag = 50; const N = Math.min(n, 6000);
  const ac = q => { let s = 0; for (let i = q; i < N; i++) s += g[i] * Math.max(g[i - q], g[i - q - 1] || 0, g[i - q + 1] || 0); return s / (N - q); };
  for (let q = 33; q <= 86; q++) { const s = ac(q) * (1 - Math.abs(Math.log2(q / 50)) * .35); if (s > best) { best = s; lag = q; } }
  let bp = 0, bl = lag, bs = -1; for (let l = lag - 1; l <= lag + 1; l += .05) for (let p = 0; p < l; p += 2) { let s = 0, c = 0; for (let x = p; x < n; x += l) { const i = Math.round(x); s += Math.max(g[i] || 0, g[i - 1] || 0, g[i + 1] || 0); c++; } s /= c; if (s > bs) { bs = s; bp = p; bl = l; } }
  const out = []; for (let x = bp; x < n; x += bl) out.push(x / 100); return { beats: out, bpm: Math.round(6000 / bl) };
}
const stretched = new Map();
function stretch(m, a, len, sp) { /* تغيير السرعة بدون تغيير طبقة الصوت */
  const key = [m.id, a.toFixed(3), len.toFixed(3), sp].join(); if (stretched.has(key)) return stretched.get(key);
  const b = m.audio, sr = b.sampleRate, N = 1024 * Math.max(1, Math.round(sr / 48000)), H = N / 2, S = 400, s0 = Math.floor(a * sr), sl = Math.floor(len * sr), ol = Math.max(1, Math.floor(sl / sp)), ch = b.numberOfChannels, out = new AudioBuffer({ length: ol, sampleRate: sr, numberOfChannels: ch });
  const win = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)), I = [...Array(ch)].map((_, c) => b.getChannelData(c)), O = [...Array(ch)].map((_, c) => out.getChannelData(c)), z = I[0]; let prev = s0;
  for (let o = 0; o < ol; o += H) { const want = s0 + Math.floor(o * sp); let at = want; if (o) { const ref = prev + H; let bs = -1e9; for (let q = -S; q <= S; q += 8) { let s = 0; for (let j = 0; j < H; j += 6) s += (z[want + q + j] || 0) * (z[ref + j] || 0); if (s > bs) { bs = s; at = want + q; } } }
    for (let c = 0; c < ch; c++) for (let j = o ? 0 : H; j < N && o + j - H < ol; j++) if (o + j - H >= 0) O[c][o + j - H] += (I[c][at + j - H] || 0) * win[j]; prev = at; }
  if (stretched.size > 60) stretched.delete(stretched.keys().next().value); stretched.set(key, out); return out;
}
/* صوت الفيديو يظهر في خانة صوت وهو نفس المقطع: أي قص أو سحب يمشي على الاثنين. lanes بتختار الخانة الفاضية */
const hasLane = c => { if (c.kind !== 'video' || c.vol <= 0 && !c.kf.some(k => k.vol > 0)) return false; const m = media.get(c.media); return !!(m && (m.audio || m.aerr || m.pend && m.hasA)); };
function lanes(make) {
  const o = new Map(), l = P.clips.filter(hasLane), au = P.tracks.filter(t => t.kind === 'audio'), real = P.clips.filter(c => c.kind === 'audio'), hit = (a, b) => a.start < b.start + b.dur - .01 && b.start < a.start + a.dur - .01;
  const main = l.filter(c => c.track === 'main'), rest = l.filter(c => c.track !== 'main'), free = (t, c, x) => !real.some(r => r.track === t.id && hit(r, c)) && !x.some(d => o.get(d.id) === t.id && hit(d, c));
  const all = main.length && au.find(t => main.every(c => free(t, c, [])));
  for (const c of [...main, ...rest]) { let t = c.track === 'main' ? all || au.find(t => free(t, c, [])) : au.find(t => free(t, c, l)); if (!t && make) { t = make(); au.push(t); } o.set(c.id, (t || au[0])?.id); }
  return o;
}
const isMuted = (c, L) => { if (P.tracks.some(t => t.solo)) { const on = id => P.tracks.find(t => t.id === id)?.solo; if (!on(c.track) && !(L?.has(c.id) && on(L.get(c.id)))) return true; } return isMuted0(c, L); };
const isMuted0 = (c, L) => !!(P.tracks.find(t => t.id === c.track)?.mute || L?.has(c.id) && P.tracks.find(t => t.id === L.get(c.id))?.mute);
const hasAudio = c => (c.kind === 'video' || c.kind === 'audio') && media.get(c.media)?.audio;
function speechMap(skip) { const o = [], L = lanes(); for (const c of P.clips) { if (c.id === skip || c.duck || !hasAudio(c) || c.vol < .05 || isMuted(c, L)) continue;
    for (const [a, b] of loudSegs(media.get(c.media), 55, .5, .1, c.in, c.in + c.dur * c.speed)) o.push([c.start + (a - c.in) / c.speed, c.start + (b - c.in) / c.speed]); }
  o.sort((a, b) => a[0] - b[0]); const r = []; for (const s of o) { const z = r[r.length - 1]; if (z && s[0] - z[1] < .7) z[1] = Math.max(z[1], s[1]); else r.push([...s]); } return r; }
let MIX = null; /* عقد الصوت الشغالة دلوقتي للميكسر */
const EQF = [['lowshelf', 90], ['peaking', 260], ['peaking', 1000], ['peaking', 3600], ['highshelf', 9500]];
function toneChain(ac, c, src, out) { let p = src; if (c.eq?.some(v => v)) c.eq.forEach((v, i) => { if (!v) return; const b = ac.createBiquadFilter(); b.type = EQF[i][0]; b.frequency.value = EQF[i][1]; b.Q.value = .9; b.gain.value = v; p.connect(b); p = b; }); if (c.cmp) { const d = ac.createDynamicsCompressor(), g = ac.createGain(), k = c.cmp / 100; d.threshold.value = -8 - k * 26; d.ratio.value = 1.5 + k * 5; d.knee.value = 14; d.attack.value = .006; d.release.value = .18; g.gain.value = Math.pow(10, k * 6 / 20); p.connect(d); d.connect(g); p = g; } p.connect(out); }
function schedule(ac, dest, from, at) {
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -2; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = .002; lim.release.value = .1; lim.connect(dest); const live = !(window.OfflineAudioContext && ac instanceof OfflineAudioContext), mast = ac.createGain(); mast.gain.value = P.mg ?? 1; mast.connect(lim); const buses = new Map(), bus = id => { if (!buses.has(id)) { const t = P.tracks.find(t => t.id === id) || {}, g = ac.createGain(), p = ac.createStereoPanner(); g.gain.value = t.g ?? 1; p.pan.value = t.pn || 0; g.connect(p); p.connect(mast); const o = { g, p }; if (live) { o.an = ac.createAnalyser(); o.an.fftSize = 512; p.connect(o.an); } buses.set(id, o); } return buses.get(id).g; }; if (live) MIX = { buses, mast }; const nodes = [], mains = mainClips(), L = lanes();
  for (const c of P.clips) try {
    if (!hasAudio(c) || c.vol <= 0 && !c.kf.some(k => k.vol > 0) || isMuted(c, L)) continue; const end = c.start + c.dur; if (end <= from + .01) continue;
    const m = media.get(c.media), s = Math.max(from, c.start); if (c.in >= m.audio.duration - .005) continue; const n = ac.createBufferSource(), g = ac.createGain();
    const A = audioOf(m, c), pf = Math.pow(2, ((c.pt || 0) + (VPT[c.vx] || 0)) / 12) * (c.pitch ? 1 : c.speed);
    if (Math.abs(pf - c.speed) > .003) { n.buffer = stretch(A, c.in, Math.max(.02, Math.min(c.dur * c.speed, A.audio.duration - c.in)), c.speed / pf); n.playbackRate.value = pf; n.start(Math.max(0, at + s - from), Math.max(0, (s - c.start) * pf), Math.max(.001, (end - s) * pf)); }
    else { n.buffer = A.audio; n.playbackRate.value = c.speed; n.start(Math.max(0, at + s - from), Math.max(0, c.in + (s - c.start) * c.speed), Math.max(.001, (end - s) * c.speed)); }
    const nx = c.track === 'main' ? mains[mains.indexOf(c) + 1] : null, fi = Math.max(c.fi, c.ov || 0, .008), fo = Math.max(c.fo, nx?.ov || 0, .008), sp = c.duck ? speechMap(c.id) : [];
    const D = t => { let v = 1; for (const [a, b] of sp) v = Math.min(v, 1 - (1 - c.duck) * clamp(Math.min((t - a + .25) / .25, (b + .4 - t) / .4), 0, 1)); return v; };
    const kv = c.kf.length && c.kf.some(k => k.vol !== undefined), V = t => Math.max(0, (kv ? pose(c, t - c.start).vol : c.vol) * clamp((t - c.start) / fi, 0, 1) * clamp((end - t) / fo, 0, 1) * D(t));
    const ts = [s, c.start + fi, end - fo, end, ...(kv ? c.kf.flatMap((k, i) => { const n = c.kf[i + 1]; return n ? [0, .001 / (n.t - k.t + .001), .2, .4, .6, .8].map(q => c.start + k.t + (n.t - k.t) * q) : [c.start + k.t]; }) : []), ...sp.flatMap(([a, b]) => [a - .25, a, b, b + .4])].filter(t => t >= s && t <= end).sort((a, b) => a - b);
    g.gain.setValueAtTime(V(s), at + s - from); for (const t of ts) if (t > s) g.gain.linearRampToValueAtTime(V(t), at + t - from);
    const vi = ac.createGain(); n.connect(vi); voxChain(ac, c, vi, g, at + s - from, end - s); toneChain(ac, c, g, bus(L.get(c.id) || c.track)); nodes.push(n);
  } catch (e) { console.warn('clip audio', e); }
  return () => { for (const n of nodes) try { n.stop(); } catch { } lim.disconnect(); };
}

/* ---------- إطارات المعاينة ---------- */
const Player = {
  els: new Map(), onready: null, noAC: false,
  key: (c, i) => c.id + '|' + i, mid: (c, i) => i ? c.media2 : c.media,
  get(c, i) { const m = media.get(this.mid(c, i)); if (!m) return null; const k = this.key(c, i); let e = this.els.get(k);
    if (e && e.mid !== m.id) { this.drop(k); e = null; }
    if (!e) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url; e = { v, mid: m.id }; this.els.set(k, e); const f = () => this.onready?.(); v.addEventListener('seeked', f); v.addEventListener('loadeddata', f); } return e; },
  drop(k) { const e = this.els.get(k); if (e) { e.v.pause(); e.v.removeAttribute('src'); e.v.load(); this.els.delete(k); } },
  sync(t, playing) { const keep = new Set(), L = playing ? lanes() : null;
    for (const c of P.clips) { if (c.kind !== 'video' && c.kind !== 'ba') continue; const on = activeAt(c, t), soon = !on && c.start > t && c.start - t < 1.5; if (!on && !soon) continue;
      for (const i of c.kind === 'ba' ? [0, 1] : [0]) { const m = media.get(this.mid(c, i)); if (m?.type !== 'video') continue; const { v } = this.get(c, i); keep.add(this.key(c, i));
        const want = clamp(on ? srcTime(c, t) : c.in, 0, Math.max(0, m.dur - .03));
        if (on && playing) { const r = clamp(c.speed, .0625, 16); if (v.playbackRate !== r) v.playbackRate = r; /* لو الصوت لسه بيتجهز أو المتصفح ما قدرش يفكه، شغل صوت الفيديو نفسه */
          const own = !i && m.type === 'video' && c.vol > 0 && !isMuted(c, L) && (!m.audio || this.noAC); if (v.muted === own) v.muted = !own; if (own) v.volume = clamp(c.vol, 0, 1);
          if (v.paused) v.play().catch(e => { if (e.name === 'NotAllowedError' && !v.muted) { v.muted = true; v.play().catch(() => { }); } }); if (Math.abs(v.currentTime - want) > .18 * Math.max(1, c.speed) && !v.seeking) v.currentTime = want; }
        else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > .012 && !v.seeking) v.currentTime = want; } } }
    for (const k of [...this.els.keys()]) if (!keep.has(k)) this.drop(k); },
  frame(c, t, i) { const m = media.get(Player.mid(c, i)); if (!m) return null; if (m.type === 'image') return { src: m.img, w: m.w, h: m.h };
    const e = Player.els.get(Player.key(c, i)); if (e && e.v.readyState >= 2) { const z = Math.min(1, 1600 / Math.max(m.w, m.h)); return { src: e.v, w: m.w, h: m.h, pw: Math.round(m.w * z), ph: Math.round(m.h * z) }; }
    const th = thumbAt(m, srcTime(c, t)); return th ? { src: th, w: m.w, h: m.h, pw: th.width, ph: th.height } : null; },
};

/* ---------- إطارات التصدير (دقيقة بالإطار) ---------- */
class Frames {
  constructor(maxSide) { this.max = maxSide; this.m = new Map(); this.now = new Map(); }
  async prep(t) { this.now.clear();
    for (const c of P.clips) { if (c.kind !== 'video' && c.kind !== 'ba' || !activeAt(c, t)) continue; for (const i of c.kind === 'ba' ? [0, 1] : [0]) { const m = media.get(Player.mid(c, i)); if (m?.type !== 'video') continue; const k = Player.key(c, i), want = clamp(srcTime(c, t), 0, m.dur - .001); let s = this.m.get(k);
        if (!s) { s = { end: c.start + c.dur }; this.m.set(k, s); const z = Math.min(1, this.max * Math.max(1, c.s) / Math.max(m.w, m.h)); s.w = Math.round(m.w * z); s.h = Math.round(m.h * z);
          if (m.vt) { s.it = new MB.CanvasSink(m.vt, { width: s.w, height: s.h, fit: 'fill', poolSize: 4 }).canvases(want); s.nx = (await s.it.next()).value; } else { s.v = document.createElement('video'); s.v.muted = true; s.v.src = m.url; await once(s.v, 'loadeddata'); } }
        if (s.it) { while (s.nx && (!s.cur || s.nx.timestamp <= want + .0005)) { s.cur = s.nx; s.nx = (await s.it.next()).value; } this.now.set(k, { src: s.cur?.canvas, w: m.w, h: m.h, pw: s.w, ph: s.h }); }
        else { if (Math.abs(s.v.currentTime - want) > .001) { s.v.currentTime = want; await once(s.v, 'seeked'); } this.now.set(k, { src: s.v, w: m.w, h: m.h, pw: s.v.videoWidth, ph: s.v.videoHeight }); } } }
    for (const [k, s] of this.m) if (s.end <= t) { s.it?.return(); this.m.delete(k); } }
  get = (c, t, i) => { const m = media.get(Player.mid(c, i)); if (m?.type === 'image') return { src: m.img, w: m.w, h: m.h }; const f = this.now.get(Player.key(c, i)); return f?.src ? f : null; };
  close() { for (const s of this.m.values()) s.it?.return(); this.m.clear(); }
}
async function loadFonts(l = P.clips) { const s = new Set(['800 40px "Cairo"']); for (const c of l) if (c.kind === 'text') s.add(`${c.w} 40px "${c.font}"`); else if (c.kind === 'mg') for (const w of [500, 600, 700, 800, 900]) s.add(`${w} 40px "${c.font}"`); await Promise.all([...s].map(f => document.fonts.load(f, 'أبجد Abc 123').catch(() => { }))); }
/* صوت AAC لازم لانستقرام: لو الجهاز ما بيكتبوش نحمل مشفر احتياطي */
let aacP = null; function needAac() { return aacP ??= (async () => { const o = { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }; if (await MB.canEncodeAudio('aac', o).catch(() => false)) return; await new Promise((ok, no) => { const e = document.createElement('script'); e.src = window.NOWEB ? 'lib/aac.min.js' : 'https://cdn.jsdelivr.net/npm/@mediabunny/aac-encoder@1.35.1/dist/bundles/mediabunny-aac-encoder.min.js'; e.onload = ok; e.onerror = no; document.head.append(e); }); MediabunnyAacEncoder.registerAacEncoder(); })().catch(e => { console.warn('aac', e); aacP = null; }); }
async function exportVideo({ w, h, fps, mbps, onp, stop, mb }) {
  if (!('VideoEncoder' in window)) throw new Error('المتصفح هذا ما يدعم التصدير، افتح البرنامج في كروم أو Edge');
  await loadFonts(); if (P.clips.some(c => c.rm)) await CUT.load(); const dur = total(), n = Math.max(1, Math.round(dur * fps)), cv = mk(w, h), g = cv.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high';
  const bitrate = Math.round(mbps * 1e6), vc = await MB.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width: w, height: h, bitrate }); if (!vc) throw new Error('الجهاز ما يقدر يصدر بهذي الدقة، جرب دقة أقل');
  const out = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() }), vs = new MB.CanvasSource(cv, { codec: vc, bitrate, keyFrameInterval: 2 }); out.addVideoTrack(vs, { frameRate: fps });
  let as = null, ac = null; if (P.clips.some(hasAudio)) { await needAac(); ac = await MB.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }); if (ac) { as = new MB.AudioBufferSource({ codec: ac, bitrate: 192000 }); out.addAudioTrack(as); } }
  await out.start(); const F = new Frames(Math.max(w, h));
  const ob = MBL.max; MBL.max = 16; MBL.off = !!mb;
  try {
    const audio = as ? (async () => { const o = new OfflineAudioContext(2, Math.ceil(dur * 48000), 48000); schedule(o, o.destination, 0, 0); await as.add(await o.startRendering()); as.close(); })() : null; audio?.catch(() => { });
    let last = performance.now(), acc = null;
    for (let i = 0; i < n; i++) { if (stop()) throw new Error('ألغي'); const t = i / fps; await F.prep(t); { const q = .5 / fps, N = mb && !P.clips.some(c => [c.start, c.start + c.dur].some(x => x > t && x <= t + q)) ? 8 : 1;
        if (N === 1) render(g, w, h, t, F.get); else { acc ??= mk(w, h); const a = acc.getContext('2d', { alpha: false }); for (let j = 0; j < N; j++) { render(g, w, h, t + q * j / N, F.get); a.globalAlpha = 1 / (j + 1); a.drawImage(cv, 0, 0); } g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.drawImage(acc, 0, 0); } } await vs.add(t, 1 / fps); if (performance.now() - last > 80) { onp(i / n); last = performance.now(); await new Promise(r => setTimeout(r)); } }
    vs.close(); await audio; await out.finalize(); onp(1); return { blob: new Blob([out.target.buffer], { type: 'video/mp4' }), vc, ac };
  } catch (e) { try { await out.cancel(); } catch { } throw e; } finally { F.close(); MBL.max = ob; MBL.off = false; }
}

/* ---------- تتبع التمويه ---------- */
async function trackBlur(c, t0, onp) {
  const mc = mainClips().filter(x => activeAt(x, t0)).pop(), m = mc && media.get(mc.media); if (!m?.vt || mc.kind !== 'video') throw new Error('حط المؤشر فوق مقطع فيديو أولا');
  const W = 420, H = Math.round(W * m.h / m.w), t1 = Math.min(c.start + c.dur, mc.start + mc.dur), step = .1, ts = []; for (let t = t0; t < t1; t += step) ts.push(t);
  const cv = mk(W, H), g = cv.getContext('2d', { willReadFrequently: true }), k0 = pose(c, t0 - c.start), tw = clamp(Math.round(c.bw * k0.s * W), 10, 160), th = clamp(Math.round(c.bh * k0.s * H), 8, 160);
  let x = Math.round((k0.x + .5) * W - tw / 2), y = Math.round((k0.y + .5) * H - th / 2), T = null, vx = 0, vy = 0, i = 0, lost = false; const kf = [];
  const gray = () => { const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(W * H); for (let j = 0; j < o.length; j++) o[j] = d[j * 4] * .3 + d[j * 4 + 1] * .59 + d[j * 4 + 2] * .11; return o; };
  const cut = (I, X, Y) => { const o = new Float32Array(tw * th); let s = 0; for (let b = 0; b < th; b++) for (let a = 0; a < tw; a++) { const v = I[(clamp(Y + b, 0, H - 1)) * W + clamp(X + a, 0, W - 1)]; o[b * tw + a] = v; s += v; } s /= o.length; let q = 0; for (let j = 0; j < o.length; j++) { o[j] -= s; q += o[j] * o[j]; } q = Math.sqrt(q) || 1; for (let j = 0; j < o.length; j++) o[j] /= q; return o; };
  const sc = (I, X, Y) => { const p = cut(I, X, Y); let s = 0; for (let j = 0; j < p.length; j++) s += p[j] * T[j]; return s; };
  for await (const f of new MB.CanvasSink(m.vt, { width: W, height: H, fit: 'fill' }).canvasesAtTimestamps(ts.map(t => srcTime(mc, t)))) {
    if (!f) { i++; continue; } g.drawImage(f.canvas, 0, 0); const I = gray();
    if (!T) T = cut(I, x, y);
    else { let bs = -2, bx = x, by = y; const px = Math.round(x + vx), py = Math.round(y + vy); for (let b = -20; b <= 20; b += 4) for (let a = -28; a <= 28; a += 4) { const s = sc(I, px + a, py + b); if (s > bs) { bs = s; bx = px + a; by = py + b; } }
      const ox = bx, oy = by; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const s = sc(I, ox + a, oy + b); if (s > bs) { bs = s; bx = ox + a; by = oy + b; } }
      if (bs < .45) { lost = true; break; } vx = (bx - x) * .7; vy = (by - y) * .7; x = bx; y = by; const N = cut(I, x, y); if (bs > .75) for (let j = 0; j < T.length; j++) T[j] = T[j] * .85 + N[j] * .15; }
    kf.push({ t: ts[i] - c.start, x: (x + tw / 2) / W - .5, y: (y + th / 2) / H - .5, s: k0.s, r: k0.r, o: 1 }); i++; onp?.(i / ts.length); if (i % 4 === 0) await new Promise(r => setTimeout(r));
  }
  return { kf, lost, until: ts[Math.max(0, i - 1)] };
}

/* ---------- تحسين تلقائي ---------- */
function autoAdj(src, w, h) {
  const c = mk(96, 96 * h / w), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, L = []; let r = 0, b = 0, s = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const R = d[i], G = d[i + 1], B = d[i + 2], y = (.2126 * R + .7152 * G + .0722 * B) / 255; L.push(y); if (y > .15 && y < .9) { r += R; b += B; } s += (Math.max(R, G, B) - Math.min(R, G, B)) / 255; n++; }
  L.sort((a, b) => a - b); const q = p => L[Math.floor(p * (L.length - 1))], med = q(.5), sp = q(.97) - q(.03), v = (x, a, z) => Math.round(clamp(x, a, z));
  return { br: v((.46 - med) * 90, -20, 32), co: v((.82 - sp) * 70, -5, 35), sa: v((.24 - s / n) * 110, 0, 26), te: v((b - r) / Math.max(1, r + b) * 160, -18, 18), sh: q(.1) < .06 ? 18 : 6, sp: 18 };
}

/* قياس علو الصوت بمعيار المنصات (LUFS): فلتر K ثم متوسط الأجزاء المسموعة */
function lufs(b, a = 0, z = b.duration) {
  const sr = b.sampleRate, i0 = Math.floor(a * sr), i1 = Math.min(b.length, Math.ceil(z * sr)), hop = Math.floor(sr * .1), n = Math.floor((i1 - i0) / hop), E = new Float64Array(Math.max(0, n));
  const f1 = 1681.974, G = 3.99984, Q = .70717, K = Math.tan(Math.PI * f1 / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, .49966), a0 = 1 + K / Q + K * K, A = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], K2 = Math.tan(Math.PI * 38.1355 / sr), q2 = .50033, d0 = 1 + K2 / q2 + K2 * K2, B = [1, -2, 1, 2 * (K2 * K2 - 1) / d0, (1 - K2 / q2 + K2 * K2) / d0];
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), w = b.numberOfChannels === 1 ? 2 : 1; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0; for (let k = 0; k < n; k++) { let e = 0; for (let i = i0 + k * hop, g = i + hop; i < g; i++) { const x = d[i], y = A[0] * x + A[1] * x1 + A[2] * x2 - A[3] * y1 - A[4] * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; const v = B[0] * y + B[1] * u1 + B[2] * u2 - B[3] * v1 - B[4] * v2; u2 = u1; u1 = y; v2 = v1; v1 = v; e += v * v; } E[k] += e / hop * w; } }
  const bl = []; for (let k = 0; k + 3 < n; k++) bl.push((E[k] + E[k + 1] + E[k + 2] + E[k + 3]) / 4); const L = e => -.691 + 10 * Math.log10(e + 1e-12), m = l => l.reduce((p, e) => p + e, 0) / l.length; let l = bl.filter(e => L(e) > -70); if (!l.length) return -Infinity; const th = L(m(l)) - 10; l = l.filter(e => L(e) > th); return L(m(l));
}
