// Dźwięk: silnik liczony z zapłonów, opony, turbo, pilot z nagrań (audio/pilot.mp3) i muzyka (audio/*.mp3).
window.Sound = (function () {
'use strict';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// [początek, długość] w sekundach w pliku pilot.mp3
const CLIP = {"L1":[0.1,0.906],"L1l":[1.126,1.157],"L2":[2.403,0.73],"L2l":[3.253,0.946],"L3":[4.319,0.805],"L3l":[5.244,0.997],"L4":[6.36,0.77],"L4l":[7.25,0.988],"L5":[8.358,0.759],"L5l":[9.238,0.966],"L6":[10.323,0.729],"L6l":[11.173,0.929],"Ls":[12.221,1.359],"R1":[13.701,0.9],"R1l":[14.721,1.181],"R2":[16.022,0.728],"R2l":[16.87,0.986],"R3":[17.977,0.759],"R3l":[18.856,1.009],"R4":[19.985,0.718],"R4l":[20.823,0.976],"R5":[21.918,0.732],"R5l":[22.77,0.975],"R6":[23.865,0.717],"R6l":[24.703,1.012],"Rs":[25.835,1.321],"hopa":[27.276,0.549],"szczyt":[27.945,0.946],"asfalt":[29.011,1.028],"szuter":[30.159,1.042],"śnieg":[31.32,0.598],"lód":[32.039,1.062],"błoto":[33.221,0.562],"bród":[33.903,1.019],"beton":[35.042,1.148],"ubity":[36.31,1.053],"kamienisty":[37.483,1.013],"piasek":[38.615,0.861],"ziemia":[39.596,0.917],"esy":[40.633,0.903],"rondo":[41.657,0.78],"mostek":[42.557,1.014],"tight":[43.691,0.615],"junc":[44.426,0.896],"offc":[45.442,0.893],"kałuża":[46.455,1.142],"brama":[47.717,0.87],"szykana":[48.707,0.761],"zjazd":[49.588,0.946],"into":[50.654,0.624],"c3":[51.398,0.573],"c2":[52.091,0.535],"c1":[52.746,0.536],"go":[53.402,1.005],"hit":[54.527,0.693],"big":[55.34,0.82],"back":[56.28,1.482],"wrong":[57.882,1.531],"fin1":[59.533,2.239],"fin2":[61.892,2.049],"svc":[64.061,2.35],"d60":[66.531,0.617],"d80":[67.268,0.565],"d100":[67.953,0.787],"d120":[68.86,0.82],"d150":[69.801,0.853],"d200":[70.774,0.71],"d250":[71.604,0.788],"d300":[72.512,0.785],"d400":[73.418,0.779]};
const LOOP = { odcinek: 55.81395348837209, menu: 51.42857142857143 }; // długość pętli; plik ma po pół sekundy zakładki z obu stron
let AC = null, B = null, vol = { mus: 55, sfx: 80, voc: 90 }, voice = null, tune = '', tracks = {}, engKey = '', E = null, talkEnd = 0;

// --- silnik: pętle o stałych obrotach, przepuszczone przez rezonanse wydechu ---
const RPM = [1300, 2100, 3300, 4900, 6900];
function engineLoop(sr, cyl, rpm, load, rally) {
  const per = 120 / rpm * sr, cyc = Math.max(6, Math.round(1.1 * sr / per)), N = Math.round(per * cyc), x = new Float32Array(N), amp = [], off = []; let sd = cyl * 97 + 13; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < cyl; k++) { amp.push(.68 + rnd() * .64); off.push((rnd() - .5) * (cyl === 5 ? .09 : .05)); }
  const gap = per / cyl, t1 = sr * (load ? .0006 : .0011), t2 = sr * (load ? .003 : .0045);
  for (let c = 0; c < cyc; c++) for (let k = 0; k < cyl; k++) { const s = (c + (k + off[k]) / cyl) * per, a = amp[k] * (.88 + rnd() * .24), n = Math.min(gap * 2.2, sr * .03) | 0; let lp = 0; for (let i = 0; i < n; i++) { const e = i / t1, w = e * Math.exp(1 - e) - .42 * (i / t2) * Math.exp(1 - i / t2); lp += (rnd() * 2 - 1 - lp) * .5; const j = Math.floor(s + i + N) % N; x[j] += a * (w + lp * (load ? .5 : .16) * Math.exp(-i / (t2 * .8))); } }
  // [Hz, dobroć, głośność]: tłumik, rura, dolot, blacha
  const F = load ? [[88, 2, .5], [172, 2.6, .6], [330, 2.6, .85], [610, 2.6, 1.15], [1150, 2.4, 1.35], [2300, 2, rally ? 1.3 : .7], [3900, 1.8, rally ? .9 : .35]] : [[80, 2, .7], [150, 2.6, .8], [290, 2.8, .75], [520, 2.8, .6], [1000, 2.6, .4], [2100, 2, .16]], y = new Float32Array(N);
  for (const [f, q, g] of F) { const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) { const o = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = o; if (r) y[i] += o * g; } }
  let e = 0; for (let i = 0; i < N; i++) { y[i] += x[i] * .1; e += y[i] * y[i]; } e = Math.sqrt(e / N) || 1; const dr = load ? (rally ? 2.6 : 1.7) : 1.1; for (let i = 0; i < N; i++) y[i] = Math.tanh(y[i] / e * .5 * dr) / Math.sqrt(dr) * (load ? 1 : .85);
  return y;
}
const buf = d => { const b = AC.createBuffer(1, d.length, AC.sampleRate); b.getChannelData(0).set(d); return b; };
const gain = (v, to) => { const g = AC.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const filt = (t, f, q, to) => { const b = AC.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
const loop = (b, to, rate = 1) => { const s = AC.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * b.duration); return s; };
function engine(e) { // e: { cyl, rev, turbo, rally }
  if (!B) return; const k = [e.cyl, e.rally].join(); if (k === engKey) return; engKey = k; if (E) for (const l of E.L) for (const s of [l.on[0], l.off[0]]) { try { s.stop(); } catch (_) {} s.disconnect(); }
  const L = RPM.map(r => { const mk = ld => { const g = gain(0, B.eIn), s = loop(buf(engineLoop(AC.sampleRate, e.cyl, r, ld, e.rally)), g); return [s, g]; }; return { r, on: mk(1), off: mk(0) }; }); E = { L, rpm: 1100, load: 0, boost: 0, gas: 0, gear: 1, cut: 0 };
}
// --- nawierzchnie: pętle składane z pojedynczych zdarzeń, żeby było słychać kamyki, a nie szum ---
const petlaZ = (sr, sek, f) => { const n = sr * sek | 0, d = new Float32Array(n), R = Math.random; f(d, n, R, (i, v) => { d[((i % n) + n) % n] += v; }); let m = 0; for (let i = 0; i < n; i++) m += d[i] * d[i]; const k = .16 / Math.sqrt(m / n || 1); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * k * 1.1); return d; };
const NAW = {
  // kamienie i piach o blachę podwozia: suche trzaski z szumu (bez czystych tonów, bo te grają jak ksylofon),
  // wszystkie przez tę samą, mocno wytłumioną blachę, więc różnią się siłą i twardością, a nie wysokością dźwięku
  blacha: sr => petlaZ(sr, 4, (d, n, R, add) => {
    const x = new Float32Array(n), tr = (ile, a0, a1, p, t0, t1, tw0, tw1) => { for (let k = 0; k < ile; k++) { const s = R() * n | 0, a = a0 + (a1 - a0) * R() ** p, w = sr * (t0 + (t1 - t0) * R()), tw = tw0 + (tw1 - tw0) * R(); let l = 0; for (let i = 0; i < w * 6; i++) { l += (R() * 2 - 1 - l) * tw; x[(s + i) % n] += l * a * Math.exp(-i / w) / Math.sqrt(tw); } } };
    tr(7000, .01, .12, 2, .0003, .0012, .5, 1); tr(700, .08, .7, 3, .0006, .003, .3, .85); tr(46, .6, 1.5, 2, .004, .011, .06, .16);
    for (let i = 0; i < n; i++) d[i] = x[i] * .55;
    for (const [f, q, g] of [[330, 1.6, .9], [780, 2, .7], [1650, 1.8, .6], [3100, 1.5, .5]]) { const o = 6.2832 * f / sr, al = Math.sin(o) / 2 / q, a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(o) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let k = -2000; k < n; k++) { const v = x[(k + n) % n], y = b0 * (v - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; if (k >= 0) d[k] += y * g * 1.6; } } }),
  // zgrzyt kamyków miażdżonych pod oponą: gęste, suche trzaski, zbite w grudy
  zgrzyt: sr => petlaZ(sr, 3, (d, n, R, add) => {
    for (let g = 0; g < 150; g++) { const s0 = R() * n, dl = sr * (.02 + .05 * R()), A = .3 + .7 * R(); for (let k = 0; k < 16; k++) { const s = s0 + R() * dl | 0, a = A * R() ** 2, w = sr * (.0012 + .004 * R()), q = 6.2832 * (650 + 1900 * R()) / sr; let y = 0, z = 0; const r = Math.exp(-q * .38); for (let i = 0; i < w * 5; i++) { const x = (R() * 2 - 1) * Math.exp(-i / w), o = x + 2 * r * Math.cos(q) * y - r * r * z; z = y; y = o; add(s + i, o * a * .4); } } } }),
  // błoto mlaska: opona zasysa i puszcza; pasmo jedzie w górę, na końcu pyknięcie
  mlask: sr => petlaZ(sr, 3, (d, n, R, add) => {
    for (let k = 0; k < 30; k++) { const s = (k + R() * .8) / 30 * n | 0, L = sr * (.05 + .07 * R()) | 0, a = .5 + .5 * R(), f0 = 260 + 160 * R(), f1 = 850 + 700 * R(); let y = 0, z = 0; for (let i = 0; i < L; i++) { const u = i / L, q = 6.2832 * (f0 + (f1 - f0) * u * u) / sr, r = Math.exp(-q * .32), o = (R() * 2 - 1) + 2 * r * Math.cos(q) * y - r * r * z; z = y; y = o; add(s + i, o * a * .16 * Math.sin(3.1416 * Math.pow(u, 1.8))); } const w = sr * .007; let l = 0; for (let i = 0; i < w * 5; i++) { l += (R() * 2 - 1 - l) * .14; add(s + L + i, l * a * 2.4 * Math.exp(-i / w)); } } }),
  // woda spod kół: nierówny strumień i drobne pluśnięcia
  chlust: sr => petlaZ(sr, 3, (d, n, R, add) => {
    for (let k = 0; k < 42; k++) { const s = R() * n | 0, L = sr * (.08 + .2 * R()) | 0, a = .15 + .5 * R() * R(); let l = 0, l2 = 0; for (let i = 0; i < L; i++) { const u = i / L, x = R() * 2 - 1; l += (x - l) * .5; l2 += (x - l2) * .06; add(s + i, (l - l2) * a * Math.min(1, u * 9) * (1 - u) ** 1.6); } }
    for (let k = 0; k < 500; k++) { const s = R() * n | 0, a = .5 * R() * R(), w = sr * (.002 + .005 * R()), tw = .25 + .5 * R(); let l = 0; for (let i = 0; i < w * 5; i++) { l += (R() * 2 - 1 - l) * tw; add(s + i, l * a * Math.min(1, i / w * 2) * Math.exp(-i / w)); } } }),
  // pisk opon: guma łapie i puszcza asfalt kilkadziesiąt razy na sekundę, a szum tego szarpania dudni w oponie. Bez czystych tonów, bo te piszczą jak mysz
  pisk: sr => petlaZ(sr, 3, (d, n, R) => {
    const x = new Float32Array(n); let f = 0, a = 0, w = 0; for (let i = 0; i < n; i++) { if (--f <= 0) { f = sr / (52 + 46 * R()); a = .35 + .65 * R(); w = f; } const u = 1 - f / w; x[i] = (R() * 2 - 1) * (.28 + a * Math.exp(-u * 3.2) * Math.min(1, u * 14)); }
    for (let i = 0; i < n; i++) d[i] = x[i] * .1;
    for (const [fr, q, g] of [[390, 5, .75], [640, 7, 1.15], [930, 7, .85], [1450, 4, .45], [2300, 2.5, .22]]) { const o = 6.2832 * fr / sr, al = Math.sin(o) / 2 / q, a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(o) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let k = -4000; k < n; k++) { const v = x[(k + n) % n], y = b0 * (v - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; if (k >= 0) d[k] += y * g * Math.sqrt(q); } } }),
};
function noiseBuf(f) { const n = AC.sampleRate * 2, d = new Float32Array(n); f(d, n); return buf(d); }

function build() {
  const out = gain(1), cmp = AC.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 5; cmp.attack.value = .004; cmp.release.value = .16; out.connect(cmp).connect(AC.destination);
  const sfx = gain(0, out), mus = gain(0, out), voc = gain(0, out), ui = gain(0, out); // ui: warsztat, słychać go w menu, gdy efekty jazdy milczą
  const white = noiseBuf((d, n) => { for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }), stones = noiseBuf((d, n) => { let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * .35; d[i] = l * .5; } for (let k = 0; k < 420; k++) { const s = Math.random() * n | 0, a = Math.random() ** 2 * .9, w = 40 + Math.random() * 160, f = .08 + Math.random() * .35; for (let i = 0; i < w * 4; i++) d[(s + i) % n] += Math.sin(i * f) * a * Math.exp(-i / w); } });
  // pogłos tunelu i ulicy
  const ir = AC.createBuffer(2, AC.sampleRate * 1.3, AC.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { l += (Math.random() * 2 - 1 - l) * .45; d[i] = l * Math.exp(-i / AC.sampleRate / .3); } } const rv = AC.createConvolver(); rv.buffer = ir; rv.connect(sfx); const wet = gain(0, rv);
  const eOut = gain(.9, sfx); eOut.connect(wet); const hp = filt('highpass', 85, .7, eOut), e1 = filt('peaking', 190, .7, hp), e2 = filt('peaking', 720, .6, e1), eq = filt('peaking', 1900, .7, e2); e1.gain.value = -7; e2.gain.value = 6; eq.gain.value = 8; /* głośnik telefonu nie gra basu, warkot musi siedzieć w środku pasma */ const lp = filt('lowpass', 6000, .6, eq), eIn = gain(1, lp);
  const nz = (b, t, f, q) => { const g = gain(0, sfx), fl = filt(t, f, q, g); loop(b, fl); return [fl, g]; };
  const osc = (t, f, fl) => { const g = gain(0, sfx), o = AC.createOscillator(); o.type = t; o.frequency.value = f; o.connect(fl ? filt('lowpass', fl, .7, g) : g); o.start(); return [o, g]; };
  const pn = (n, t, f, q) => { const g = gain(0, sfx), a = [{ playbackRate: { setTargetAtTime() {} } }, g]; setTimeout(() => { a[0] = loop(buf(NAW[n](AC.sampleRate)), filt(t, f, q, g)); }, 500 + 180 * pn.i++); return a; }; pn.i = 0; // liczone po kolei, żeby start gry się nie zaciął
  B = { blacha: pn('blacha', 'highpass', 260, .5), zgrzyt: pn('zgrzyt', 'highpass', 240, .5), mlask: pn('mlask', 'highpass', 160, .5), chlust: pn('chlust', 'highpass', 300, .5), pisk: pn('pisk', 'lowpass', 3000, .6), pis: 0, out, ui, sfx, mus, voc, wet, eIn, lp, eOut, white, road: nz(stones, 'bandpass', 700, .4), spray: nz(stones, 'highpass', 1500, .4), skid: nz(white, 'bandpass', 1500, 5), slip: nz(white, 'bandpass', 900, .8), wind: nz(white, 'lowpass', 420, .3), rain: nz(white, 'highpass', 2600, .4), hiss: nz(white, 'bandpass', 5200, 2.5), whine: osc('sawtooth', 300, 2600), turbo: osc('sine', 5000) };
}
async function fetchBuf(n) { const r = await fetch('audio/' + n + '.mp3'); if (!r.ok) throw Error(n); const a = await r.arrayBuffer(); return new Promise((ok, no) => { const p = AC.decodeAudioData(a, ok, no); if (p && p.catch) p.catch(no); }); }
// iPhone: zwykły element audio przełącza stronę w tryb odtwarzania, więc przełącznik wyciszenia nie zabiera dźwięku
let keep = null; function silent() { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} if (keep) { if (keep.paused) keep.play().catch(() => {}); return; } try { const n = 4000, w = new Uint8Array(44 + n), v = new DataView(w.buffer), s = (o, t) => { for (let i = 0; i < t.length; i++) w[o + i] = t.charCodeAt(i); }; s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); w.fill(128, 44); let b = ''; for (const c of w) b += String.fromCharCode(c); keep = new Audio('data:audio/wav;base64,' + btoa(b)); keep.loop = true; keep.setAttribute('playsinline', ''); keep.play().catch(() => {}); } catch (e) {} }
function init() { if (AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); build(); } catch (e) { AC = null; B = null; return; } fetchBuf('pilot').then(b => { voice = b; }).catch(() => {}); play(tune || 'menu'); }
// wołane z dotknięcia, kliknięcia lub klawisza
function unlock() { silent(); init(); if (AC && AC.state !== 'running') AC.resume().catch(() => {}); }

// --- muzyka ---
function play(n) { tune = n; if (!AC) return; for (const k in tracks) { const t = tracks[k]; if (t.g) t.g.gain.setTargetAtTime(k === n ? 1 : 0, AC.currentTime, k === n ? .25 : .5); }
  if (n && !tracks[n]) { const t = tracks[n] = {}; fetchBuf(n).then(b => { t.g = gain(0, B.mus); const s = AC.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .5; s.loopEnd = .5 + LOOP[n]; s.connect(t.g); s.start(0, .5); t.g.gain.setTargetAtTime(tune === n ? 1 : 0, AC.currentTime, .25); }).catch(() => { delete tracks[n]; }); } }

// --- pilot ---
let talk = [];
function hush() { for (const s of talk) try { s.stop(); } catch (e) {} talk = []; talkEnd = 0; }
function say(keys, now) { if (!AC || !voice || AC.state !== 'running') return false; const t0 = AC.currentTime; if (now) hush(); let t = Math.max(t0 + .02, talkEnd); if (t - t0 > 2.2) return false; talk = talk.filter(s => s.end > t0);
  for (const k of keys) { const c = CLIP[{ mokry: 'asfalt', piaszczysty: 'piasek' }[k] || k]; if (!c) continue; const s = AC.createBufferSource(); s.buffer = voice; s.connect(B.voc); s.start(t, Math.max(0, c[0] - .01), c[1] + .04); t += c[1] - .01; s.end = t; talk.push(s); } talkEnd = t; return true; }

// --- pojedyncze odgłosy ---
function burst(v, type, f, q, d, to) { if (!B) return; const t = AC.currentTime, s = AC.createBufferSource(), g = gain(0, to || B.sfx); s.buffer = B.white; s.connect(filt(type, f, q, g)); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.start(t, Math.random()); s.stop(t + d + .05); }
function thump(v, f, d) { if (!B) return; const t = AC.currentTime, o = AC.createOscillator(), g = gain(0, B.sfx); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .4, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); o.start(t); o.stop(t + d + .05); }
const bang = (v, f = 240) => { burst(v, 'lowpass', f * 4, .5, .3); thump(v, f * .5, .28); if (f > 200) burst(v * .5, 'bandpass', 2600, 3, .22); };
const splash = m => { burst(.75 * m, 'lowpass', 1500, .5, .75); burst(.6 * m, 'bandpass', 3200, .6, .9); thump(.5 * m, 110, .22); };
// warsztat: klucz udarowy (koła, hamulce, zawieszenie) albo wkrętarka
function warsztat(typ) {
  if (!B || AC.state !== 'running') return; const t0 = AC.currentTime + .02; B.cicho = t0 + 1.75; const kl = typ === 'klucz', o = AC.createOscillator(), o2 = AC.createOscillator(), g = gain(0, filt('lowpass', kl ? 1900 : 3400, .8, B.ui)); o.type = 'sawtooth'; o2.type = kl ? 'square' : 'triangle'; o.connect(g); o2.connect(g);
  const n = kl ? 3 : 2, d = kl ? .42 : .62, p = kl ? .56 : .86; for (let i = 0; i < n; i++) { const a = t0 + i * p, hi = kl ? 170 : 540; for (const [q, m] of [[o, 1], [o2, kl ? .5 : 2.02]]) { q.frequency.setValueAtTime(hi * m * .35, a); q.frequency.linearRampToValueAtTime(hi * m, a + .09); q.frequency.linearRampToValueAtTime(hi * m * (kl ? .8 : .62), a + d); } g.gain.setValueAtTime(.0001, a); g.gain.linearRampToValueAtTime(kl ? .2 : .17, a + .04); g.gain.setValueAtTime(kl ? .2 : .17, a + d - .05); g.gain.linearRampToValueAtTime(.0001, a + d);
    // klucz: gęste metaliczne uderzenia; wkrętarka: na końcu terkocze sprzęgło
    const od = kl ? .07 : d - .17, ile = kl ? 13 : 6; for (let k = 0; k < ile; k++) { const s = AC.createBufferSource(), v = gain(0, B.ui), t = a + od + k * .027; s.buffer = B.white; s.connect(filt('bandpass', kl ? 2300 + (k % 3) * 320 : 1700, kl ? 4 : 6, v)); v.gain.setValueAtTime(kl ? 1.5 : .8, t); v.gain.exponentialRampToValueAtTime(.001, t + (kl ? .03 : .018)); s.start(t, Math.random()); s.stop(t + .04); } }
  o.start(t0); o2.start(t0); o.stop(t0 + n * p + .1); o2.stop(t0 + n * p + .1);
}
function beep(f, l) { if (!B) return; const t = AC.currentTime, o = AC.createOscillator(), g = gain(0, B.sfx); o.frequency.value = f; g.gain.setValueAtTime(.22, t); g.gain.exponentialRampToValueAtTime(.001, t + l); o.connect(g); o.start(t); o.stop(t + l); }

// s: { run, race, car, gas, eng, rain, zone, inside, paused }
let lastT = 0;
function update(s) {
  if (!B || AC.state !== 'running') return; const t = AC.currentTime, dt = clamp(t - lastT, .001, .1); lastT = t; const set = (p, v, k = .05) => p.setTargetAtTime(v, t, k), c = s.car, talking = talkEnd > t;
  set(B.sfx.gain, s.run ? vol.sfx / 100 * .8 : 0, .1); set(B.ui.gain, vol.sfx / 100, .03); set(B.voc.gain, vol.voc / 100 * .9); set(B.mus.gain, Math.pow(vol.mus / 100, 1.5) * (s.paused ? .35 : s.race ? (talking ? .62 : 1.15) : 1.5) * (t < B.cicho ? .35 : 1), .12);
  if (!s.run || !E) return; const e = s.eng, v = c.speed || 0, on = c.on ? 1 : 0, gas = s.gas, r0 = 1050 + clamp(c.rpm, 0, 1.1) * 6300 * (e.rev || 1);
  if (c.gear !== E.gear) { if (c.gear > E.gear && gas > .4) { E.cut = .09; if (e.rally) { burst(.3, 'bandpass', 420, .8, .1); thump(.22, 150, .07);  } } E.gear = c.gear; } E.cut = Math.max(0, E.cut - dt);
  E.rpm += (r0 - E.rpm) * Math.min(1, dt * 16); E.load += ((E.cut > 0 ? .05 : gas) - E.load) * Math.min(1, dt * 14); const rpm = E.rpm, ld = E.load;
  for (let i = 0; i < E.L.length; i++) { const l = E.L[i], a = E.L[i - 1], b = E.L[i + 1], x = Math.log(rpm); let w = 1; if (a && rpm < l.r) w = clamp((x - Math.log(a.r)) / (Math.log(l.r) - Math.log(a.r)), 0, 1); if (b && rpm > l.r) w = clamp((Math.log(b.r) - x) / (Math.log(b.r) - Math.log(l.r)), 0, 1); w = Math.sin(w * Math.PI / 2); for (const q of [l.on, l.off]) set(q[0].playbackRate, rpm / l.r, .02); set(l.on[1].gain, w * Math.sqrt(ld) * .36, .025); set(l.off[1].gain, w * Math.sqrt(1 - ld) * .27, .03); }
  const n = clamp(rpm / 7300, 0, 1.1); set(B.lp.frequency, (s.inside ? 1500 : 2600) + ld * (s.inside ? 2600 : 6500) * (.35 + n)); set(B.eOut.gain, .62 + n * .3 + ld * .22);
  // turbo: gwizd, syczenie przy odpuszczeniu, strzały z wydechu
  if (e.turbo) { const want = gas * smooth(.3, .75, n); E.boost += (want - E.boost) * Math.min(1, dt * (want > E.boost ? 2.6 : 6)); set(B.turbo[0].frequency, 3200 + E.boost * 4300); set(B.turbo[1].gain, E.boost * E.boost * .022); set(B.hiss[1].gain, E.boost * .035); if (E.gas > .5 && gas < .25 && E.boost > .45) { const q = E.boost; for (let k = 0; k < 6; k++) setTimeout(() => burst(.2 * q * (1 - k * .13), 'bandpass', 2700 - k * 260, 1.6, .055), k * 36); } }
  E.gas = gas;
  set(B.whine[0].frequency, 120 + v * 31); set(B.whine[1].gain, e.rally ? Math.min(.05, v * .0016) * (.35 + ld * .65) : 0);
  const ks = Sim.KIN[c.surf], hard = ks === 1, snow = ks > 2 && ks < 6, wetS = ks > 5; set(B.road[0].frequency, 380 + v * 22); set(B.road[1].gain, on * Math.min(1, v / 36) * (hard ? .16 : snow ? .34 : wetS ? .3 : ks === 0 ? .32 : .6)); set(B.spray[1].gain, on * Math.min(1, v / 40 + (c.slide || 0) * .7) * (hard ? 0 : wetS ? .14 : snow ? .16 : ks === 0 ? .1 : .3) * (v > 3 ? 1 : 0));
  { // nawierzchnia: szuter dzwoni o blachę i chrzęści pod oponą, błoto mlaska i chlapie, asfalt piszczy
    const zr = ks === 0 ? 1 : ks === 2 ? .22 : 0, mk = Math.max(Sim.env.wet, s.rain), kr = Math.min(1, v / 26), sl2 = clamp((c.slide || 0) + (c.spin || 0) * .5, 0, 1.2);
    set(B.blacha[0].playbackRate, .72 + kr * .5); set(B.blacha[1].gain, on * zr * (.05 * smooth(1, 5, v) + .5 * kr * kr + .45 * sl2 * smooth(1, 8, v) + .25 * clamp(c.spin || 0, 0, 1)), .06);
    set(B.zgrzyt[0].playbackRate, .6 + kr * .75); set(B.zgrzyt[1].gain, on * zr * (.55 * smooth(.3, 5, v) * (1 - .35 * kr) + .4 * sl2 * smooth(1, 8, v)), .06);
    const bl = ks === 6 ? 1 : ks === 7 ? .3 : ks === 0 || ks === 2 ? .35 * smooth(.45, .9, mk) : 0, wo = ks === 7 ? 1.3 : ks === 6 ? .8 : (ks === 1 ? .5 : .5) * smooth(.4, .9, mk);
    set(B.mlask[0].playbackRate, .62 + kr * .7); set(B.mlask[1].gain, on * bl * (.62 * smooth(.5, 5, v) + .4 * sl2 * smooth(1, 6, v)), .06);
    set(B.chlust[0].playbackRate, .8 + kr * .45); set(B.chlust[1].gain, on * wo * (.62 * smooth(3, 22, v) + .3 * sl2 * smooth(2, 8, v)), .06);
    const bocz = Math.abs(c.ay || 0) / 9.8, pi = hard ? on * smooth(4, 9, v) * clamp(.8 * smooth(.5, .95, bocz) + .9 * smooth(.09, .32, Math.abs(c.beta || 0)) + .8 * smooth(.15, .7, c.spin || 0), 0, 1) * (1 - .8 * smooth(.3, .75, mk)) : 0; B.pis += (pi - B.pis) * Math.min(1, dt * (pi > B.pis ? 11 : 7));
    set(B.pisk[0].playbackRate, .84 + B.pis * .16 + Math.min(.1, v * .0025), .04); set(B.pisk[1].gain, B.pis * .62, .03); }
  if (c.tarka && !(t < B.tarT)) { B.tarT = t + clamp(.8 / Math.max(6, v), .022, .1); const m = .7 + c.tarka * .5; burst(m * .8, 'lowpass', 260 + v * 6, 1.4, .05); burst(m * 3.2, 'bandpass', 760 + v * 7, 1.8, .032); thump(m, 175 + v * 1.4, .045); } // środek pasma, bo głośnik telefonu nie gra basu
  const sl = on * clamp((c.slide || 0) + (c.spin || 0) * .3, 0, 1) * (v > 3 || c.spin > .3 ? 1 : 0); set(B.skid[0].frequency, 1150 + v * 14); set(B.skid[1].gain, hard && s.rain < .4 ? sl * .3 : 0); set(B.slip[1].gain, sl * (hard ? .12 : .6)); set(B.wind[1].gain, Math.min(.55, v * v / 2600)); set(B.rain[1].gain, s.rain * .15 * (s.zone === 'tunel' ? .1 : 1)); set(B.wet.gain, s.zone === 'tunel' ? .75 : s.zone === 'miasto' ? .16 : .03, .15);
}
// strzał z wydechu: ostry trzask 1-4 kHz (słychać go z głośnika telefonu), pod nim krótkie głuche uderzenie
function strzal(v, wsrodku) { const k = v * (wsrodku ? .6 : 1); burst(k * 1.5, 'bandpass', 1500 + Math.random() * 1500, .7, .045); burst(k * .8, 'highpass', 2800, .5, .018); burst(k * 1.1, 'lowpass', 850, .8, .085); thump(k * .7, 210 + Math.random() * 90, .07); }
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) { AC.suspend().catch(() => {}); if (keep) keep.pause(); } else { AC.resume().catch(() => {}); if (keep) keep.play().catch(() => {}); } });
return { warsztat, strzal, init, unlock, engine, update, play, say, hush, bang, beep, splash, vol, engineLoop, get ready() { return !!AC && AC.state === 'running'; }, get voiceOk() { return !!voice; }, get dbg() { return { AC, B, E, tracks, tune, talkEnd }; } };
})();
