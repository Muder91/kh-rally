// Próby licencyjne: cele sprawdzane w trakcie jazdy. Bez grafiki, używa tego game.js i tools/proby.js.
// Cel: { k: rodzaj, t: tekst na ekran, ... }; miejsca w metrach trasy, zakręty liczone od 1 w kolejności jazdy
(function (root) {
'use strict';
const D = 57.29578, L = []; let on = false, zak = [], t = 0, poza = false;
const kier = n => n.dir === 'L' ? 1 : -1, znak = n => (n.dir === 'L' ? 'L' : 'P') + n.grade;
function start(cele) { const T = root.Sim.T; on = !!cele; L.length = 0; t = 0; poza = false; zak = T.notes.filter(n => n.kind === 'turn'); for (const c of cele || []) L.push(Object.assign({}, c, { ok: c.k === 'trasa' || c.k === 'szkody' || c.k === 'czas' ? 1 : 0, w: 0, i: 0, f: 0, zle: 0, l: '' })); }
// zwraca null, póki próba trwa, albo { ok, msg }
function krok(dt, c) {
  if (!on) return null; t += dt; const T = root.Sim.T, s = c.s, v = c.speed * 3.6, kat = c.vf > 2 ? c.beta * D : 0; let end = null; const zle = m => { end = end || { ok: false, msg: m }; };
  for (const q of L) {
    if (q.k === 'vmax') { if (v > q.w) q.w = v; if (q.w >= q.v) q.ok = 1; else if (s > q.do) zle(`Za wolno: ${Math.round(q.w)} km/h, trzeba ${q.v}`); q.l = q.ok ? '' : Math.round(v) + ''; }
    else if (q.k === 'stop') { if (s > q.do + 2) zle('Za daleko, strefa minięta'); else if (s > q.od - 1 && c.speed < .6) { q.ok = 1; const b = L.find(x => !x.ok); end = end || (b ? { ok: false, msg: 'Zatrzymany, ale bez zaliczenia: ' + b.t } : { ok: true, msg: 'Zatrzymany w strefie' }); } }
    else if (q.k === 'biegi') { const n = zak[q.i]; if (!n) continue; if (s > n.s + 5 && s < n.s + 22 && c.gear > n.grade && !q.f) { q.f = 1; q.zle++; q.msg = `${znak(n)} na ${c.gear}. biegu: za szybko`; } if (s > n.s + 24) { if (!q.f) { q.w++; q.msg = `${znak(n)} zaliczony`; } q.f = 0; q.i++; } q.ok = q.i >= zak.length && q.zle <= q.max ? 1 : 0; q.l = q.w + '/' + zak.length; if (q.zle > q.max) zle(q.msg); }
    else if (q.k === 'trasa') { const p = c.d > T.Hw + 1.1; if (p && !poza) { q.w++; if (q.w > q.max) { q.ok = 0; zle('Poza trasą'); } } poza = p || poza && c.d > T.Hw + .3; }
    else if (q.k === 'poslizg') { const a = Math.abs(kat); if (s > q.od && s < q.do && a >= q.kat && a < 75 && c.speed > 4) q.w += dt; if (q.w >= q.czas) q.ok = 1; else if (s > q.do) zle(`Za krótki poślizg: ${q.w.toFixed(1)} s, trzeba ${q.czas} s`); q.l = Math.min(q.w, q.czas).toFixed(1) + ' s'; }
    else if (q.k === 'flick') { const n = zak[q.z[q.i] - 1]; if (!n) continue; const a = -kat * kier(n); if (s > n.s - 85 && s < n.s + 45) { if (!q.f && a < -5) { q.f = t; q.msg = 'Wychylenie. Teraz skręt!'; } if (q.f && t - q.f < 3.2 && a > 17) { q.w++; q.i++; q.f = 0; q.msg = 'Scandi flick!'; } } else if (s >= n.s + 45) { q.msg = q.f ? 'Za słabe przerzucenie tyłu' : 'Bez wychylenia w przeciwną stronę'; q.f = 0; q.i++; q.zle++; } q.ok = q.w >= q.ile ? 1 : 0; q.l = q.w + '/' + q.ile; if (q.z.length - q.zle < q.ile) zle(q.msg); }
    else if (q.k === 'obrot') { const p = T.P[Math.round(s / 2)], a = Math.abs(Math.atan2(Math.sin(c.th - p.th), Math.cos(c.th - p.th))) * D; if (s > q.od && s < q.do && a > 150) q.ok = 1; if (!q.ok && s > q.do) zle('Za daleko, bez obrotu'); q.l = q.ok ? '' : Math.round(a) + '°'; }
    else if (q.k === 'brama') { if (!q.f && s >= q.s) { q.f = 1; if (v <= q.v) q.ok = 1; else zle(`W bramce ${Math.round(v)} km/h, limit ${q.v}`); } }
    else if (q.k === 'szkody') { q.l = Math.round(c.damage * 100) + '%'; if (c.damage > q.max) { q.ok = 0; zle(`Uszkodzenia ${Math.round(c.damage * 100)}%, limit ${Math.round(q.max * 100)}%`); } }
  }
  if (end) on = false; return end;
}
const brak = () => L.find(q => !q.ok), slowo = () => { for (const q of L) if (q.msg) { const m = q.msg; q.msg = ''; return m; } return ''; };
root.Proba = { start, krok, brak, slowo, L, stop() { on = false; }, get on() { return on; } };
})(typeof window !== 'undefined' ? window : globalThis);
