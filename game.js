// Pętla gry, sterowanie, pilot, dźwięk, czasy.
window.Game = (function () {
'use strict';
const { T, P, DS, HALF, Car, query, clamp } = Sim, W = World, V = W.V, cam = W.camera, $ = i => document.getElementById(i);
// zapis: pamięć przeglądarki, kopia w pamięci gry (gdy przeglądarka odmawia) i przez onset kopia na koncie (career.js)
const pam = {}, store = {
  get(k, d) { let t = null; try { t = localStorage.getItem(k); } catch (e) {} if (t == null) t = pam[k]; try { const v = JSON.parse(t); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { const t = JSON.stringify(v); pam[k] = t; try { localStorage.setItem(k, t); } catch (e) {} if (store.onset) store.onset(k); },
  keys() { const o = new Set(Object.keys(pam)); try { for (let i = 0; i < localStorage.length; i++) o.add(localStorage.key(i)); } catch (e) {} return [...o]; }, onset: null };
const KEY = 'wilczybor1', calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const opt = store.get(KEY + 'opt', { assist: 55, voice: true, sound: true, cam: 0 }); opt.sens = opt.sens ?? 45; opt.land = opt.land ?? true; 
const save = () => store.set(KEY + 'opt', opt);
// ustawienia wczytane z konta: podmiana w działającej grze
function wczytajOpt(o) { const jak = opt.jak; Object.assign(opt, o); if (jak !== undefined) opt.jak = jak; if (opt.poz === 'trudny') opt.poz = 'semi'; if (POZ[opt.poz]) Object.assign(opt, POZ[opt.poz]); save(); vols(); W.setQuality(opt.gfx); resize(); }
opt.gfx = opt.gfx ?? 1; opt.diff = opt.diff ?? 1; opt.mus = opt.mus ?? 55; opt.sfx = opt.sfx ?? 80; opt.voc = opt.voc ?? 90; opt.film = opt.film ?? true; delete opt.flipped; W.setQuality(opt.gfx);
// poziomy trudności: asysta skrętu, stabilizacja toru, dohamowanie przed zakrętem (żaden poziom go nie włącza), prowadzenie w zakręt, ile uszkodzeń zostaje i tempo rywali
const POZ = { latwy: { kontra: 85, assist: 90, esp: 60, ham: 0, tor: 40, dmgm: 65, przy: 12, diff: 0 }, semi: { kontra: 45, assist: 50, esp: 15, ham: 0, tor: 0, dmgm: 85, przy: 4, diff: 1 }, pro: { kontra: 20, assist: 0, esp: 0, ham: 0, tor: 0, dmgm: 100, przy: 0, diff: 2 } };
const poziom = k => { Object.assign(opt, POZ[k], { poz: k }); save(); }; if (opt.poz === 'trudny') opt.poz = 'semi'; opt.tor = opt.tor ?? opt.ham ?? 0; if (!opt.poz) poziom('latwy'); else if (POZ[opt.poz]) poziom(opt.poz); opt.przy = opt.przy ?? 0; opt.kontra = opt.kontra ?? 45;
// mapowanie: numer przycisku pada albo kod klawisza dla każdej czynności; st = gałka skrętu (0 lewa, 2 prawa), kr = skręt krzyżakiem, mart = martwa strefa w %
const PADM = { gas: 7, brake: 6, hand: 0, hand2: 5, cam: 3, reset: 2, pause: 9, red: 4 }, KEYM = { l: 'ArrowLeft', r: 'ArrowRight', gas: 'ArrowUp', brake: 'ArrowDown', hand: 'Space', cam: 'KeyC', reset: 'KeyR', pause: 'KeyP', red: 'KeyE' };
opt.padm = Object.assign({}, PADM, opt.padm); opt.keym = Object.assign({}, KEYM, opt.keym); opt.st = opt.st ?? 0; opt.kr = opt.kr ?? true; opt.mart = opt.mart ?? 7;
let lap = null; const zlap = f => { lap = f; }; // czeka na przycisk do przypisania
let canRot = false, rot = 0; // 0 = bez obrotu, 1 / -1 = gra obrócona względem ekranu
W.load("t_salon"); let car = new Car(), SPLITS = [], job = null, best = null, mode = 'menu', time = 0, pen = 0, count = 0, splits = [], ni = 0, wrong = 0, msgT = 0, stuck = 0, lastS = 0, dirt = 0, over = 0;
const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }, dfmt = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1);

// --- sterowanie ---
const key = {}, tch = { steer: 0, gas: 0, brake: 0, hand: 0 }; let sx = 0;
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true, once: true });
const WSAD = { KeyA: 'l', KeyD: 'r', KeyW: 'g', KeyS: 'b' }, KM = { l: 'l', r: 'r', gas: 'g', brake: 'b', hand: 'h' }, MAP = new Proxy({}, { get: (_, c) => { for (const k in KM) if (opt.keym[k] === c) return KM[k]; return Object.values(opt.keym).includes(c) ? undefined : WSAD[c]; } });
addEventListener('keydown', e => { if (lap) { e.preventDefault(); const f = lap; lap = null; f(e.code === 'Escape' ? null : { key: e.code }); return; } if (mode === 'film') { if (!e.repeat && F.t > .8) endFilm(); return; } if (mode === 'replay') { if (!e.repeat && R.t > .5) { e.code === 'Escape' ? koniecR() : ujecie(); } return; } const k = MAP[e.code]; if (k && $('menu').hidden) { key[k] = 1; e.preventDefault(); } else if (!$('menu').hidden && api.nav && !(e.target.tagName === 'INPUT' && e.target.type === 'text')) { const n = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'back' }[e.code]; if (n) { api.nav(n); e.preventDefault(); return; } } if (e.repeat) return; if (e.code === opt.keym.cam) nextCam(); if (e.code === opt.keym.red) reduktor(); if (e.code === opt.keym.reset && mode === 'race') recover(); if (e.code === 'Escape' || e.code === opt.keym.pause) togglePause(); });
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) key[k] = 0; });
addEventListener('blur', () => { for (const k in key) key[k] = 0; });
for (const [id, k] of [['pg', 'gas'], ['pb', 'brake'], ['ph', 'hand']]) { const el = $(id); el.onpointerdown = e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} tch[k] = 1; el.classList.add('on'); }; el.onpointerup = el.onpointercancel = el.onlostpointercapture = () => { tch[k] = 0; el.classList.remove('on'); }; }
{ const el = $('steer'); const X = e => rot ? rot * e.clientY : e.clientX; let id = null, x0 = 0; const RNG = 62;
  el.onpointerdown = e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; x0 = X(e); try { el.setPointerCapture(id); } catch (_) {} };
  el.onpointermove = e => { if (e.pointerId !== id) return; let d = X(e) - x0; if (Math.abs(d) > RNG) { x0 = X(e) - Math.sign(d) * RNG; d = Math.sign(d) * RNG; } const v = d / RNG; tch.steer = -Math.sign(v) * Math.pow(Math.abs(v), 1.3); $('knob').style.transform = `translateX(${v * 48}px)`; };
  el.onpointerup = el.onpointercancel = el.onlostpointercapture = e => { if (e.pointerId !== id) return; id = null; tch.steer = 0; $('knob').style.transform = ''; }; }
document.addEventListener('contextmenu', e => e.preventDefault());
// Pad (Backbone, Xbox, DualSense): układ „standard” z Gamepad API
let stickT = 0, padB = 0, padOn = false, padName = '', padSteer = 0;
function readPad() {
  let list; try { list = navigator.getGamepads(); } catch (e) { padName = '!'; return null; }
  let gp = null; for (const g of list || []) if (g && g.connected && (!gp || g.timestamp > gp.timestamp)) gp = g;
  if (!gp) { if (padOn) { padOn = false; padB = 0; padName = ''; document.body.classList.remove('haspad'); if (mode === 'race' || mode === 'count') togglePause(); if (api.padChange) api.padChange(); } return null; }
  if (!padOn || padName !== gp.id) { padOn = true; padName = gp.id; padB = 0; gp.buttons.forEach((q, i) => { if (q.pressed) padB |= 1 << i; }); document.body.classList.add('haspad'); if (api.padChange) api.padChange(); }
  return gp;
}
function padRumble(v, ms) { try { const g = readPad(); if (g && g.vibrationActuator) g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(v, 0, 1), weakMagnitude: clamp(v * .6, 0, 1) }).catch(() => {}); } catch (e) {} }
function input(dt) {
  const sens = opt.sens / 100, kb = (key.l || 0) - (key.r || 0), rate = (kb === 0 ? 6 : (Math.sign(kb) !== Math.sign(sx) ? 9 : 3.6)) * (.7 + sens * .65); sx += clamp(kb - sx, -rate * dt, rate * dt);
  const o = { steer: tch.steer || sx, gas: Math.max(tch.gas, key.g || 0), brake: Math.max(tch.brake, key.b || 0), hand: !!(tch.hand || key.h), kontra: opt.kontra / 100, assist: opt.assist / 100, esp: opt.esp / 100, odp: opt.dmgm / 100, przy: 1 + opt.przy / 100 };
  const gp = readPad();
  if (gp) {
    const bt = i => gp.buttons[i] ? (gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0)) : 0, PM = opt.padm, dp = opt.kr || !$('menu').hidden ? bt(14) - bt(15) : 0, mz = opt.mart / 100;
    // martwa strefa, potem krzywa: mały ruch gałki = precyzja, pełny wychył = pełny skręt
    const raw = gp.axes[$('menu').hidden ? opt.st : 0] || 0, m = clamp((Math.abs(raw) - mz) / (.93 - mz), 0, 1); let want = -Math.sign(raw) * Math.pow(m, 2.1 - sens * 1.1); if (Math.abs(dp) > .5) want = dp;
    const sp = (6 + sens * 9) * dt; padSteer += clamp(want - padSteer, -sp, sp); if (Math.abs(padSteer) > .004) o.steer = padSteer;
    const trig = v => clamp((v - .04) / .92, 0, 1); o.gas = Math.max(o.gas, trig(bt(PM.gas))); o.brake = Math.max(o.brake, trig(bt(PM.brake))); if (bt(PM.hand) > .5 || bt(PM.hand2) > .5) o.hand = true;
    let b = 0; gp.buttons.forEach((q, i) => { if (q.pressed) b |= 1 << i; }); const n = b & ~padB, hit = i => n >> i & 1; padB = b;
    if (lap) { if (n) { const i = Math.log2(n & -n), f = lap; lap = null; f({ pad: i }); } o.gas = o.brake = 0; o.hand = false; return o; }
    if (mode === 'film') { if (n && F.t > .8) endFilm(); o.hand = false; return o; } if (mode === 'replay') { if (n && R.t > .5) { if (hit(1) || hit(9)) koniecR(); else ujecie(); } o.hand = false; return o; }
    if (!$('menu').hidden) {
      o.hand = false; const ly = gp.axes[1] || 0, d = Math.abs(ly) > .6 ? (ly < 0 ? 'up' : 'down') : Math.abs(raw) > .6 ? (raw < 0 ? 'left' : 'right') : ''; stickT -= dt; if (!d) stickT = 0;
      const go = hit(12) ? 'up' : hit(13) ? 'down' : hit(14) ? 'left' : hit(15) ? 'right' : d && stickT <= 0 ? d : ''; if (go) { stickT = .22; api.nav && api.nav(go); }
      if (hit(0)) api.nav && api.nav('ok'); else if (hit(1)) api.nav && api.nav('back'); else if (hit(9)) api.nav && api.nav('start'); else if (hit(4)) api.nav && api.nav('prev'); else if (hit(5)) api.nav && api.nav('next');
      const pv = $('px'); if (pv) { pv.style.left = 50 + clamp(raw, -1, 1) * 46 + '%'; $('pl').style.setProperty('background-size', trig(bt(6)) * 100 + '% 100%', 'important'); $('pr').style.setProperty('background-size', trig(bt(7)) * 100 + '% 100%', 'important'); }
    } else { if (T.open && hit(redB())) reduktor(); if (hit(PM.cam)) nextCam(); if (hit(PM.reset) && mode === 'race') recover(); if (hit(PM.pause)) togglePause(); }
  }
  return o;
}
function nextCam() { opt.cam = (opt.cam + 1) % 3; save(); snap = true; }
const prg = () => T.loop ? car.q : car.s, setQ = q => { if (T.loop) { car.place(((q % T.loop) + T.loop) % T.loop); car.q = q; } else car.place(q); };
// reduktor na padzie: gdy LB jest już zajęty innym przyciskiem gracza, bierze pierwszy wolny
const PNZ = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 8: 'View', 10: 'L3', 11: 'R3' }, redB = () => { const PM = opt.padm, zaj = Object.keys(PM).filter(k => k !== 'red').map(k => PM[k]); return zaj.includes(PM.red) ? [4, 5, 1, 8, 10, 11, 0].find(b => !zaj.includes(b)) ?? PM.red : PM.red; };
function recover() { if (T.open) return wyciagarka(); setQ(clamp(prg(), T.start, T.finish - 4)); pen += 5; flash('Powrót na drogę, +5 s'); snap = true; stuck = 0; ni = T.notes.findIndex(n => n.s > car.s + 8); if (ni < 0) ni = T.notes.length; }
// przycisk pada nie odblokowuje dźwięku w przeglądarce, robi to dopiero dotyk
for (const e of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(e, () => S.unlock(), true);
function flash(t, s = 2) { $('msg').textContent = t; msgT = s; }

// --- dźwięk (sound.js) ---
const S = Sound, vols = () => { S.vol.mus = opt.mus; S.vol.sfx = opt.sfx; S.vol.voc = opt.voc; }, bang = S.bang, beep = S.beep; vols();
// Strzały z wydechu: seria po odjęciu gazu na obrotach, pojedyncze przy zmianie biegu i hamowaniu silnikiem. Dźwięk i płomień razem.
const Wy = { t: 0, q: [], gaz: 0, bieg: 1 };
function wydech(dt) { const e = job && job.eng, jazda = mode === 'race' || mode === 'replay' || mode === 'done'; if (!e || !e.huk || !jazda) { Wy.q.length = 0; return; } dt = Math.min(dt, .05); Wy.t += dt; const g = car.gas || 0, n = car.rpm || 0, add = (ile, t0, v) => { let t = Wy.t + t0; for (let k = 0; k < ile && Wy.q.length < 9; k++) { Wy.q.push([t, v * (.6 + Math.random() * .4)]); t += .05 + Math.random() * .1; } };
  if (g > .5) Wy.gaz = Math.min(1, Wy.gaz + dt * 4); else if (g < .2 && Wy.gaz > .5) { if (n > .45) add(2 + (Math.random() * 4 | 0), .03, .65 + n * .4); Wy.gaz = 0; }
  if (car.gear !== Wy.bieg) { if (n > .4 && Math.random() < .8) add(car.gear < Wy.bieg ? 1 + (Math.random() * 2 | 0) : 1, .02, .85); Wy.bieg = car.gear; }
  if (g < .15 && n > .5 && car.speed > 8 && Math.random() < dt * 3.2) add(1 + (Math.random() * 1.6 | 0), 0, .7);
  Wy.q.sort((a, b) => a[0] - b[0]); while (Wy.q.length && Wy.q[0][0] <= Wy.t) { const v = Wy.q.shift()[1]; S.strzal(v, opt.cam === 2 && mode === 'race'); W.plomien(v); } }
function audio() { const film = mode === 'film', run = mode === 'race' || mode === 'count' || mode === 'done' || mode === 'replay' || film; S.update({ run, race: run, paused: mode === 'pause', car, gas: mode === 'count' ? inp.gas : car.gas || 0, eng: job && job.eng || { cyl: 4, rev: 1 }, rain: W.cur.r, zone: (P[Math.min(T.N - 1, Math.max(0, Math.round((car.s || 0) / DS)))] || {}).zone, inside: opt.cam === 2 && !film && mode !== 'replay' }); }

// --- pilot ---
const NUM = ['', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć'], NAME = { hopa: 'hopa', szczyt: 'szczyt', asfalt: 'asfalt', szuter: 'szuter', 'śnieg': 'śnieg', 'lód': 'lód', 'błoto': 'błoto', 'bród': 'bród', 'kałuża': 'kałuża', brama: 'wąsko, brama', szykana: 'szykana', zjazd: 'zjazd', beton: 'beton', ubity: 'ubity szuter', kamienisty: 'kamienie', piasek: 'piasek', ziemia: 'ziemia', mokry: 'mokry asfalt', piaszczysty: 'piach', esy: 'esy', rondo: 'rondo', mostek: 'wąski mostek' };
// nagrania po angielsku; ikony i napisy zostają po polsku
const say = (k, now) => S.say(k, now), call = n => n.slimak ? n.dir + 's' : n.kind === 'turn' ? n.dir + n.grade + (n.long ? 'l' : '') : n.kind, extra = n => n.tight ? ['tight'] : n.junc ? ['junc'] : n.offc ? ['offc'] : [], DIST = [60, 80, 100, 120, 150, 200, 250, 300, 400];
const text = n => n.slimak ? 'ślimak w ' + (n.dir === 'L' ? 'lewo' : 'prawo') : n.kind === 'turn' ? (n.dir === 'L' ? 'lewy ' : 'prawy ') + (n.grade === 1 ? 'nawrót' : NUM[n.grade]) + (n.long ? ' długi' : '') : NAME[n.kind];
const BEND = [0, 178, 118, 88, 58, 36, 16];
function icon(n) {
  if (!n) return ''; const st = 'fill="none" stroke="currentColor" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"'; let p, lab;
  if (n.kind === 'turn') { const a = BEND[n.grade] * Math.PI / 180, r = n.grade === 1 ? 11 : 16, sg = n.dir === 'L' ? -1 : 1, x0 = n.grade === 1 ? 32 - sg * 12 : 32 - sg * 6; let x = x0, y = 58, h = 0, d = `M${x} ${y}L${x} ${y = 36}`; for (let i = 0; i < 12; i++) { h += a / 12; x += Math.sin(h) * r * a / 12 * sg; y -= Math.cos(h) * r * a / 12; d += `L${x.toFixed(1)} ${y.toFixed(1)}`; } const l = n.grade > 4 ? 18 : 12; x += Math.sin(h) * l * sg; y -= Math.cos(h) * l; d += `L${x.toFixed(1)} ${y.toFixed(1)}`; const w = q => `${(x + Math.sin(h + q) * 13 * sg).toFixed(1)} ${(y - Math.cos(h + q) * 13).toFixed(1)}`; p = `<path ${st} d="${d}"/><path ${st} d="M${w(2.45)}L${x.toFixed(1)} ${y.toFixed(1)}L${w(-2.45)}"/>`; lab = n.slimak ? 'ślimak' : (n.dir === 'L' ? 'L' : 'P') + n.grade + (n.long ? ' dł.' : '') + (n.tight ? ' zac.' : n.junc ? ' skrz.' : n.offc ? ' uwaga' : ''); }
  else if (n.kind === 'hopa' || n.kind === 'szczyt') { p = `<path ${st} d="M6 48Q22 46 32 ${n.kind === 'hopa' ? 26 : 36}Q42 46 58 48"/>` + (n.kind === 'hopa' ? `<path ${st} stroke-width="5" d="M22 14L42 14M35 7L43 14L35 21"/>` : ''); lab = NAME[n.kind]; }
  else if (n.kind === 'lód' || n.kind === 'śnieg') { p = `<path ${st} stroke-width="6" d="M32 8V56M11 20L53 44M53 20L11 44"/>`; lab = NAME[n.kind]; }
  else if (n.kind === 'szykana') { p = `<path ${st} d="M32 58V48L18 38L46 24L32 14V6"/><path ${st} stroke-width="9" d="M44 44H56M8 28H20"/>`; lab = 'szykana'; }
  else if (n.kind === 'zjazd') { p = `<path ${st} d="M6 18H22L44 46H58"/><path ${st} stroke-width="6" d="M48 34L59 46L48 57"/>`; lab = 'zjazd'; }
  else if (n.kind === 'mostek') { p = `<path ${st} d="M14 58V8M50 58V8"/><path ${st} stroke-width="5" d="M4 40Q10 34 14 40M50 40Q56 34 60 40M4 26Q10 20 14 26M50 26Q56 20 60 26M32 52V16M25 23L32 15L39 23"/>`; lab = NAME[n.kind]; }
  else if (n.kind === 'rondo') { p = `<circle cx="32" cy="28" r="14" ${st}/><path ${st} d="M32 58V44"/><path ${st} stroke-width="5" d="M54 20L46 30L38 22"/>`; lab = 'rondo'; }
  else if (n.kind === 'esy') { p = `<path ${st} d="M32 60Q12 50 32 40T32 22T32 6"/>`; lab = 'esy'; }
  else if (n.kind === 'brama') { p = `<path ${st} d="M12 56V12M52 56V12"/><path ${st} stroke-width="5" d="M26 34H38M31 28L25 34L31 40M33 28L39 34L33 40"/>`; lab = 'brama'; }
  else if (n.kind === 'błoto' || n.kind === 'bród' || n.kind === 'kałuża') { p = `<path ${st} d="M6 24Q13 14 20 24T34 24T48 24T60 22M6 42Q13 32 20 42T34 42T48 42T60 40"/>`; lab = NAME[n.kind]; }
  else { p = n.kind === 'asfalt' || n.kind === 'mokry' ? `<path ${st} d="M20 56L28 10M44 56L36 10"/>` : `<g fill="currentColor"><circle cx="16" cy="40" r="6"/><circle cx="34" cy="46" r="8"/><circle cx="50" cy="38" r="5"/><circle cx="26" cy="26" r="6"/><circle cx="42" cy="22" r="7"/></g>`; lab = NAME[n.kind]; }
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${p}</svg><b>${lab}</b>`;
}
let shown = '', said = -1;
function pacenotes() {
  while (ni < T.notes.length && T.notes[ni].s < car.s - 2) ni++; const v = car.speed || 0;
  const i = Math.max(said + 1, ni), n = T.notes[i]; if (n && n.s - car.s < 32 + v * (2.9 + (n.slimak ? 1.6 : 0) + (job && job.lead || 0))) { const t = [call(n), ...extra(n)]; said = i; const m = T.notes[i + 1]; if (m && m.s - n.s < 34) { t.push('into', call(m), ...extra(m)); said = i + 1; } else if (m && m.kind === 'turn' && m.gap >= 60) t.push('d' + DIST.reduce((a, d) => Math.abs(d - m.gap) < Math.abs(a - m.gap) ? d : a)); say(t); }
  const a = T.notes[ni], b = T.notes[ni + 1], k = ni + ''; if (k !== shown) { shown = k; $('n1').innerHTML = icon(a); $('n1').hidden = !a; $('n1').className = a && a.kind === 'turn' && a.grade <= 2 ? 'hard' : ''; $('n2').innerHTML = icon(b); $('n2').hidden = !b; $('n2').className = b && b.kind === 'turn' && b.grade <= 2 ? 'hard' : ''; }
}

// --- tryb terenowy: limit czasu, bramki w kolejności, reduktor i wyciągarka ---
let TR = null; const reduktor = () => { if (!T.open || mode !== 'race' && mode !== 'count') return; car.reduktor(!car.low); beep(car.low ? 300 : 460, .07); $('pr').classList.toggle('on', car.low); };
function terenStart() { const O = T.open; TR = { n: 0, left: O.limit[0], poz: [{ x: car.x, z: car.z, th: car.th }], pt: 0, wyc: 0, glab: 0, stromo: 0 }; W.bramka(0); $('pr').classList.remove('on');
  const c = document.createElement('canvas'), g = c.getContext('2d'), n = 192, R = O.R + 6, im = g.createImageData(n, n); c.width = c.height = n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = R - (i + .5) / n * 2 * R, z = R - (j + .5) / n * 2 * R, h = O.wys(x, z), l = clamp(.74 + (O.wys(x + 2.5, z) - h) * .1 + (h - O.wys(x, z + 2.5)) * .1, .25, 1.2), s = O.surf(x, z, h), k = s === 7 ? [70, 130, 165] : s === 6 ? [104, 78, 56] : s === 11 ? [226, 222, 212] : s === 0 ? [236, 214, 160] : [178 + h * 1.2, 168 + h * 1.2, 146 + h], q = (j * n + i) * 4; for (let e = 0; e < 3; e++) im.data[q + e] = clamp(k[e] * l, 0, 255); im.data[q + 3] = Math.hypot(x, z) > R ? 0 : 235; } g.putImageData(im, 0, 0);
  const e = $('mapa'); e.innerHTML = '<svg viewBox="0 0 100 100"></svg>'; e.prepend(c); const p = o => [(50 - o.x / R * 50).toFixed(1), (50 - o.z / R * 50).toFixed(1)]; e.lastChild.innerHTML = O.bramki.map((b, i) => { const [x, y] = p(b); return `<circle class="bm" cx="${x}" cy="${y}" r="3.4"/>`; }).join('') + '<path id="strz" d="M0 -6L4.4 5L0 2.6L-4.4 5Z"/>'; TR.xy = p; terenHud(1);
  $('n1').innerHTML = '<svg viewBox="0 0 64 64" id="komp"><path fill="currentColor" d="M32 4L54 56L32 44L10 56Z"/></svg><b id="kompt"></b>'; $('n1').hidden = false; $('n1').className = ''; $('n2').hidden = true; }
function terenHud(nowa) { const O = T.open, b = O.bramki[Math.min(TR.n, O.bramki.length - 1)]; if (nowa) { $('mapa').querySelectorAll('.bm').forEach((e, i) => { e.classList.toggle('ma', i < TR.n); e.classList.toggle('ta', i === TR.n); }); return; } const s = Math.max(0, TR.left); tx('clock', fmt(s)); $('clock').classList.toggle('malo', s < 15); tx('lap', `${TR.n} z ${O.bramki.length} bramek`); const dx = b.x - car.x, dz = b.z - car.z; tx('kompt', Math.round(Math.hypot(dx, dz)) + ' m'); $('komp').style.transform = `rotate(${(-(Math.atan2(dx, dz) - cth) * 57.3).toFixed(0)}deg)`; const [x, y] = TR.xy(car); $('strz').setAttribute('transform', `translate(${x} ${y}) rotate(${(-car.th * 57.3).toFixed(0)})`); }
function terenTick(dt) {
  const O = T.open, b = O.bramki[TR.n]; TR.left -= dt; if (TR.left <= 0) return finish({ ok: true, bramki: TR.n, czas: time, msg: 'Koniec czasu' });
  if (Math.hypot(b.x - car.x, b.z - car.z) < 4.6 && Math.abs(b.y - car.y) < 5) { TR.n++; splits.push(time); beep(880, .12); setTimeout(() => beep(1170, .14), 130); if (TR.n >= O.bramki.length) { W.bramka(TR.n); terenHud(1); return finish({ ok: true, bramki: TR.n, czas: time, msg: 'Komplet bramek!' }); } TR.left += O.limit[TR.n]; W.bramka(TR.n); terenHud(1); flash(`${b.n}, +${O.limit[TR.n]} s. Teraz: ${O.bramki[TR.n].n.toLowerCase()}`, 3); }
  TR.pt += dt; const g = Math.hypot(...O.nach(car.x, car.z)); if (TR.pt > .4 && car.on === 4 && car.speed > 1.2 && g < .3 && car.surf !== 7) { TR.pt = 0; TR.poz.push({ x: car.x, z: car.z, th: car.th }); if (TR.poz.length > 40) TR.poz.shift(); }
  const gl = O.woda - (car.y - car.C.rw - .2); TR.glab = gl > .95 ? TR.glab + dt : 0; if (TR.glab > 1.2) { flash('Za głęboko', 2); wyciagarka(); }
  if (!car.low && car.pitch > .2 && car.speed < 3 && inp.gas > .5) { TR.stromo += dt; if (TR.stromo > .8 && !TR.pow) { TR.pow = 1; flash(padOn ? `Stromo? Włącz reduktor (${PNZ[redB()] || 'przycisk ' + redB()})` : 'Stromo? Włącz reduktor', 3.5); } } else TR.stromo = 0;
}
function wyciagarka() { let p = TR.poz.pop(); while (TR.poz.length && Math.hypot(p.x - car.x, p.z - car.z) < 5) p = TR.poz.pop(); if (!TR.poz.length) TR.poz.push(p); car.placeAt(p.x, p.z, p.th); TR.left -= 10; TR.wyc++; TR.glab = stuck = 0; pvOk = 0; snap = true; flash('Wyciągarka, −10 s'); }

// --- przebieg odcinka ---
// job: { stage, w: pogoda, h: pora, phys, vis, eng, damage, kind: 'time'|'stop', best: [międzyczasy], lead, onEnd(wynik), onQuit() }
function cond(p) { const w = Data.WEATHER[job.w], a = w.a, b = w.b || w.a, t = Sim.smooth(.3, .62, p), o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t; o.w = Math.max(o.w, T.def.wet0 || 0); return o; }
function scena(j) {
  W.studio(null);
  filmed = false; W.load(j.stage); W.setTime(j.h); if (j.vis) W.buildCar(Object.assign({}, j.vis, { lod: 1, gravel: loose(), lamps: j.h === 'noc' || j.h === 'swit' || j.h === 'zmierzch' })); if (W.carM.blacha) W.carM.blacha.przygotuj(); car = new Car(j.phys); car.setDamage(j.damage || 0, j.dmg); sweep(); wreck(car.dm); Object.assign(soil, { mud: 0, dust: 0, snow: 0, wet: 0 }); { const t = W.tint(T.def.theme); soil.dustC.setRGB(.36 * t[0], .34 * t[1], .31 * t[2]); soil.mudC.setRGB(.155 * t[0] ** 1.3, .125 * t[1] ** 1.3, .095 * t[2]); }
}
// Punkty kontrolne: rywale mają swoje czasy ustalone przed startem (j.riv: [[nazwisko, czas odcinka]]).
// Czas w punkcie to czas całości razy udział odcinka liczony z zakrętów, z małym rozrzutem na zawodnika.
let RV = null;
function rywale(j) { RV = null; if (!j.riv || !j.riv.length || !SPLITS.length) return; const n = T.loop ? Math.round(T.finish / DS) : T.N, cz = [], L = T.loop ? Math.round(T.loop / DS) : 0, at = i => P[L ? i % L : Math.min(T.N - 1, i)]; let t = 0, k = 0, v = 0; for (let i = Math.round(T.start / DS); i <= n && k < SPLITS.length; i++) { let c = 52; for (let q = 0; q < 14; q++) { const p = at(i + q); c = Math.min(c, Math.sqrt(4.4 * Sim.SURF[p.surf].mu / (Math.abs(p.k) + .0012) + q * 22)); } v += clamp(c - v, -1.2, .35); v = Math.max(v, 4); t += DS / v; while (k < SPLITS.length && i * DS >= SPLITS[k] - .01) { cz.push(t); k++; } } while (cz.length < SPLITS.length) cz.push(t);
  RV = j.riv.map(([nm, T0], a) => [nm, cz.map((x, i) => i === cz.length - 1 ? T0 : T0 * (x / cz.at(-1)) * (1 + Math.sin(a * 7.3 + i * 2.9 + T0) * .008))]); }
// po punkcie: czerwone = strata do pierwszego, zielone = przewaga nad drugim
function punkt(i, t) { if (!RV) return; const l = RV.map(q => [q[0], q[1][i]]).sort((a, b) => a[1] - b[1]), m = l.filter(q => q[1] < t).length + 1, d = t - l[0][1], e = $('cp'); e.hidden = false; e.className = d > 0 ? 'zle' : 'dobrze'; $('cpd').textContent = (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1); $('cpm').textContent = m + '. miejsce'; { const u = $('prog').querySelectorAll('u')[i]; if (u) u.className = e.className; } $('cpo').textContent = (d > 0 ? 'do: ' : 'nad: ') + l[0][0]; $('cpn').textContent = i === SPLITS.length - 1 ? 'Meta' : T.loop ? 'Pomiar ' + (i + 1) : 'Punkt ' + (i + 1) + ' z ' + (SPLITS.length - 1); cpT = 3.6; beep(d > 0 ? 440 : 880, .12); if (d <= 0) setTimeout(() => beep(1170, .14), 130); }
let cpT = 0;
function run(j) {
  job = j; S.init(); S.hush(); S.engine(j.eng || { cyl: 4, rev: 1 }); S.play('odcinek'); lastCry = -9;
  scena(j); best = j.best || null; RP.len = 0; RP.t = 0; RP.ev = []; RP.j = Object.assign({}, j, { dmg: j.dmg ? JSON.parse(JSON.stringify(j.dmg)) : null });
  Proba.start(j.cele); celeHud(1); SPLITS = T.def.strefa ? [] : T.loop ? Array.from({ length: T.laps * 2 }, (_, i) => T.start + T.loop * (i + 1) / 2) : [1, 2, 3, 4].map(i => T.start + (T.finish - T.start) * i / 5).concat(T.finish); for (let i = 0; i < 120; i++) { car.step(H, IDLE); car.vx = car.vz = car.w = 0; }
  rywale(j); cpT = 0; $('cp').hidden = true; time = pen = dirt = over = 0; splits = []; ni = 0; said = -1; shown = ''; count = 3.6; mode = 'count'; snap = true; wrong = stuck = lastS = 0; W.weather(cond(0), 0); Sim.env.wet = cond(0).w; cam.clearViewOffset(); tch.gas = tch.brake = tch.hand = tch.steer = 0;
  Jk.stop = 0; Jk.przed = 0; if (Math.abs(dpr - Math.max(.6, dprMax() * JAK[Jk.i][0])) > .01) jakosc(Jk.i); pvOk = 0; W.follow(car); drawCar(.001); W.grzej(j.vis ? j.vis.model + (j.vis.lv || '') : '');
  $('menu').hidden = true; $('hud').hidden = false; mapa(); $('hud').classList.toggle('teren', !!T.open); document.body.classList.toggle('wteren', !!T.open); if (T.open) { SPLITS = []; $('lap').hidden = $('mapa').hidden = $('note').hidden = false; $('prog').hidden = true; terenStart(); } $('delta').textContent = ''; $('msg').textContent = j.tip || ''; msgT = j.tip ? 5 : 0; document.body.classList.add('playing'); if (document.activeElement) document.activeElement.blur();
  setTimeout(() => { if (!S.ready && mode !== 'menu') flash('Dotknij ekranu, żeby włączyć dźwięk', 6); }, 900);
}
// próby licencyjne: lista celów pod zegarem i wynik
const RECZNE = { kontra: .2, assist: 0, esp: 0 }, j0 = x => job.cele && !x; let celeS = '';
function celeHud(od) { const e = $('cele'); if (od) { celeS = ''; e.hidden = !job.cele; if (!job.cele) return; } const h = Proba.L.map(q => `<i class="${q.ok && q.k !== 'czas' ? '' : 'nie'}">${q.ok && q.k !== 'czas' ? '✓' : '○'}</i><span>${q.t}${q.l ? ` <b>${q.l}</b>` : ''}</span>`).join(''); if (h !== celeS) { celeS = h; e.innerHTML = h; } }
const IDLE = { steer: 0, gas: 0, brake: 0, hand: true, assist: 1 };
function hideHud() { $('hud').hidden = true; $('menu').hidden = false; document.body.classList.remove('playing'); tch.gas = tch.brake = tch.hand = tch.steer = 0; for (const k in key) key[k] = 0; $('big').textContent = ''; }
let paused = null, lastCry = -9;
function togglePause() { if (mode === 'race' || mode === 'count') { paused = mode; mode = 'pause'; hideHud(); S.hush(); api.onPause && api.onPause(); } else if (mode === 'pause') resume(); }
function resume() { mode = paused; paused = null; $('menu').hidden = true; $('hud').hidden = false; document.body.classList.add('playing'); }
// od nowa: ten sam odcinek, auto w stanie sprzed startu
function restart() { const j = job; paused = null; mode = 'menu'; S.hush(); run(j); }
function quit() { paused = null; mode = 'menu'; S.play('menu'); const j = job; j && j.onQuit && j.onQuit(); }
$('bpause').onclick = togglePause; $('bcam').onclick = nextCam; $('pr').onpointerdown = e => { e.preventDefault(); reduktor(); }; $('breset').onclick = () => { if (mode === 'race') recover(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && (mode === 'race' || mode === 'count')) togglePause(); });
function finish(x) { if (j0(x)) { const b = Proba.brak(); x = { ok: !b, msg: b ? 'Meta, ale bez zaliczenia: ' + b.t : 'Próba zaliczona' }; } if (job.cele) celeHud(); mode = 'done'; const res = Object.assign({ time: time + pen, pen, damage: car.damage, dmg: car.dm, splits: splits.slice(), dnf: false, ok: true }, x), j = job; if (x && x.msg) flash(x.msg, 3); if (!x && opt.film && !j.noFilm && !T.loop) { startFilm(res, j); return; } setTimeout(() => { if (mode !== 'done') return; hideHud(); mode = 'menu'; S.play('menu'); j.onEnd(res); }, 1900); }
// --- scenka po mecie: odjazd z trasy, kontrola czasu, aleja serwisowa ---
let F = null, filmed = false, lapT = [], mXY = null;
// na torze zamiast opisu pilota jest mapka i licznik okrążeń
function mapa() { const on = !!T.loop, e = $('mapa'); mapNowa = true; mapV = []; $('hud').classList.toggle('tor', on); hudM.pr = null; $('prog').innerHTML = `<i></i><s>${SPLITS.slice(0, -1).map(x => `<u style="left:${((x - T.start) / (T.finish - T.start) * 100).toFixed(1)}%"></u>`).join('')}</s>`; lapT = []; e.hidden = $('lap').hidden = !on; $('note').hidden = $('prog').hidden = on; if (!on) { mXY = null; return; } let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); } const k = 100 / Math.max(b - a, d - c), w = (b - a) * k, h = (d - c) * k; mXY = o => [((b - o.x) * k + 8).toFixed(1), ((d - o.z) * k + 8).toFixed(1)]; const D = P.filter((p, i) => i % 3 === 0).map(p => mXY(p).join(' ')).join('L'), s = P[Math.round((T.start + 4) / DS)], l = o => mXY({ x: s.x + Math.cos(s.th) * o, z: s.z - Math.sin(s.th) * o }), q = 6 / k, [x1, y1] = l(q), [x2, y2] = l(-q); e.innerHTML = `<svg viewBox="0 0 ${w + 16} ${h + 16}"><path d="M${D}Z" fill="none" stroke="#0c2a22" stroke-width="10" stroke-linejoin="round"/><path d="M${D}Z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#ff4a3d" stroke-width="4"/><circle id="kropka" r="7" fill="#ffd21f" stroke="#0c2a22" stroke-width="2.4"/></svg>`; } const lerp = (a, b, t) => a + (b - a) * t;
// aleja dziedziczy krajobraz odcinka
function svcStage(id) { const b = Data.STAGES[id], k = 'svc_' + id; if (!Data.STAGES[k]) { const o = Data.STAGES[k] = { test: 1, name: 'Serwis', theme: b.theme === 'tokio' ? 'japonia' : b.theme, off: 40, hill: .12, wide: 1.05, wet0: b.wet0, svc: { cp: 150, a: 246, b: 352, bay: 312, of: id }, seq: [[b.gen.surf], ['S', 70], ['R', 3, 70], ['S', 85], ['L', 3, 65], ['S', 260]] }; for (const q of ['snow', 'snowy']) if (b[q]) o[q] = b[q]; } return k; }
function startFilm(res, j) {
  mode = 'film'; $('hud').hidden = true; document.body.classList.remove('playing'); $('menu').hidden = true; tch.gas = tch.brake = tch.hand = tch.steer = 0; for (const k in key) key[k] = 0; $('big').textContent = '';
  const i0 = Math.min(T.N - 12, Math.round((T.finish + 30) / DS)), p = P[i0], L = (p.wl || 99) < (p.wr || 99) ? -1 : 1, lat = L * Math.min(T.Hw + 1.7, ((L > 0 ? p.wl : p.wr) || 99) - .5), x = p.x + Math.cos(p.th) * lat, z = p.z - Math.sin(p.th) * lat;
  F = { shot: 0, t: 0, res, j, v: Math.max(15, Math.min(28, car.speed || 0)), cam: [x, Math.max(query(x, z).h, p.y) + 1.5, z], lk: null }; $('film').hidden = false; $('film').className = ''; $('ftxt').textContent = 'Meta  ' + fmt(res.time); S.say([j.best && res.time < j.best[j.best.length - 1] ? 'fin2' : 'fin1'], true); $('film').onclick = () => { if (F.t > .8 || F.shot) endFilm(); };
}
function filmShot(n) { F.shot = n; F.t = 0; F.lk = null; F.stop = 0;
  if (n === 1) { const k = svcStage(F.j.stage); W.load(k); W.setTime(F.j.h); filmed = true; filmPut(50, 15); F.V = T.def.svc; $('film').className = ''; $('ftxt').textContent = 'Zjazd do serwisu'; S.say(['svc']); }
  if (n === 2) { filmPut(F.V.cp - 24, 10); $('ftxt').textContent = 'Kontrola czasu'; } if (n === 3) { filmPut(F.V.a - 8, 10); F.o = 0; $('ftxt').textContent = 'Aleja serwisowa'; } }
function filmPut(s, v) { const g = car.gear; car.place(s); for (let i = 0; i < 30; i++) { car.step(H, IDLE); car.vx = car.vz = car.w = 0; } car.vx = Math.sin(car.th) * v; car.vz = Math.cos(car.th) * v; car.gear = 2; car.hit = car.land = 0; }
// auto prowadzi się samo: cel prędkości i boczne ustawienie na drodze
function filmStep(h) {
  if (F.wait) { car.step(h, IDLE); return; } const V = F.V, s = car.s, v = car.speed || 0; let want = F.v, lat = 0;
  if (!F.shot) want = Math.max(13, F.v - F.t * 4); else { want = s < V.cp - 45 ? 14 : s < V.cp + 2 ? Math.max(5, (V.cp - s) * .3 + 4) : s < V.a - 20 ? 12 : Math.max(.8, Math.min(11, (V.bay - s) * .5)); lat = s > V.a + 6 ? Math.min(1.6, (s - V.a - 6) * .07) : 0; if (s > V.bay - .7) want = 0; }
  const i = Math.min(T.N - 2, (s / DS | 0) + 2 + Math.round(v * .16)), p = P[i]; let e = Math.atan2(p.x + Math.cos(p.th) * lat - car.x, p.z - Math.sin(p.th) * lat - car.z) - car.th; e = Math.atan2(Math.sin(e), Math.cos(e));
  const stop = want < .4 && v < .5; car.step(h, stop ? IDLE : { steer: clamp(e * 2.6, -1, 1), gas: v < want - .3 ? Math.min(.6, (want - v) * .28) : 0, brake: v > want + .6 ? Math.min(.8, (v - want) * .22) : 0, hand: false, assist: 1 }); if (stop && F.shot === 3) { car.vx = car.vz = car.w = 0; F.stop += h; }
}
function filmTick(dt) { F.t += dt; if (F.wait) { if (F.t > .12) { F.wait = 0; filmShot(1); snap = true; } return; } const V = F.V, s = car.s;
  if (F.shot === 0 && (F.t > 3.4 || s > (T.N - 14) * DS)) { F.wait = 1; F.t = 0; $('film').className = 'cut'; } else if (F.shot === 1 && (s > V.cp - 42 || F.t > 7)) filmShot(2); else if (F.shot === 2 && (s > V.cp + 9 || F.t > 9)) filmShot(3); else if (F.shot === 3 && (F.stop > 3 || F.t > 18)) endFilm(); }
function endFilm() { const { res, j } = F; $('film').hidden = true; $('film').className = ''; hideHud(); if (!filmed) { filmShot(1); } car.place(F.V.bay); { const p = P[Math.round(F.V.bay / DS)]; car.x += Math.cos(p.th) * 1.6; car.z -= Math.sin(p.th) * 1.6; } for (let i = 0; i < 90; i++) { car.step(H, IDLE); car.vx = car.vz = car.w = 0; } car.hit = car.land = 0; mode = 'menu'; snap = true; S.hush(); S.play('menu'); j.onEnd(res); }
function filmCam(dt) {
  const at = (s, lat, up) => { const i = clamp(s / DS, 0, T.N - 2), a = P[i | 0], x = a.x + Math.cos(a.th) * lat + Math.sin(a.th) * (i % 1) * DS, z = a.z - Math.sin(a.th) * lat + Math.cos(a.th) * (i % 1) * DS; return [x, a.y + up, z]; }, V = F.V, t = F.t; let c, l = [car.x, car.y + .35, car.z], fov = 34; cam.clearViewOffset(); cam.up.set(0, 1, 0);
  if (F.wait) return; if (F.shot === 0) { c = F.cam; const d = Math.hypot(car.x - c[0], car.z - c[2]); fov = clamp(1500 / (d * 3.2 + 14), 20, 58); }
  else if (F.shot === 1) { const s = Math.sin(car.th), k = Math.cos(car.th), a = clamp(t / 6, 0, 1), f = lerp(6.6, 4.4, a), o = lerp(-3.4, -4.6, a); c = [car.x + s * f + k * o, 0, car.z + k * f - s * o]; c[1] = Math.max(query(c[0], c[2]).h + .7, car.y + .5); fov = 46; }
  else if (F.shot === 2) { c = at(V.cp + 16, -(T.Hw + .5), 1.3); l[1] += clamp((V.cp + 2 - car.s) * .09, 0, 1.6); fov = lerp(40, 46, clamp(t / 5, 0, 1)); }
  else { const m = F.stop > 0 ? 1 : 0, a = Math.sin(clamp(t / 7.5, 0, 1) * Math.PI / 2); F.o = (F.o || 0) + (m - (F.o || 0)) * Math.min(1, dt * 1.6); const A = at(lerp(V.a + 22, V.bay + 9, a), lerp(-1.5, -2.6, a), lerp(7.5, 2, a)), B = at(V.bay + 6.4 - F.stop * .55, -2.7, 1.2), o = F.o * F.o * (3 - 2 * F.o); c = A.map((q, i) => lerp(q, B[i], o)); fov = lerp(48, 42, o); }
  cam.position.set(c[0], c[1], c[2]); if (!F.lk) F.lk = l.slice(); const q = Math.min(1, dt * 9); F.lk = F.lk.map((x, i) => x + (l[i] - x) * q); if (Math.hypot(F.lk[0] - l[0], F.lk[2] - l[2]) > 4) F.lk = l.slice(); look.set(...F.lk); cam.lookAt(look); W.near.value = .3; if (Math.abs(cam.fov - fov) > .02) { cam.fov = fov; cam.updateProjectionMatrix(); } snap = false;
}

// scena w menu: auto stoi na starcie wybranego odcinka
function showroom(vis, stage, w, h) { job = { stage: stage || 't_salon', w: w || 'slonce', h: h || 'zlota' }; filmed = false; W.load(job.stage); W.setTime(job.h); sweep(); if (vis) W.buildCar(Object.assign({}, vis, { gravel: loose() })); car = new Car(vis && vis.phys || {}); car.place(82); th0 = car.th; for (let i = 0; i < 90; i++) { car.step(H, IDLE); car.vx = car.vz = car.w = 0; } W.weather(cond(0), 0); W.studio(car); mode = 'menu'; snap = true; cam.fov = 40; }

// --- kamera ---
const kv = new THREE.Vector3(), ku = new THREE.Vector3();
const cv = { v: 0, a: 0, b: 0 }; // bezwładność kamery: odjeżdża przy gazie, dobija przy hamowaniu, zostaje na zewnątrz łuku
let tarT = 0, th0 = 0, snap = true, cth = 0, cp = new V.Vector3(), look = new V.Vector3(), shake = 0, tour = 60, e3 = new V.Euler(0, 0, 0, 'YXZ');
function camera(dt) {
  const port = cam.aspect < 1, v = car.speed || 0; let fov = (port ? 74 : 60) + Math.min(16, v * .34);
  if (mode === 'film') return filmCam(dt); if (mode === 'replay') return replayCam(dt);
  if (mode === 'menu') { const p = car, w = $('stage').clientWidth, h = $('stage').clientHeight; const kr = api.krec; if (kr) { if (api.kat !== null) { const e = th0 + api.kat - p.th; p.th += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * 3.5); } else if (!calm && !api.zoom) p.th += dt * .42; } else if (!filmed) p.th = th0; tour += dt * (calm || kr ? 0 : .13); const a = (kr ? th0 : p.th) + (filmed ? -.72 : .72) + Math.sin(tour) * .5, r = port ? 13.6 : 15; cam.position.set(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r); cam.position.y = Math.max(query(cam.position.x, cam.position.z).h + .8, p.y + .62); look.set(p.x, p.y + .1, p.z); cam.up.set(0, 1, 0); cam.lookAt(look); fov = port ? 31.5 : 19.8; zmK += ((api.zoom ? 1 : 0) - zmK) * Math.min(1, dt * 4.5); if (zmK > .004) { const s = Math.sin(p.th), c = Math.cos(p.th), k = zmK * zmK * (3 - 2 * zmK), lx = .8, lz = 1.28, kx = p.x + c * lx + s * lz, kz = p.z - s * lx + c * lz, ax = c * .7071 + s * .7071, az = -s * .7071 + c * .7071, D = port ? 2.9 : 2.7, mix = (a, b) => a + (b - a) * k, gy = query(kx, kz).h; cam.position.set(mix(cam.position.x, kx + ax * D), mix(cam.position.y, gy + .75), mix(cam.position.z, kz + az * D)); look.set(mix(look.x, kx), mix(look.y, gy + .36), mix(look.z, kz)); cam.lookAt(look); } if (port) cam.setViewOffset(w, h, 0, h * .3, w, h); else cam.setViewOffset(w, h, -w * .265, 0, w, h); }
  else if (opt.cam === 2) { const s = Math.sin(car.th), c = Math.cos(car.th); cam.position.set(car.x + s * .5, car.y + .74 + car.pitch * .5, car.z + c * .5); e3.set(-car.pitch * -.75 - .03, car.th + Math.PI, -car.roll * .5); cam.quaternion.setFromEuler(e3); fov += 8; }
  else {
    // kamera patrzy tam, dokąd auto jedzie, a nie tam, gdzie ma nos: w skręcie auto obraca się przed nią i widać bok (najwyżej ok. 40 stopni), po wyprostowaniu wraca za tył
    const far = opt.cam === 0, D = (far ? 5.7 : 3.9) * (port ? 1.35 : 1) + (T.open ? .9 : 0), H = (far ? 1.95 : 1.35) * (port ? 1.3 : 1) + (T.open ? .55 : 0); let tgt = car.th; if (v > 4 && car.vf > 0) tgt += clamp(car.beta || 0, -.62, .62) * clamp((v - 4) / 6, 0, 1); let d = tgt - cth; d = Math.atan2(Math.sin(d), Math.cos(d)); cth += snap ? d : d * Math.min(1, dt * 3.4); { let o = car.th - cth; o = Math.atan2(Math.sin(o), Math.cos(o)); const m = .72; if (Math.abs(o) > m) cth += (o - Math.sign(o) * m) * (snap ? 1 : Math.min(1, dt * 14)); }
     { const a = snap ? 0 : clamp((v - (cv.v || 0)) / Math.max(dt, .004), -14, 10); cv.v = v; cv.a += (a - cv.a) * Math.min(1, dt * 3.2); cv.b += (clamp((car.w || 0) * v, -11, 11) - cv.b) * Math.min(1, dt * 2.6); if (snap) cv.a = cv.b = 0; }
    const D2 = D + clamp(cv.a * .035, -.35, .32), bo = cv.b * .013, sc = Math.sin(cth), cc = Math.cos(cth), gx = car.x - sc * D2 + cc * bo, gz = car.z - cc * D2 - sc * bo; let gy = Math.max(car.y + H, query(gx, gz, car.s).h + .9); if (snap) cp.y = gy; cp.set(gx, cp.y + (gy - cp.y) * Math.min(1, dt * 9), gz); cp.y = Math.max(cp.y, (T.open ? query(gx, gz) : query(gx, gz, car.s)).h + .45); cam.position.copy(cp); look.set(car.x + sc * 3.5 + cc * bo * 1.5, car.y + (far ? .75 : .65) - cv.a * .008, car.z + cc * 3.5 - sc * bo * 1.5); cam.lookAt(look); }
  W.near.value = mode === 'menu' ? (port ? 6.2 : 5) : opt.cam === 2 ? .3 : (opt.cam ? 3 : 4.6) * (port ? 1.35 : 1);
  snap = false; if (mode === 'race' && !calm) { const k = shake * .12 + (car.on ? Math.min(1, v / 45) * (KN[car.surf] === 1 ? .003 : car.surf === 10 ? .02 : car.surf > 2 ? .006 : .011) : 0); cam.position.x += (Math.random() - .5) * k; cam.position.y += (Math.random() - .5) * k; } shake *= Math.exp(-dt * 6);
  if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
}

// --- uszkodzenia: odpadłe części, iskry, schemat auta ---
const loose = () => { let n = 0; for (const p of P) if (![1, 3, 4, 5, 8, 13].includes(p.surf)) n++; return n > P.length * .5; };
const bits = [], sweep = () => { for (const b of bits) W.scene.remove(b.m); bits.length = 0; };
// auto po poprzednim odcinku: odtwórz wgniecenia ze stanu części
function wreck(z) { if (!W.carM.hit) { W.carM.parts(z.tot); return; } if (z.tot > .005) W.carM.hit(z); }
function throwOff(list, h) { if (!list) return; const s = Math.sin(car.th), k = Math.cos(car.th); for (const o of list) { o.visible = true; W.carM.car.updateMatrixWorld(true); const m = o.clone(); o.matrixWorld.decompose(m.position, m.quaternion, m.scale); o.visible = false; if (!m.isGroup) { m.geometry.computeBoundingSphere(); } W.scene.add(m); const r = () => Math.random() - .5; bits.push({ m, vx: car.vx * .7 + r() * 5, vy: 2.5 + Math.random() * 2.5, vz: car.vz * .7 + r() * 5, a: r() * 14, b: r() * 14, t: 0 }); } while (bits.length > 14) W.scene.remove(bits.shift().m); }
const e4 = new V.Vector3();
function debris(dt) { for (const b of bits) { if (b.rest) continue; b.t += dt; b.vy -= 13 * dt; b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt; b.m.rotateX(b.a * dt); b.m.rotateZ(b.b * dt); const c = b.m.geometry && b.m.geometry.boundingSphere ? e4.copy(b.m.geometry.boundingSphere.center).applyMatrix4(b.m.matrixWorld) : b.m.position, g = query(c.x, c.z).h + .06; if (c.y < g) { b.m.position.y += g - c.y; b.vy = Math.abs(b.vy) * .28; b.vx *= .6; b.vz *= .6; b.a *= .5; b.b *= .5; if (b.t > 1 && Math.abs(b.vx) + Math.abs(b.vz) < .6 || b.t > 6) b.rest = 1; } } }
// odłamki i kurz w miejscu uderzenia
function crash(h) { if (h.e < 3) return; const s = Math.sin(car.th), k = Math.cos(car.th), x = car.x + s * h.z + k * h.x, z = car.z + k * h.z - s * h.x, n = Math.min(26, 5 + h.e * 1.4), R = () => Math.random() - .5; for (let i = 0; i < n; i++) W.puff(x + R() * .5, car.y + R() * .6, z + R() * .5, car.vx * .4 + R() * 7, 1 + Math.random() * 4, car.vz * .4 + R() * 7, .02 + Math.random() * .05, .9, i % 2 ? 1 : 2); for (let i = 0; i < n * .4; i++) W.puff(x, car.y - .1, z, R() * 3, .6 + Math.random(), R() * 3, .5 + Math.random() * .5, .8, 0); }
const lvc = v => v < .06 ? '#c3d1ca' : v < .3 ? '#ffd21f' : v < .6 ? '#ff8a1f' : '#ff3b2f';
// schemat auta z góry: rysowany raz, potem zmieniają się tylko kolory części; świeże trafienie miga na biało
let mapE = null, mapV = [], mapNowa = true;
function dmgMap() {
  if (!mapE) {
    const w = (x, y) => `<rect x="${x}" y="${y}" width="7" height="15" rx="2"/>`;
    $('dmap').innerHTML = `<svg viewBox="0 0 48 78" role="img" aria-label="Uszkodzenia auta"><path d="M10 14Q24 1 38 14L37 20Q24 15 11 20Z"/><path d="M11 66Q24 70 37 66L38 71Q24 78 10 71Z"/><path d="M10 34H15V62L10 64Z"/><path d="M38 34H33V62L38 64Z"/><path d="M12 22Q24 17 36 22V31H12Z"/>${w(1, 14)}${w(40, 14)}${w(1, 52)}${w(40, 52)}<path d="M17 34H31V62Q24 65 17 62Z" fill="#c3d1ca" opacity=".45"/><circle cx="24" cy="44" r="4.6" style="fill:none;stroke-width:3"/></svg><span id="dmg" class="num"></span>`;
    mapE = [...$('dmap').querySelectorAll('path:not([opacity]),rect,circle')];
  }
  // kolejność jak w rysunku: przód, tył, lewy bok, prawy bok, silnik, 4 koła, kierownica
  const z = car.dm, t = z.tyre, s = z.susp;
  for (let i = 0; i < 10; i++) {
    const v = i === 0 ? z.f : i === 1 ? z.b : i === 2 ? z.l : i === 3 ? z.r : i === 4 ? z.eng : i === 9 ? Math.abs(z.steer) : t[i - 5] ? 1 : s[i - 5], o = mapV[i];
    if (v === o) continue;
    const e = mapE[i], c = lvc(v); mapV[i] = v; if (o === undefined || lvc(o) !== c) e.style[i === 9 ? 'stroke' : 'fill'] = c;
    if (!mapNowa && !calm && v > (o || 0) + .02 && e.animate) e.animate([{ opacity: 1, fill: i === 9 ? 'none' : '#fff', stroke: '#fff', strokeWidth: 4 }, { stroke: '#fff0', strokeWidth: 0 }], { duration: 260, iterations: 3 });
  }
  mapNowa = false;
  const p = Math.round(car.damage * 100); tx('dmg', p > 0 ? p + '%' : '');
}

// --- brud: błoto z mokrego, kurz z suchego, śnieg; bród i deszcz spłukują ---
const soil = { mud: 0, dust: 0, snow: 0, wet: 0, mudC: new V.Color(.16, .105, .055), dustC: new V.Color(.36, .3, .21) };
function grime(dt, c) { const v = c.speed || 0, q = KN[c.surf], w = W.cur.w, sl = 1 + (c.slide || 0) * 1.5 + Math.min(1, c.spin || 0), add = (k, r) => { soil[k] = clamp(soil[k] + r * dt * (1 - soil[k] * .75), 0, 1); }; if ((mode === 'race' || mode === 'replay') && c.on) {
    if (c.surf === 7) { for (const k of ['mud', 'dust', 'snow']) soil[k] = Math.max(k === 'mud' ? .12 : 0, soil[k] - dt * .5); soil.wet = 1; }
    else if (q === 6 || c.surf === 12 && w > .2) add('mud', v * .0021 * sl); else if (q === 3 || q === 4) add('snow', v * (q === 4 ? .0016 : .0006) * sl); else if (q === 1) { if (w > .35 && v > 8) { add('mud', v * .00006); } } else if (q !== 5) { if (w > .3) add('mud', v * .00085 * sl); else { add('dust', v * .00062 * sl); add('mud', v * .00009 * sl); } }
    if (c.d > T.Hw + .4 && q !== 3 && q !== 4 && v > 4) add('mud', v * .0016); }
  if (w > .4) { soil.dust = Math.max(0, soil.dust - dt * .03 * w); } soil.wet = clamp(soil.wet + dt * (w > .3 ? .2 * w : -.02), 0, 1); W.carM.soil(soil); }

// --- powtórka telewizyjna: zapis przejazdu 30 razy na sekundę i reżyser, który przełącza kamery ---
const RP = { n: 28, dt: 1 / 30, buf: null, len: 0, ev: [], j: null, t: 0 }; let R = null;
const RK = ['x', 'y', 'z', 'th', 'pitch', 'roll', 'steer', 'vf', 'vl', 'vx', 'vz', 'w', 'beta', 'slide', 'spin', 'uf', 'ur', 'rpm', 's', 'gas'];
function zapisz(dt, o) { // o: skok auta na trasę, bez płynnego przejścia
  RP.t += dt; if (RP.len && RP.t < RP.len * RP.dt) return; const N = RP.n; if (!RP.buf || (RP.len + 1) * N > RP.buf.length) { if (RP.len > 27000) return; const b = new Float32Array(Math.max(N * 3600, RP.buf ? RP.buf.length * 2 : 0)); if (RP.buf) b.set(RP.buf); RP.buf = b; }
  const b = RP.buf, k = RP.len * N; RK.forEach((q, i) => { b[k + i] = car[q] || 0; }); for (let i = 0; i < 4; i++) b[k + 20 + i] = car.wheel[i].y - car.y; b[k + 24] = car.surf; b[k + 25] = (car.on ? 1 : 0) + (inp.brake > .05 ? 2 : 0) + (inp.hand ? 4 : 0) + (car.gear || 0) * 8; b[k + 26] = car.q || 0; b[k + 27] = inp.steer || 0; RP.len++;
}
const zdarz = o => { if (mode === 'race' && RP.ev.length < 600) RP.ev.push(Object.assign({ t: RP.t }, o)); };
function odtworz(t) { const N = RP.n, b = RP.buf, u = clamp(t / RP.dt, 0, RP.len - 1.001), i = Math.floor(u), f = u - i, A = i * N, B = Math.min(RP.len - 1, i + 1) * N, skok = Math.hypot(b[B] - b[A], b[B + 2] - b[A + 2]) > 5, g = skok ? 0 : f;
  RK.forEach((q, k) => { let d = b[B + k] - b[A + k]; if (k === 3) d = Math.atan2(Math.sin(d), Math.cos(d)); car[q] = b[A + k] + d * g; }); for (let k = 0; k < 4; k++) { car.wheel[k].y = car.y + b[A + 20 + k] + (b[B + 20 + k] - b[A + 20 + k]) * g; car.wheel[k].g = car.wheel[k].y - .32; }
  car.surf = b[A + 24]; const m = b[A + 25] | 0; car.on = !!(m & 1); car.gear = m >> 3; inp = { steer: 0, gas: car.gas, brake: m & 2 ? 1 : 0, hand: !!(m & 4) }; car.q = b[A + 26]; car.skret = b[A + 27]; car.speed = Math.hypot(car.vx, car.vz); if (skok) R.skok = 1; const q = query(car.x, car.z, car.s); car.d = q.d; car.lat = q.lat; }
function powtorka(done) { if (!RP.len || !RP.j) return done(); const j = RP.j; job = j; S.init(); S.hush(); S.engine(j.eng || { cyl: 4, rev: 1 }); S.play('odcinek'); scena(j); R = { t: 0, e: 0, k: 0, done, shot: null, tempo: 1, wol: 0, ost: '' }; mode = 'replay'; cam.clearViewOffset(); cam.up.set(0, 1, 0); $('menu').hidden = $('hud').hidden = true; document.body.classList.remove('playing'); $('film').hidden = false; $('film').className = 'rp'; $('ftxt').textContent = 'Powtórka'; $('fspan').textContent = opt.kr !== undefined && padOn ? 'A: inna kamera, B: koniec' : 'Dotknij z prawej: inna kamera, z lewej: koniec';
  $('film').onclick = e => { if (R.t < .5) return; const w = $('stage').getBoundingClientRect(), x = rot ? (e.clientY - w.top) / w.height : (e.clientX - w.left) / w.width; (rot < 0 ? 1 - x : x) > .4 ? ujecie() : koniecR(); }; if (document.activeElement) document.activeElement.blur(); }
function koniecR() { const d = R.done; R = null; $('film').hidden = true; $('film').className = ''; $('fspan').textContent = FSP; hideHud(); setQ(clamp(prg(), T.start, T.finish)); car.vx = car.vz = car.w = 0; for (let i = 0; i < 60; i++) { car.step(H, IDLE); car.vx = car.vz = car.w = 0; } car.hit = car.land = 0; car.hits.length = 0; filmed = false; th0 = car.th; mode = 'menu'; snap = true; S.hush(); S.play('menu'); d(); }
const FSP = 'Dotknij lub naciśnij przycisk, żeby pominąć';
const osi = (s, lat, up) => { if (T.loop) s = ((s % T.loop) + T.loop) % T.loop; const i = clamp(s / DS, 0, T.N - 1.01), a = P[i | 0], f = (i % 1) * DS, x = a.x + Math.cos(a.th) * lat + Math.sin(a.th) * f, z = a.z - Math.sin(a.th) * lat + Math.cos(a.th) * f; return [x, a.y + up, z]; };
const KAM = { bok: 6.5, luk: 7, heli: 7, gora: 4.5, kolo: 4, maska: 4, dron: 6, tyl: 5 }, KOL = ['bok', 'heli', 'luk', 'kolo', 'bok', 'dron', 'luk', 'gora', 'bok', 'maska', 'luk', 'tyl'];
// miejsce dla operatora przy trasie: z boku, z widokiem na jak najdłuższy kawałek drogi, bez drzew i skarp po drodze
function statyw(wys) { const v = Math.max(8, car.speed || 0), s0 = car.s + v * 1.8 + 10; let best = null; for (const ds of [0, 14, -10, 28]) for (const e of [1, -1]) for (const od of wys ? [2, 5] : [1.6, 3.4, 6]) { const s = T.loop ? s0 + ds : Math.min(s0 + ds, T.N * DS - 12), p = P[Math.round((T.loop ? s % T.loop : s) / DS) % T.N]; if (!p) continue; const mur = (e > 0 ? p.wl : p.wr) || 99, lat = e * Math.min(T.Hw + od, mur - .6), c = osi(s, lat, 0), g = query(c[0], c[2], s).h; c[1] = Math.max(g + (wys ? 5.5 : 1.5), p.y + (wys ? 6 : 1.25)); if (Sim.zajete(c[0], c[2], c[1] - 1, .5)) continue;
    let zle = Math.abs(ds) * .02 + (p.k * e < 0 ? .5 : 0); for (const a of [-34, -22, -11, 0, 10, 20]) { const q = osi(s + a, 0, .7); for (let u = .12; u < .95; u += .11) { const x = c[0] + (q[0] - c[0]) * u, y = c[1] + (q[1] - c[1]) * u, z = c[2] + (q[2] - c[2]) * u; if (Sim.zajete(x, z, y, .35)) { zle += .5; break; } if (query(x, z, s).h > y - .1) { zle += 1; break; } } } if (!best || zle < best.zle) best = { zle, c, s }; } return best && best.zle < (wys ? 3 : 2.6) ? best : null; }
function ujecie(typ) { let k = typ; if (!k) { for (let i = 0; i < 6; i++) { k = KOL[R.k++ % KOL.length]; if (k !== R.ost) break; } } let st = null; if (k === 'bok' || k === 'luk') { st = statyw(k === 'luk'); if (!st) k = ['heli', 'dron', 'kolo'][R.k % 3]; } if (T.def.theme === 'tokio' && (k === 'heli' || k === 'gora')) k = 'dron';
  // helikopter leci bokiem tylko nad otwartym terenem, w lesie trzyma się przecinki nad drogą
  let wol = 1; if (k === 'heli') for (let i = -1; i < 9 && wol; i++) for (const l of [6, 11, 16]) for (const e of [1, -1]) { const c = osi(car.s + i * 22, l * e, 0); if (Sim.zajete(c[0], c[2], c[1] + 2, 2.5)) wol = 0; }
  R.ost = k; R.shot = { wol, k, t: 0, st, a: car.th, o: Math.random() < .5 ? -1 : 1, l: null, p: null, f: 0 }; }
function replayTick(dt) { const f = R.t < .6 ? 1 : R.wol > 0 ? .32 : 1; R.tempo += (f - R.tempo) * Math.min(1, dt * 9); const d = dt * R.tempo; R.wol -= dt; R.t += d; odtworz(R.t); const o = R.shot;
  // zwolnienie tuż przed skokiem i mocnym uderzeniem
  for (let i = R.e; i < RP.ev.length && RP.ev[i].t < R.t + .28; i++) { const q = RP.ev[i]; if (!q.z && (q.u > .42 || q.lot > .55)) { q.z = 1; if (R.t - (R.zw || -9) > 5) { R.wol = 1.5; R.zw = R.t; } } }
  while (R.e < RP.ev.length && RP.ev[R.e].t <= R.t) { const q = RP.ev[R.e++]; if (q.hits) { car.dm = q.dm; car.damage = q.dm.tot; car.hits.push(...q.hits); } if (q.u) car.hit = q.u; if (q.land) car.land = q.land; }
  if (R.skok) { R.skok = 0; ujecie(); return; } if (!o) return ujecie('bok'); o.t += dt; const st = o.st; let kon = o.t > KAM[o.k] + (R.wol > 0 ? 2 : 0); if (st) { const da = T.loop ? ((car.s - st.s + T.loop * 1.5) % T.loop) - T.loop / 2 : car.s - st.s; kon = da > 26 && o.t > 1.5 || o.t > 13 || o.t > 5 && car.speed < 2; } if (kon) ujecie(); if (R.t >= (RP.len - 2) * RP.dt) koniecR(); }
function replayCam(dt) { const o = R && R.shot; if (!o) return; const s = Math.sin(car.th), k = Math.cos(car.th), v = car.speed || 0, loc = (x, y, z) => [car.x + k * x + s * z, car.y + y, car.z - s * x + k * z], g = (c, m) => { c[1] = Math.max(c[1], query(c[0], c[2], car.s).h + m); return c; }; let c, l = [car.x, car.y + .25, car.z], fov = 40, q = 9, near = .5;
  { const t = Math.atan2(car.vx, car.vz), d = v > 3 ? Math.atan2(Math.sin(t - o.a), Math.cos(t - o.a)) : 0; o.a += d * Math.min(1, dt * 1.7); } const S0 = Math.sin(o.a), C0 = Math.cos(o.a), rel = (x, y, z) => [car.x + C0 * x + S0 * z, car.y + y, car.z - S0 * x + C0 * z];
  if (o.st) { c = o.st.c; const d = Math.hypot(car.x - c[0], car.y - c[1], car.z - c[2]); fov = clamp(1050 / (d * 1.7 + 9), 17, 62); q = 7; near = .3; l = [car.x + car.vx * .1, car.y + .3, car.z + car.vz * .1]; }
  else if (o.k === 'heli' && !o.wol) { c = osi(car.s - 13 + o.t * .9, 0, 13 - o.t * .4); c[1] = Math.max(c[1], car.y + 8); fov = 42; l = [car.x + car.vx * .25, car.y, car.z + car.vz * .25]; q = 6; }
  else if (o.k === 'heli') { const a = o.t * .1 * o.o; c = g(rel(o.o * (11 + a * 6), 13 + o.t * .4, -15 + o.t * 1.6), 6); fov = 34; l = [car.x + car.vx * .35, car.y, car.z + car.vz * .35]; q = 4; }
  else if (o.k === 'gora') { c = rel(0, 24 - o.t * 1.3, -3); fov = 42; l = [car.x + S0 * 1.5 + car.vx * .22, car.y, car.z + C0 * 1.5 + car.vz * .22]; q = 12; }
  else if (o.k === 'dron') { c = g(rel(o.o * (3.4 - o.t * .5), 2.4 + o.t * .12, -8.2 + o.t * .5), 1.2); fov = 52; }
  else if (o.k === 'tyl') { c = g(rel(o.o * 2.2, 1, 7.4 - o.t * .35), .6); fov = 46; }
  else if (o.k === 'kolo') { c = loc(o.o * 1.42, .06, -1.75); l = loc(o.o * .72, -.02, 2.2); fov = 66; q = 60; near = .08; }
  else { c = loc(o.o * .52, .92, -.35 + 2.9); l = loc(o.o * -.15, .55, -1.2); fov = 58; q = 60; near = .1; }
  const m = W.carM; if (!o.l || o.t < dt * 1.5) { o.l = l; o.p = c; } else { const e = Math.min(1, dt * q); o.l = o.l.map((x, i) => x + (l[i] - x) * e); if (Math.hypot(o.l[0] - l[0], o.l[2] - l[2]) > 7) o.l = l; const e2 = o.k === 'heli' ? Math.min(1, dt * 5) : 1; o.p = o.p.map((x, i) => x + (c[i] - x) * e2); }
  cam.position.set(...o.p); if (o.k === 'kolo' || o.k === 'maska') { cam.position.y += (Math.random() - .5) * .008 * Math.min(1, v / 20); } if (o.k === 'gora') cam.up.set(S0, 0, C0); else cam.up.set(0, 1, 0); look.set(...o.l); cam.lookAt(look); cam.up.set(0, 1, 0); W.near.value = near; const F1 = o.f ? o.f + (fov - o.f) * Math.min(1, dt * 4) : fov; o.f = F1; if (Math.abs(cam.fov - F1) > .02) { cam.fov = F1; cam.updateProjectionMatrix(); } snap = false; }

// --- rysowanie auta i kurzu ---
let spinA = 0, wasW = 0, ripT = 0; const acc2 = {};
const KN = Sim.KIN, kind = c => c.surf === 7 ? 10 : KN[c.surf] === 6 ? 6 : KN[c.surf] > 2 ? 5 : W.cur.w > .4 ? 4 : KN[c.surf] === 1 ? 3 : 0;
// ile razy w tej klatce wypuścić dany strumień (n na sekundę)
const flow = (id, n, dt) => { const a = (acc2[id] || 0) + Math.min(n, 220) * dt, k = Math.floor(a); acc2[id] = a - k; return Math.min(k, 14); };
function spray(dt, s, k) {
  const c = car, v = c.speed || 0, sl = c.slide || 0, sp = Math.min(1.5, c.spin || 0), R = () => Math.random() - .5, wet = W.cur.w, on = c.on, pw = Math.min(1.6, v / 26) + sl * .9 + sp * .8;
  // punkt za kołem: i 0-3, prędkość do tyłu b, w górę u, na boki l (na zewnątrz auta)
  const at = (i, b, u, l, size, life, kd, back = .35) => { const f = i < 2 ? 1.28 : -1.32, e = i % 2 ? -1 : 1, lx = e * (.8 + R() * .16), lz = f - back; W.puff(c.x + s * lz + k * lx, c.wheel[i].g + .12, c.z + k * lz - s * lx, c.vx * b + k * e * l + R() * 1.2, u, c.vz * b - s * e * l + R() * 1.2, size, life, kd); }, rear = () => 2 + (Math.random() * 2 | 0), any = () => Math.random() * 4 | 0;
  if (!on || mode === 'menu') { wasW = 0; return; } const q = KN[c.surf], bk = c.surf === 11 ? 1.9 : c.surf === 14 ? 1.7 : c.surf === 9 ? .8 : c.surf === 10 ? 1.1 : 1;
  if (q === 7) {
    if (!wasW && v > 4) { const m = Math.min(1, v / 24); for (let i = 0; i < 46; i++) { const f = i % 2, u = Math.random(); at(f, .62 + R() * .3, (2.2 + u * 4.6) * (.5 + m * .7), (1.5 + Math.random() * 6) * (.45 + m * .7), .5 + Math.random() * .8, .6 + Math.random() * .55, 10, -.5); } for (let i = 0; i < 60; i++) at(i % 2, .6 + R() * .5, (2.5 + Math.random() * 6) * (.5 + m * .6), R() * 3 + (1 + Math.random() * 7) * m, .05 + Math.random() * .07, 1 + Math.random() * .5, 7, -.4); W.ripple(c.x + s * 1.3, c.z + k * 1.3, .5 + m); shake = Math.max(shake, m * .45); if (m > .35) S.splash(m); }
    if (v > 1.5) { const m = Math.min(1.2, v / 20); for (let n = flow('wa', 26 + 110 * m, dt); n--;) at(Math.random() < .7 ? n % 2 : any(), .45 + R() * .3, 1 + Math.random() * 3.6 * m + .4, 1 + (1 + Math.random() * 4.5) * m, .35 + Math.random() * .55 * (.6 + m), .45 + Math.random() * .4, 10, -.1); for (let n = flow('dr', 90 * m, dt); n--;) at(any(), .5 + R() * .4, 1.5 + Math.random() * 4.5 * m, 1 + Math.random() * 6 * m, .04 + Math.random() * .06, .9, 7); for (let n = flow('mi', 22 * m, dt); n--;) at(rear(), .3, .9 + Math.random(), R() * 2, .7, .9, 4); }
    ripT -= dt; if (ripT <= 0) { ripT = v > 1 ? .13 : .8; const e = ripT < .2 ? (Math.random() < .5 ? 1 : -1) : 0; W.ripple(c.x + k * e * .8 - s * .6, c.z - s * e * .8 - k * .6, Math.min(1, .16 + v * .04)); }
  } else if (q === 6) {
    for (let n = flow('mu', pw * 160, dt); n--;) at(any(), .72 + R() * .4 - sp * .3, 1.8 + Math.random() * 4.2 * Math.min(1.3, pw), .8 + Math.random() * 3.4, .03 + Math.random() * .07, .8 + Math.random() * .4, 6); for (let n = flow('ms', pw * 70, dt); n--;) at(rear(), .7 + R() * .2, 1.6 + Math.random() * 2.8, .5 + Math.random() * 2.4, .34 + Math.random() * .4, .6, 12);
    if (v > 6) for (let n = flow('mw', pw * 60, dt); n--;) at(any(), .75, 1.2 + Math.random() * 2.2, 1.2 + Math.random() * 2.8, .4, .55, 12);
  } else if (q > 2) {
    const ice = q === 5 ? .3 : 1, deep = q === 4 ? 1.7 : 1; for (let n = flow('sn', pw * 85 * ice * deep, dt); n--;) at(q === 4 ? any() : rear(), .74 + R() * .2, .9 + Math.random() * 2.1 * deep, Math.random() * 1.9 * deep, .4 + Math.random() * .45, .55 + Math.random() * .5, 5); for (let n = flow('sc', pw * 20 * ice * deep, dt); n--;) at(any(), .72, 1.6 + Math.random() * 2.6, Math.random() * 2.4, .035 + Math.random() * .08, .8, 8); if (v > 6) for (let n = flow('sl', Math.min(1.5, pw) * 13 * ice, dt); n--;) at(rear(), .42, .8 + Math.random() * .6, R() * 1.8, 1.2 + Math.random() * .7, 2.2 + Math.random(), 11, 1.1);
  } else if (q === 1) {
    if (wet > .35 && v > 5) { for (let n = flow('am', v * 2.4 * wet, dt); n--;) at(any(), .5, .5 + Math.random() * 1.3, Math.random() * 1.2, .38, .65, 4); for (let n = flow('ad', v * 1.5 * wet, dt); n--;) at(any(), .55, 1 + Math.random() * 2, Math.random() * 1.8, .03 + Math.random() * .03, .6, 7); } else if (sl > .45 || sp > .6) for (let n = flow('sm', 38 * Math.max(sl, sp * .6), dt); n--;) at(rear(), .2, .4 + Math.random() * .5, R(), .5, 1 + Math.random() * .6, 3);
  } else if (wet > .4) {
    for (let n = flow('gw', pw * 46, dt); n--;) at(any(), .72, .8 + Math.random() * 2, Math.random() * 1.6, .4, .55, n % 3 ? 4 : 12); for (let n = flow('gm', pw * 42, dt); n--;) at(any(), .72 + R() * .3, 1.2 + Math.random() * 2.8, Math.random() * 2, .03 + Math.random() * .07, .8, 6);
  } else {
    const dry = (1 - wet * 1.6) * bk; for (let n = flow('du', pw * 85 * dry, dt); n--;) at(n % 5 ? rear() : any(), .74 + R() * .2, .5 + Math.random() * 1.4, Math.random() * 1.7, .45 + Math.random() * .45, .7 + Math.random() * .6, 0); if (v > 4) for (let n = flow('dl', Math.min(1.7, pw) * 21 * dry, dt); n--;) at(rear(), .4 + Math.random() * .15, .5 + Math.random() * .7, R() * 1.8, 1.3 + Math.random() * 1.1, 2.8 + Math.random() * 1.6, 9, 1.2);
    for (let n = flow('st', (sl * 60 + sp * 60 + Math.min(1, v / 30) * 16), dt); n--;) at(rear(), .66 - sp * .4 + R() * .3, 1.2 + Math.random() * 2.8, R() * 3, .025 + Math.random() * .05, .8, 1);
  } wasW = q === 7 ? 1 : 0;
}
function drawCar(dt) {
  // przechył od sił jest narysowany półtora raza mocniej, niż wychodzi z obliczeń
  const M = W.carM, c = car; if (M.blacha && M.blacha.sk) M.blacha.klatka(performance.now()); { const h = M.blacha && M.blacha.hang; if (h) h.G.rotation.z = h.r + (c.on ? Math.sin(performance.now() * .031) * .02 * Math.min(1, (c.speed || 0) / 16) : 0); } const tk = c.tarka && mode === 'race' ? c.tarka : 0; M.car.position.set(c.x, c.y - .205 + (tk ? (Math.random() - .4) * .035 * (.6 + tk) : 0), c.z); { const w = c.wheel, tw = c.C.tw, gr = c.on ? clamp((w[0].g + w[2].g - w[1].g - w[3].g) / (4 * tw), -.6, .6) : c.roll; M.car.rotation.set(-c.pitch, c.th, gr + (c.roll - gr) * .8 + (tk ? (Math.random() - .5) * .022 : 0), 'YXZ'); } M.car.visible = !(opt.cam === 2 && mode !== 'menu' && mode !== 'film' && mode !== 'replay');
  spinA += ((c.vf || 0) + (c.spin || 0) * 9) * dt / (c.C.rw || .32); const s = Math.sin(c.th), k = Math.cos(c.th);
  const kp = c.on ? clamp((c.wheel[0].g + c.wheel[2].g - c.wheel[1].g - c.wheel[3].g) / (4 * c.C.tw), -.6, .6) : c.roll;
  // koła skręcają wyraźniej, niż wynika z samej fizyki: widać ruch gałki, a w poślizgu kontrę
  const mb = Math.min(1, Math.abs(c.beta || 0) * 3.2), ch = mode === 'race' || mode === 'replay' ? (mode === 'replay' ? c.skret || 0 : inp.steer || 0) : 0; skr += (clamp(c.steer * (1.2 + .4 * mb) + ch * .22 * (1 - mb), -.56, .56) - skr) * Math.min(1, dt * 8);
  M.wheels.forEach((w, i) => { const lz = i < 2 ? M.wbA : -M.wbB, lx = i % 2 ? -M.tw : M.tw; /* koło jest przykręcone do nadwozia: jedzie z nim także na stromym zboczu, a w pionie ma tylko prawdziwy skok zawieszenia */ kv.set(lx, 0, lz).applyQuaternion(M.car.quaternion).add(M.car.position); ku.set(0, 1, 0).applyQuaternion(M.car.quaternion); const zs = c.C.z0; w.position.copy(kv).addScaledVector(ku, clamp((c.wheel[i].y - kv.y) / Math.max(.5, ku.y), -zs * .6, zs * .5)); const z = c.dm, e = i % 2 ? -1 : 1, sb = z.susp[i], fl = z.tyre[i]; if (fl) w.position.y -= .055; w.rotation.set(-c.pitch, c.th + (i < 2 ? skr : 0) + e * sb * .13, kp + e * sb * .16 + (fl ? Math.sin(spinA * 1.0) * .05 : 0), 'YXZ'); { const t = w.userData.sp; t.scale.set(1, fl ? .93 : 1, fl ? .97 : 1); } { const u = i < 2 ? c.uf : c.ur, sp = w.userData.sp; sp.rotation.x = u === undefined ? spinA : (sp.rotation.x + u * dt / (c.C.rw || .32)) % 6.2832; } w.visible = M.car.visible; });
  M.tail.emissiveIntensity = mode !== 'menu' && (inp.brake || inp.hand) ? 3.2 : W.night ? .9 : .12; M.cofanie = mode === 'race' && (c.vf || 0) < -.4; { const q = query(c.x, c.z, c.s), nx = q.h, a = query(c.x + s * 1.2, c.z + k * 1.2, c.s).h, b = query(c.x - s * 1.2, c.z - k * 1.2, c.s).h, e = query(c.x + k * .7, c.z - s * .7, c.s).h, f = query(c.x - k * .7, c.z + s * .7, c.s).h; M.blob.position.set(c.x, (a + b) / 2 + .03, c.z); M.blob.rotation.set(-Math.atan2(a - b, 2.4), c.th, Math.atan2(e - f, 1.4), 'YXZ'); M.blob.material.opacity = clamp(1 - (c.y - nx - .45) * 1.4, 0, 1) * (W.night === 1 ? .5 : .85); M.blob.visible = M.car.visible; }
  spray(dt, s, k); if (M.soil) grime(dt, c); else if (mode === 'race' && KN[c.surf] !== 1 && c.surf !== 3 && c.surf !== 5) dirt = c.surf === 7 ? Math.max(0, dirt - dt * .25) : Math.min(1, dirt + dt * (c.speed || 0) * (KN[c.surf] === 6 ? .0022 : W.cur.w > .4 ? .00065 : .00035)); if (!M.soil) M.dirt(dirt, Sim.T.def.snow);
  { const g = c.dm ? c.dm.eng : 0; if (g > .25 && mode !== 'menu') for (let n = flow('eng', 6 + g * 26, dt); n--;) W.puff(c.x + s * 1.5 + (Math.random() - .5) * .7, c.y + .42, c.z + k * 1.5 + (Math.random() - .5) * .7, c.vx * .75, 1 + Math.random(), c.vz * .75, .28 + g * .35, .9 + g * .6, g > .6 && n % 2 ? 2 : 4); }
}

// --- pętla ---
let inp = { steer: 0, gas: 0, brake: 0, hand: false, assist: .5 }, acc = 0, last = 0, dpr = Math.min(devicePixelRatio || 1, opt.gfx ? 1.75 : 1.25); const H = 1 / 120;
let rozm = true;
function resize() {
  const small = document.body.classList.contains('touch') || document.body.classList.contains('haspad'), port = innerHeight > innerWidth, st = $('stage'); rot = opt.land && small && port ? (opt.flip ? -1 : 1) : 0;
  st.classList.toggle('rot', !!rot); st.classList.toggle('flip', rot < 0); canRot = small && port;
  rozm = true; }
// Zmiana rozmiaru czyści obraz, więc robimy ją dopiero tuż przed narysowaniem klatki. Inaczej na moment prześwituje zielone tło strony.
let rozW = 0, rozH = 0, rozD = 0;
function rozmiar() { rozm = false; const st = $('stage'), w = st.clientWidth, h = st.clientHeight; if (!w || !h || w === rozW && h === rozH && dpr === rozD) return; rozW = w; rozH = h; rozD = dpr; W.renderer.setPixelRatio(dpr); W.renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); W.pm.uniforms.h.value = h * dpr * .9; W.resized(); }
addEventListener('resize', resize); new ResizeObserver(resize).observe($('stage')); new MutationObserver(resize).observe(document.body, { attributes: true, attributeFilter: ['class'] }); resize();
function tick(dt) {
  inp = input(dt); if (mode === 'race' && !T.open) Sim.pomoc(car, inp, opt.ham / 100, opt.tor / 100); if (mode === 'count') { const a = Math.ceil(count); count -= dt; const b = Math.ceil(count); $('big').textContent = count > 3 ? '' : count > 0 ? b : 'START'; if (a !== b && b < 4) { beep(b ? 520 : 1040, b ? .15 : .5); say([b ? 'c' + b : 'go'], !b); } if (count <= 0) mode = 'race'; }
  if (mode === 'pause') return; if (mode === 'film') filmTick(dt); if (mode === 'replay') { replayTick(dt); if (mode !== 'replay') return; }
  acc = mode === 'replay' ? 0 : Math.min(acc + dt, .1); while (acc >= H) { acc -= H;
    stan(pv); pvOk = 1; const idle = IDLE; if (mode === 'race') { car.step(H, job.reczne ? Object.assign(inp, RECZNE) : inp); time += H; const w = Proba.krok(H, car); if (w) finish(w); } else if (mode === 'film') filmStep(H); else if (mode === 'done') { car.step(H, car.vf > 1 ? { steer: 0, gas: 0, brake: .7, hand: false, assist: 1 } : idle); } else { car.step(H, idle); car.vx = car.vz = car.w = 0; }
    if (mode === 'race') { const i = splits.length; if (i < SPLITS.length && prg() >= SPLITS[i] && car.d < 40) { const t = time + pen; splits.push(t); punkt(i, t); const nl = T.loop && i % 2 ? (i + 1) / 2 : 0; if (nl) { lapT.push(t - (nl > 1 ? splits[i - 2] : 0)); if (nl < T.laps) flash((nl === T.laps - 1 ? 'Ostatnie okrążenie' : `Okrążenie ${nl + 1} z ${T.laps}`) + '. Poprzednie: ' + fmt(lapT.at(-1)), 3.2); } if (best && best.length === SPLITS.length) { const d = t - best[i]; $('delta').textContent = dfmt(d); $('delta').className = 'num ' + (d < 0 ? 'good' : 'bad'); } else $('delta').textContent = nl || !T.loop ? fmt(nl ? lapT.at(-1) : t) : ''; if (i === SPLITS.length - 1) finish(); } } }
  if (mode === 'race') { zapisz(dt); lot = car.on ? 0 : lot + dt; if (car.hits.length || car.hit || car.land) zdarz({ u: car.hit, land: car.land, hits: car.hits.length ? car.hits.slice() : null, dm: car.hits.length ? JSON.parse(JSON.stringify(car.dm)) : null }); if (lot > .45 && lot - dt <= .45) zdarz({ lot: .6 }); }
  if (car.hits.length) { if (W.carM.hit) { let m = 0; for (const h of car.hits) { m = Math.max(m, h.e); crash(h); } if (m > 2.5) throwOff(W.carM.hit(car.dm), car.hits[0]); } car.hits.length = 0; } debris(dt);
  { let n = 0; for (const w of car.wheel) if (w.tar && w.N > 50) n++; car.tarka = car.speed > 3 ? n / 4 : 0; if (n && car.speed > 3) { shake = Math.max(shake, Math.min(.42, .12 + car.speed / 130) * (n > 1 ? 1.25 : 1)); if (!(tarT > 0)) { padRumble(.35 + n * .12, 90); tarT = .08; } } tarT -= dt; }
  if (car.hit) { bang(car.hit, 300); padRumble(car.hit, 180); shake = Math.max(shake, car.hit * 2); if (car.hit > .15 && !W.carM.hit) { W.carM.dent(car.hit, car.hitFront); W.carM.parts(car.damage); } if (car.hit > .3 && mode === 'race' && time - lastCry > 6) { lastCry = time; say([car.hit > .6 ? 'big' : 'hit'], true); } car.hit = 0; }
  if (car.land) { bang(car.land * .7, 130); padRumble(car.land * .7, 120); shake = Math.max(shake, car.land); { const kd = kind(car), cl = kd === 6; for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 2.6; W.puff(car.x + Math.cos(a) * 1.1, car.y - .3, car.z + Math.sin(a) * 1.6, car.vx * .4 + Math.cos(a) * v, (cl || kd === 10 ? 2 : .6) + Math.random(), car.vz * .4 + Math.sin(a) * v, cl ? .1 : .6 + Math.random() * .4, 1.1, kd); } } car.land = 0; }
  if (mode === 'race' && T.open) terenTick(dt);
  if (mode === 'race') {
    if (count < 1 && count > -1) { count -= dt; if (count < -.8) $('big').textContent = ''; }
    // skrót przez las: pominięty kawałek trasy = powrót na miejsce, z którego auto zjechało
    if (car.d < 6) { const sq = prg(); if (sq > lastS + 70 && lastS) { car.s = car.q = lastS; recover(); flash('Ominięty fragment trasy, +5 s', 3); } else lastS = Math.max(lastS, sq); }
    if (car.d > 55) recover(); if (car.damage >= 1) { finish({ dnf: true, ok: false, msg: 'Auto rozbite. Koniec jazdy.' }); return; }
    if (job.cele) { celeHud(); const m = Proba.slowo(); if (m) flash(m, 1.6); } const p = P[Math.round(car.s / DS)]; const back = !T.open && car.speed > 4 && car.d < 6 && (car.vx * Math.sin(p.th) + car.vz * Math.cos(p.th)) < -3; wrong = back && !job.reczne ? wrong + dt : 0; if (wrong > 1.5) { flash('Zły kierunek', .5); if (time - lastCry > 6) { lastCry = time; say(['wrong'], true); } }
    stuck = car.speed < 1 && (inp.gas > .5) && time > 4 ? stuck + dt : 0; if (stuck > 2.5) flash(T.open ? padOn ? 'Utknąłeś? Wyciągarka: X' : 'Utknąłeś? Użyj wyciągarki' : 'Utknąłeś? Wróć na drogę.', 1);
  }
  if (cpT > 0 && (cpT -= dt) <= 0) $('cp').hidden = true;
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').textContent = '';
}
const hudM = {}, tx = (id, v) => { if (hudM[id] !== v) { hudM[id] = v; $(id).textContent = v; } }; // na ekran idzie tylko to, co się zmieniło
function hud() {
  if (mode === 'menu' || mode === 'pause' || mode === 'film' || mode === 'replay' || $('hud').hidden) return; if (T.open) terenHud(); else tx('clock', fmt(time + pen)); tx('kmh', '' + Math.round((car.speed || 0) * 3.6)); { const q = clamp(car.rpm * 95, 5, 100) | 0, b = $('rev').firstChild, c = car.rpm > .93 ? 'max' : ''; if (hudM.rev !== q) { hudM.rev = q; b.style.transform = `scaleX(${q / 100})`; } if (hudM.rc !== c) { hudM.rc = c; b.className = c; } }
  tx('bieg', (car.low ? 'L' : '') + (car.rev ? 'R' : car.gear)); dmgMap(); if (T.open) return; { const q = (clamp((prg() - T.start) / (T.finish - T.start), 0, 1) * 200 | 0) / 2; if (hudM.pr !== q) { hudM.pr = q; $('prog').firstElementChild.style.transform = `scaleX(${q / 100})`; } } if (T.loop) { const n = Math.min(T.laps, lapT.length + 1); tx('lap', `okrążenie ${n} z ${T.laps}`); const c = $('kropka'); if (c) { const [x, y] = mXY(car); c.setAttribute('cx', x); c.setAttribute('cy', y); } } else if (mode !== 'done') pacenotes();
}
let lot = 0, skr = 0;
// Fizyka liczy 120 kroków na sekundę, ekran odświeża się w swoim rytmie. Rysujemy stan pomiędzy krokami, inaczej obraz drga.
const PF = ['x', 'y', 'z', 'th', 'pitch', 'roll', 'steer'], pv = new Float64Array(11), nv = new Float64Array(11); let pvOk = 0;
function stan(b) { for (let i = 0; i < 7; i++) b[i] = car[PF[i]]; for (let i = 0; i < 4; i++) b[7 + i] = car.wheel[i].y; }
function wstaw(b, c, f) { for (let i = 0; i < 7; i++) car[PF[i]] = b[i] + (c[i] - b[i]) * f; for (let i = 0; i < 4; i++) car.wheel[i].y = b[7 + i] + (c[7 + i] - b[7 + i]) * f; }
function render(dt) { if (!W.carM) return; if (rozm) rozmiar(); const mid = pvOk && (mode === 'race' || mode === 'done' || mode === 'film'); if (mid) { stan(nv); if (Math.hypot(nv[0] - pv[0], nv[2] - pv[2]) < 1.5) wstaw(pv, nv, clamp(acc / H, 0, 1)); } rysuj(dt); if (mid) wstaw(nv, nv, 0); }
function rysuj(dt) { if (job) { const w = cond(mode === 'film' || filmed ? 1 : mode === 'menu' ? 0 : clamp((prg() - T.start) / (T.finish - T.start), 0, 1)); W.weather(w, dt); Sim.env.wet = w.w; } drawCar(dt); W.dust(dt); camera(dt); W.follow(car); W.fall(dt, car.vx || 0, car.vz || 0); W.draw(); }
// Dobór jakości do telefonu: gdy klatki nie trzymają 60 na sekundę, gra schodzi po kolei: wygładzanie, rozmiar obrazu, trawa i drzewa w dali, odbicia i cienie.
// Dopiero gdy nawet najlżejszy obraz nic nie daje (np. tryb oszczędzania baterii trzyma 30 klatek), wraca do średniego i tam zostaje.
const JAK = [[1, 4, 0], [1, 2, 0], [.9, 2, 1], [.8, 2, 1], [.7, 2, 2], [.6, 0, 2], [.52, 0, 3]], JM = JAK.length - 1, Jk = { i: clamp(opt.jak2 ?? 1, 0, JM), n: 0, kl: new Float64Array(50), zle: 0, ok: 0, zak: {}, sr0: 0, stop: 0 };
const dprMax = () => Math.min(devicePixelRatio || 1, opt.gfx ? 1.75 : 1.25);
function jakosc(i, bez) { Jk.i = i; Jk.zle = Jk.ok = Jk.n = 0; dpr = Math.max(.6, dprMax() * JAK[i][0]); W.post.ms = JAK[i][1]; W.setLekko(JAK[i][2]); resize(); if (!bez) { opt.jak2 = i; save(); } }
function plynnosc(raw) { Jk.kl[Jk.n++] = raw; if (Jk.n < 50) return; Jk.n = 0; if (Jk.stop) return; const q = Jk.kl.sort(); let sr = 0; for (let i = 0; i < 45; i++) sr += q[i] / 45; // bez pięciu najgorszych: pojedyncze przycięcie to nie za słaby telefon
  if (sr > .0181) { Jk.ok = 0; if (++Jk.zle < 2) return; if (!Jk.sr0) Jk.sr0 = sr; if (Jk.i < JM) { Jk.zak[Jk.i] = 1; jakosc(Math.min(JM, Jk.i + (sr > .026 ? 2 : 1))); } else if (Jk.sr0 && sr > Jk.sr0 * .94) { jakosc(3); Jk.stop = 1; } else Jk.zle = 0; }
  else { Jk.zle = Jk.sr0 = 0; if (++Jk.ok >= 14 && Jk.i > 0 && !Jk.zak[Jk.i - 1]) jakosc(Jk.i - 1); } }
jakosc(Jk.i, 1);
function loop(t) {
  if (!window.__stop) requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; const dt = Math.abs(raw - 1 / 60) < .0016 ? 1 / 60 : clamp(raw, .001, .05); tick(dt); hud(); audio(); if (mode !== 'pause') wydech(dt); if (!(api.pusto && mode === 'menu')) render(mode === 'pause' ? 1e-5 : mode === 'replay' ? dt * R.tempo : dt);
  if ((mode === 'race' || mode === 'replay') && raw < .1) plynnosc(raw);
}
// Telefon potrafi zabrać grze kartę graficzną (mało pamięci, powrót z innej aplikacji). Wtedy pauza, a po oddaniu gra rysuje dalej.
{ const kan = W.renderer.domElement, nap = $('wait'); let zeg = 0;
  kan.addEventListener('webglcontextlost', e => { e.preventDefault(); if (mode === 'race' || mode === 'count') togglePause(); nap.textContent = 'Przywracam obraz…'; nap.hidden = false; zeg = setTimeout(() => { nap.textContent = 'Telefon wyłączył grafikę gry. Zamknij ją i otwórz ponownie.'; }, 6000); });
  kan.addEventListener('webglcontextrestored', () => { clearTimeout(zeg); W.post.drop(); rozW = 0; rozm = true; nap.hidden = true; }); }
W.onThunder = () => { setTimeout(() => bang(.9, 90), 500); };
let zmK = 0; const api = { wczytajOpt, testLoop: t => { const s = window.__stop; window.__stop = 1; loop(t); window.__stop = s; }, pusto: false, kat: null, garaz: v => W.garaz(v), POZ, poziom, PADM, KEYM, zlap, get lapie() { return !!lap; }, krec: false, zoom: false, jump(s) { setQ(s); lastS = s; ni = Math.max(0, T.notes.findIndex(n => n.s > s)); said = ni - 1; snap = true; count = -2; msgT = 0; $('big').textContent = $('msg').textContent = ''; }, run, resume, restart, powtorka, get rep() { return RP; }, get rywale() { return RV; }, get rr() { return R; }, get job() { return job; }, get maPowt() { return RP.len > 60 && !T.open; }, get teren() { return TR; }, reduktor, get redN() { return PNZ[redB()] || 'przycisk ' + redB(); }, get resN() { return PNZ[opt.padm.reset] || 'przycisk ' + opt.padm.reset; }, quit, showroom, opt, save, store, KEY, fmt, dfmt, resize, tick, hud, render, stepFx(dt) { drawCar(dt); W.dust(dt); }, key, vols, get film() { return F; }, endFilm() { if (mode === 'film') endFilm(); }, get canRot() { return canRot; }, start() { requestAnimationFrame(loop); }, setGfx(q) { opt.gfx = q; save(); W.setQuality(q); Jk.stop = 0; Jk.zak = {}; Jk.przed = 0; jakosc(0); }, get pad() { return padOn ? padName : padName === '!' ? '!' : ''; }, get car() { return car; }, get mode() { return mode; }, get time() { return time; }, get paused() { return mode === 'pause'; } };
return api;
})();
