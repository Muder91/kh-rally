// Trasa, teren i fizyka auta (bez grafiki). Używa tego index.html.
(function (root) {
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Trasy są opisane w data.js:
// ['S', długość m] prosta · ['L'|'R', stopień 1-6, kąt] zakręt (1 = nawrót, 6 = prawie prosto)
// trzeci element prostej: 'hopa', 'szczyt' albo 'bród'; ['asfalt'] / ['szuter'] / ['śnieg'] / ['lód'] / ['błoto'] zmienia nawierzchnię
// ['slimak', 'L'|'R'] wjazd ślimakiem na estakadę, ['zjazd'] zjazd z niej, ['szykana'] bloki na jezdni
// def: wide szerokość, hill pagórki, drop urwiska (m), rail barierki, bank zaspy, patch łaty nawierzchni, fords brody, zones strefy (miasto, wies, tunel)
const RADIUS = [0, 13, 21, 33, 52, 85, 140];
const SURF_ID = { szuter: 0, asfalt: 1, 'śnieg': 3, 'lód': 5, 'błoto': 6, 'bród': 7, 'kałuża': 7, beton: 8, ubity: 9, kamienisty: 10, piasek: 11, ziemia: 12, mokry: 13, piaszczysty: 14 };
// do czego podobna jest nawierzchnia (kurz, dźwięk): 0 szuter, 1 asfalt, 6 błoto
const KIN = [0, 1, 2, 3, 4, 5, 6, 7, 1, 0, 0, 0, 6, 1, 0];
const DS = 2, HALF = 2.3;

// losowa, ale zawsze taka sama trasa dla danego ziarna
// g.parts: rozdziały odcinka [nazwa, udział, opis z PART]; każdy ma własny rytm zakrętów, prostych i zdarzeń
function generate(g) {
  const R = rng(g.seed), out = []; let len = 0, head = 0, last = 0, sinceHop = 200; if (g.surf !== 'szuter') out.push([g.surf]); const plan = (g.then || []).slice(), parts = g.parts || null; let pi = -1, pe = 0, C = null, tot = 0, evL = '', evN = 0, was = g.surf; if (parts) for (const p of parts) tot += p[1];
  const S = (n, f, k) => { n = Math.max(6, Math.round(n / 2) * 2); out.push(f ? ['S', n, f, k] : ['S', n]); len += n; sinceHop = f === 'hopa' || f === 'szczyt' ? 0 : sinceHop + n; }, side = () => { let q = R() < .5 + clamp(head / 330, -.4, .4) ? -1 : 1; if (last === q && R() < .25) q = -q; if (Math.abs(head) > 95) q = -Math.sign(head); return q; };
  const turn = (q, gr, ang, x) => { out.push([q > 0 ? 'L' : 'R', gr, ang, x]); head += q * ang; last = q; len += RADIUS[gr] * ang * .01745; };
  out.push(['S', 110]); len = 110; let alt = false;
  while (len < g.len) {
    if (parts && len >= pe && pi < parts.length - 1) { pi++; C = parts[pi][2]; pe = Math.max(pe, 110) + parts[pi][1] / tot * (g.len - 110); const sf = C.surf || parts[pi][3] || g.surf; out.push(['#', parts[pi][0]]); if (sf !== was) { out.push([sf]); was = sf; } evN = 0; if (C.first) { evL = ''; ev(C.first); } }
    const mix = C && C.mix || g.mix, str = C && C.str || g.str, hop = C && C.hop !== undefined ? C.hop : g.hop;
    if (C && C.zone === 'tunel') { turn(side(), 5, 20 + Math.round(R() * 3) * 5); S(40 + R() * 50); continue; }
    if (C && C.ev && evN >= 1) { let q = R(), hit = ''; for (const k in C.ev) { q -= C.ev[k]; if (q <= 0) { hit = k; break; } } if (hit && hit !== evL) { evL = hit; evN = 0; ev(hit); continue; } } evN++; evL = '';
    let q = R(), gr = 6; for (let i = 0; i < 6; i++) { q -= mix[i]; if (q <= 0) { gr = i + 1; break; } } let sgn = side();
    const range = [[125, 165], [60, 100], [50, 95], [35, 70], [25, 45], [15, 30]][gr - 1]; let ang = Math.round((range[0] + R() * (range[1] - range[0])) / 5) * 5; if ((g.grid || C && C.grid) && gr < 4) ang = 90; if (Math.abs(head + sgn * ang) > 135) { if (gr === 1) { gr = 3; ang = 60; } sgn = -Math.sign(head || 1); }
    turn(sgn, gr, ang); const st = str[0] + R() * R() * (str[1] - str[0]); if (R() < .8) S(st, st >= 75 && sinceHop > 130 && R() < hop ? (R() < .7 ? 'hopa' : 'szczyt') : null);
    if (plan.length && len > g.len * plan[0][0]) { const k = plan.shift()[1]; if (!ev(k)) { out.push([k]); was = k; } }
    if (g.mixSurf && !alt && len > g.len * .45) { out.push([g.mixSurf]); alt = 1; } else if (alt === 1 && len > g.len * .72) { out.push([g.surf]); alt = 2; }
  }
  // zdarzenia: układy zakrętów i miejsca, które kierowca zapamięta
  function ev(k) { let q = side();
    if (k === 'sweeper') { const a = 60 + Math.round(R() * 6) * 5; if (Math.abs(head + q * a) > 140) q = -q; S(50 + R() * 40); turn(q, R() < .5 ? 5 : 6, a, 'sweeper'); S(40 + R() * 60); }
    else if (k === 'esy') { const n = 3 + (R() * 3 | 0), b = R() < .5 ? 3 : 4; out.push(['nuta', 'esy']); for (let i = 0; i < n; i++) { turn(q, clamp(b + (R() * 2 | 0), 3, 5), 35 + Math.round(R() * 5) * 5, 'esy'); q = -q; } S(30 + R() * 40); }
    else if (k === 'zaciesnia') { if (Math.abs(head + q * 115) > 145) q = -Math.sign(head || 1); S(60 + R() * 50); turn(q, 5, 35, 'zac'); turn(q, 4, 35, 'cicho'); turn(q, R() < .5 ? 3 : 2, 45, 'cicho'); S(35 + R() * 30); }
    else if (k === 'slepy') { S(90 + R() * 60, 'hopa', 'k'); turn(q, 3 + (R() * 3 | 0), 45 + Math.round(R() * 4) * 5, 'slepy'); S(30 + R() * 40); }
    else if (k === 'skrzyzowanie') { if (Math.abs(head + q * 90) > 140) q = -Math.sign(head || 1); S(110 + R() * 70); turn(q, 2, 90, 'skrzyzowanie'); S(70 + R() * 60); }
    else if (k === 'nawrot') { q = -Math.sign(head || (R() - .5)); S(50); turn(q, 1, clamp(Math.round(Math.abs(head) / 5) * 5 + 80, 125, 170)); S(40 + R() * 30); }
    else if (k === 'serpentyny') { q = head > 0 ? -1 : 1; const a = 85 + Math.abs(head); S(30); turn(q, 1, clamp(Math.round(a / 5) * 5, 90, 170)); for (let i = 0; i < 2; i++) { S(56 + R() * 34); q = -q; turn(q, 1, 155); } S(60); }
    else if (k === 'mostek') { S(90, 'mostek'); }
    else if (k === 'rondo') { q = head > 0 ? -1 : 1; S(60); out.push(['nuta', 'rondo']); turn(-q, 3, 45, 'cicho'); out.push(['rondo', q > 0 ? 'L' : 'R']); head += q * 180; len += 60; turn(-q, 3, 45, 'cicho'); last = 0; S(80); }
    else if (k === 'slimak') { const e = head > 0 ? 'L' : 'R', w = e === 'L' ? 1 : -1; out.push(['S', 90], ['slimak', e], ['S', 150], [e === 'L' ? 'R' : 'L', 5, 45], ['S', 110], [e, 5, 40], ['S', 120], ['zjazd'], ['S', 190]); head += -90 * w - 5 * w; len += 860; last = 0; }
    else if (k === 'szykana') { out.push(['S', 60], ['szykana'], ['S', 60]); len += 210; }
    else return false; return true; }
  out.push(['S', 270]); return out;
}
let AMP = 1, OX = 0, HILLS = [];
// pętla (def.loop): proste dostają takie długości, żeby tor sam się domknął; zakręty muszą sumować się do 360 stopni
function closeSeq(seq) {
  const q = seq.map(g => g.slice()); let len = q.filter(g => g[0] === 'S').map(g => g[1]); const run = L => { let x = 0, z = 0, th = 0, j = 0; const dir = []; for (const g of q) { if (g[0] === 'S') { const n = Math.round(L[j] / DS); dir.push([Math.sin(th), Math.cos(th)]); x += Math.sin(th) * n * DS; z += Math.cos(th) * n * DS; j++; } else if (g[0] === 'L' || g[0] === 'R') { const R = RADIUS[g[1]], a = g[2] * Math.PI / 180, n = Math.max(3, Math.round(R * a / DS)), k = (g[0] === 'L' ? 1 : -1) * a / (n * DS); for (let i = 0; i < n; i++) { th += k * DS; x += Math.sin(th) * DS; z += Math.cos(th) * DS; } } } return { x, z, dir }; };
  for (let t = 0; t < 12; t++) { const e = run(len); let a = 0, b = 0, c = 0; for (const [u, v] of e.dir) { a += u * u; b += u * v; c += v * v; } const D = a * c - b * b, p = (c * -e.x - b * -e.z) / D, r = (a * -e.z - b * -e.x) / D; len = len.map((l, i) => Math.max(20, l + e.dir[i][0] * p + e.dir[i][1] * r)); }
  let j = 0; for (const g of q) if (g[0] === 'S') g[1] = Math.round(len[j++] / DS) * DS; return q;
}
// Trasa z gotowej osi (def.os): d to skręt co 4 m (znak - 84, po 0,5 stopnia), h to wysokość co 20 m w dm, sek to segmenty [do metra, nawierzchnia, otoczenie],
// ev to zdarzenia [metr, rodzaj]. Przed startem i za metą dochodzi prosta; wy: o ile stopni skręca dojazd za metą.
const DOJ = 24, WYB = 190;
function zOsi(o, { kap, surf, notes, bumps, most, junc, chap, prof }) {
  const U = Math.PI / 360, n = o.n / DS, sfAt = s => SURF_ID[(o.sek.find(q => s < q[0]) || o.sek[o.sek.length - 1])[1]]; for (let i = 0; i < DOJ / DS; i++) { kap.push(0); surf.push(sfAt(0)); }
  for (let i = 0; i < n; i++) { const c = o.d.charCodeAt(Math.min(o.d.length - 1, i >> 1)), u = c === 33 ? 8 : c - 84; kap.push(u * U / 4); surf.push(sfAt(i * DS)); }
  const wy = (o.wy || 0) * Math.PI / 180, m = Math.max(1, Math.round(60 * Math.abs(wy) / DS)); for (let i = 0; i < WYB / DS; i++) { kap.push(wy && i >= 5 && i < 5 + m ? wy / (m * DS) : 0); surf.push(sfAt(o.n)); }
  for (const [x, y] of o.mokro || []) { for (let i = Math.round((x + DOJ) / DS); i < (y + DOJ) / DS; i++) surf[i] = 13; notes.push({ s: x + DOJ, kind: 'mokry', gap: 0 }); }
  { let l0 = -999; for (const [x, n] of o.kal || []) { for (let i = Math.round((x + DOJ) / DS), e = i + Math.round(n / DS); i < e; i++) surf[i] = 7; if (x - l0 > 150) notes.push({ s: x + DOJ, kind: 'kałuża', gap: 0 }); l0 = x; } }
  let a = 0; o.sek.forEach(([b, sf, ch], i) => { chap.push([i ? a + DOJ : 0, ch]); if (i && sf !== o.sek[i - 1][1]) notes.push({ s: a + DOJ, kind: sf, gap: 0 }); a = b; });
  // zakręty do notatek pilota: ciągi o jednym znaku krzywizny
  const K = kap.map((_, i) => { let q = 0; for (let j = -4; j <= 4; j++) q += kap[clamp(i + j, 0, kap.length - 1)]; return q / 9; }), runs = []; for (let i = 0, c = null; i <= K.length; i++) { const k = K[i] || 0, sg = Math.abs(k) > 1 / 230 ? Math.sign(k) : 0; if (c && sg !== c.sg) { runs.push(c); c = null; } if (sg && !c) c = { sg, a: i, b: i, ang: 0, k: 0 }; if (c) { c.b = i; c.ang += Math.abs(k) * DS * 57.3; c.k = Math.max(c.k, Math.abs(k)); } }
  let pe = 0; const T0 = []; for (const c of runs) { const R0 = 1 / c.k, g = [16.5, 27, 42, 68, 112].findIndex(q => R0 < q) + 1 || 6; if (c.ang < (g > 5 ? 17 : 13)) continue; let i = c.a; while (Math.abs(K[i]) < c.k * .4 && i < c.b) i++; const q = { s: i * DS, kind: 'turn', dir: c.sg > 0 ? 'L' : 'R', grade: c.ang > 118 && g < 3 ? 1 : g, long: c.ang >= 80 && g > 1, gap: Math.max(0, i * DS - pe), r: R0 }; notes.push(q); T0.push(q); pe = c.b * DS; prof.push([c.a * DS, c.b - c.a, 'sweeper']); }
  for (const [s0, k, h, w] of o.ev || []) { const s = s0 + DOJ; if (k === 'hopa' || k === 'szczyt') { bumps.push({ s, h: h || (k === 'hopa' ? 1.35 : .9), w: w || (k === 'hopa' ? 7 : 10) }); notes.push({ s, kind: k, gap: 0 }); } else if (k === 'mostek') { most.push(s); notes.push({ s: s - 8, kind: 'mostek', gap: 0 }); } else if (k === 'skrz') { const q = T0.reduce((x, y) => Math.abs(y.s - s) < Math.abs(x.s - s) ? y : x); q.junc = true; q.long = false; junc.push({ s: q.s - 4, dir: q.dir === 'L' ? 1 : -1, r: q.r }); } }
}
let GH = null; // wysokość okolicy dla tras z profilem: teren idzie za drogą, a z dala od niej faluje
function okolica(P) { const S = P.filter(p => p.i % 14 === 0), m = new Map(), C = 48; const at = (i, j) => { const k = i * 100003 + j; let v = m.get(k); if (!v) { const x = i * C, z = j * C; let w = 0, h = 0, b = 1e12; for (const p of S) { const d = (x - p.x) ** 2 + (z - p.z) ** 2, q = 1 / (d + 700) ** 2; w += q; h += q * p.hp; if (d < b) b = d; } m.set(k, v = [h / w, .22 + .78 * smooth(30, 190, Math.sqrt(b))]); } return v; };
  return (x, z) => { const u = x / C, v = z / C, i = Math.floor(u), j = Math.floor(v), a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), A = at(i, j), B = at(i + 1, j), D = at(i, j + 1), E = at(i + 1, j + 1), f = q => (A[q] * (1 - a) + B[q] * a) * (1 - b) + (D[q] * (1 - a) + E[q] * a) * b; return [f(0), f(1)]; }; }
function buildTrack(def) {
  const LP = !!def.loop, wod = [], OS = def.os || null, STAGE = OS ? [] : LP ? closeSeq(def.seq) : def.seq || generate(def.gen); GH = null; AMP = def.hill || 1; OX = def.off || 0;
  const kap = [], notes = [], bumps = [], surf = []; let s = 0, sf = 0, straight = 0; const flats = [], ups = [], chic = [], chap = [], junc = [], ronda = [], most = [], prof = [];
  for (const g of STAGE) {
    if (g[0] === '#') { chap.push([s, g[1]]); continue; } if (g[0] === 'nuta') { notes.push({ s: s + (g[1] === 'esy' ? -1 : 0), kind: g[1], gap: 0 }); continue; }
    if (g[0] === 'rondo') { const n = Math.round(17 * Math.PI / DS), k = (g[1] === 'L' ? 1 : -1) * Math.PI / (n * DS); ronda.push({ s: s + n * DS / 2, dir: g[1] === 'L' ? 1 : -1, r: 17 }); for (let i = 0; i < n; i++) { kap.push(k); surf.push(sf); } s += n * DS; straight = 0; continue; }
    if (g[0] in SURF_ID) { sf = SURF_ID[g[0]]; if (s > 0) notes.push({ s, kind: g[0], gap: 0 }); continue; }
    if (g[0] === 'zjazd') { ups[ups.length - 1].c = s; notes.push({ s, kind: 'zjazd', gap: 0 }); continue; }
    if (g[0] === 'szykana') { chic.push(s + 12); notes.push({ s, kind: 'szykana', gap: 0 }); for (let i = 0; i < 45; i++) { kap.push(0); surf.push(sf); } s += 90; straight = 0; continue; }
    if (g[0] === 'slimak') { const n = Math.round(41 * 4.712 / DS), k = (g[1] === 'L' ? 1 : -1) * 4.712 / (n * DS); notes.push({ s, kind: 'turn', dir: g[1], grade: 3, long: true, slimak: 1, gap: straight }); ups.push({ a: s + 4, b: s + n * DS, c: 1e9 }); for (let i = 0; i < n; i++) { kap.push(k); surf.push(sf); } s += n * DS; straight = 0; continue; }
    if (g[0] === 'S') {
      const n = Math.round(g[1] / DS);
      for (let i = 0; i < n; i++) { kap.push(0); surf.push(sf); }
      if (g[2] === 'bród') wod.push(s + g[1] * .5); else if (g[2] === 'mostek') { most.push(s + g[1] * .5); notes.push({ s: s + g[1] * .5 - 8, kind: 'mostek', gap: 0 }); }
      else if (g[2]) { const at = s + (g[3] ? g[1] - 16 : g[1] * .5); bumps.push({ s: at, h: g[2] === 'hopa' ? LP ? 2 : 1.35 : .9, w: g[2] === 'hopa' ? LP ? 4.6 : 7 : 10 }); notes.push({ s: at, kind: g[2], gap: 0 }); } else if (g[1] >= 50 && s > 140) flats.push(s + g[1] * .5);
      s += n * DS; straight = g[1];
    } else {
      const R = RADIUS[g[1]], ang = g[2] * Math.PI / 180, n = Math.max(3, Math.round(R * ang / DS));
      const k = (g[0] === 'L' ? 1 : -1) * ang / (n * DS);
      if (g[3] === 'skrzyzowanie') junc.push({ s, dir: g[0] === 'L' ? 1 : -1 }); prof.push([s, n, g[3]]);
      if (g[3] !== 'cicho') notes.push({ s, kind: 'turn', dir: g[0], grade: g[1], long: g[1] > 1 && g[2] >= 80 && g[3] !== 'skrzyzowanie', gap: straight, tight: g[3] === 'zac', junc: g[3] === 'skrzyzowanie' });
      for (let i = 0; i < n; i++) { kap.push(k); surf.push(sf); }
      s += n * DS; straight = 0;
    }
  }
  if (OS) zOsi(OS, { kap, surf, notes, bumps, most, junc, chap, prof });
  const N = kap.length, ix = i => LP ? (i % N + N) % N : clamp(i, 0, N - 1), K = kap.map((_, i) => { let a = 0; for (let j = -3; j <= 3; j++) a += kap[ix(i + j)]; return a / 7; });
  const P = []; let x = 0, z = 0, th = 0;
  for (let i = 0; i < N; i++) { P.push({ i, s: i * DS, x, z, th, k: K[i], surf: surf[i], y: 0 }); th += K[i] * DS; x += Math.sin(th) * DS; z += Math.cos(th) * DS; }
  if (LP) { for (const p of P) { p.x -= x * p.i / N; p.z -= z * p.i / N; } for (const p of P) { const a = P[ix(p.i - 1)], b = P[ix(p.i + 1)]; p.th += Math.atan2(Math.sin(Math.atan2(b.x - a.x, b.z - a.z) - p.th), Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - p.th)); } }
  if (OS) { const H = OS.h, g = i => H[clamp(i, 0, H.length - 1)] / 10; for (const p of P) { const u = clamp(p.s - DOJ, 0, OS.n) / 20, i = Math.floor(u), t = u - i, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); p.hp = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); } }
  const R = rng((def.off || 1) * 31 + 7), wk = def.wide || 1, Hw = HALF * wk, L = N * DS, fin = LP ? L : L - (def.run || 190), fords = [];
  for (const p of P) { p.zone = ''; p.cl = 0; p.fl = 0; p.wl = p.wr = 0; p.soft = 0; p.el = 0; p.tk = 0; p.line = 0; p.fn = 0; p.cb = 0; p.br = 0; p.ch = null; for (const u of ups) if (p.s > u.a && p.s < u.c + 150) p.el = 8 * smooth(u.a, u.b, p.s) * (1 - smooth(u.c, u.c + 150, p.s)); }
  // rozdziały: strefa, gęstość lasu, pochylenie zakrętów
  if (chap.length) chap[0][0] = 0;
  chap.forEach(([a, k], q) => { const c = (def.PART || {})[k] || {}, e = q < chap.length - 1 ? chap[q + 1][0] : fin; for (let i = Math.round(a / DS); i < Math.min(N, e / DS + (q === chap.length - 1 ? 60 : 0)); i++) { P[i].ch = c; if (c.zone) P[i].zone = c.zone; } });
  { const Q = rng((def.off || 1) * 91 + 3); for (const [a, n, x] of prof) { const i0 = Math.round(a / DS), c = P[i0].ch || {}, m = c.camber !== undefined ? c.camber : def.camber || 0; let v = Q() < Math.abs(m) ? .085 : 0; if (x === 'esy') v = Math.max(v, m ? .085 : .04); if (x === 'sweeper') v = Math.max(v, .06); if ((c.off || 0) > Q()) v = -.07; if (P[i0].zone || !v) continue; if (v < 0) { const e = notes.find(t => t.s === a && t.kind === 'turn'); if (e) e.offc = 1; } for (let i = i0; i < i0 + n; i++) P[i].cb = v * Math.sign(K[i] || 0) * Math.min(1, Math.abs(K[i]) * 60); } }
  for (const [t, a, b] of def.zones || []) for (let i = Math.round(a * N); i < Math.min(N, b * N); i++) P[i].zone = t;
  for (const [t, n, a, b] of def.patch || []) for (let k = 0; k < n; k++) { const at = 170 + (k + R() * .8) / n * (fin - 330), ln = a + R() * (b - a); let ok = true; for (let q = at - 24; q < at + ln + 24; q += DS) { const p = P[Math.round(q / DS)]; if (!p || p.zone === 'tunel' || p.patch) ok = false; } if (!ok) continue; for (let q = at; q < at + ln; q += DS) { const p = P[Math.round(q / DS)]; p.surf = SURF_ID[t]; p.patch = 1; } notes.push({ s: at, kind: t, gap: 0 }); }
  for (let k = 0; k < (def.fords || 0) && flats.length; k++) { const at = flats.splice(Math.floor((k + .5) / def.fords * flats.length) % flats.length, 1)[0]; fords.push({ s: at }); bumps.push({ s: at, h: -.95, w: 7.5 }); notes.push({ s: at - 8, kind: 'bród', gap: 0 }); for (let q = at - 7; q <= at + 7; q += DS) P[Math.round(q / DS)].surf = 7; }
  for (const at of wod) { const i0 = Math.round(at / DS); fords.push({ s: i0 * DS }); bumps.push({ s: at, h: -.95, w: 7.5 }); notes.push({ s: at - 8, kind: 'bród', gap: 0 }); for (let i = i0 - 3; i <= i0 + 3; i++) P[i].surf = 7; }
  for (const at of most) { const i0 = Math.round(at / DS); fords.push({ s: i0 * DS, br: 1 }); for (let i = i0 - 5; i <= i0 + 5; i++) if (P[i]) { P[i].br = 1; P[i].surf = def.brSurf || 8; } }
  const gates = []; for (let k = 0; k < (def.gates || 0); k++) { const at = 190 + (k + .2 + R() * .6) / def.gates * (fin - 330); let bi = Math.round(at / DS), bk = 9; for (let q = -14; q <= 14; q++) { const p = P[bi + q]; if (p && Math.abs(K[bi + q]) < bk) { bk = Math.abs(K[bi + q]); } } for (let q = -14; q <= 14; q++) if (Math.abs(K[bi + q]) <= bk + 1e-6) { bi += q; break; } gates.push(bi); notes.push({ s: bi * DS, kind: 'brama', gap: 0 }); }
  for (const p of P) if (p.el > .3) p.zone = 'most';
  const blocks = []; if (LP) for (const [f, od, st, inn] of def.szykany || []) st.forEach((sg, n) => { const c = Math.round(f * N) * DS + n * od; blocks.push({ i: Math.round(c / DS), sg, opony: 1, inn, n, od }); const sz = Math.min(11, od * .34); for (const p of P) p.line += (-sg * (Hw - inn) / 2 + (inn < 0 ? 0 : -sg * .1)) * Math.exp(-(((p.s - c) / sz) ** 2)) * 1; });
  for (const c of chic) for (const [d, sg] of [[0, 1], [30, -1], [60, 1]]) { blocks.push({ i: Math.round((c + d) / DS), sg }); for (const p of P) p.line -= sg * Hw * .56 * Math.exp(-(((p.s - c - d) / 9) ** 2)); }
  SEA = null; if (def.rzeka) { const xm = Math.max(...P.map(p => p.x)) + def.rzeka[1]; SEA = { deep: def.rzeka[0], x: () => xm }; } else if (def.sea) { const m = new Map(), [deep, gap] = def.sea; let lo = 1e9, hi = -1e9; for (const p of P) { const k = Math.floor(p.z / 40); m.set(k, Math.max(m.get(k) === undefined ? -1e9 : m.get(k), p.x)); lo = Math.min(lo, k); hi = Math.max(hi, k); } const g = k => { k = clamp(k, lo, hi); let v = -1e9; for (let i = -2; i <= 2; i++) if (m.has(k + i)) v = Math.max(v, m.get(k + i)); return v + gap; }; SEA = { deep, x: z => { const q = z / 40, k = Math.floor(q), f = smooth(0, 1, q - k); return g(k) * (1 - f) + g(k + 1) * f; } }; }
  if (OS) GH = okolica(P);
  const raw = P.map(p => OS ? 0 : terrainBase(p.x, p.z)), soften = (k, w) => { const o = P.map(p => p[k]); for (const p of P) { let a = 0; for (let j = -w; j <= w; j++) a += o[ix(p.i + j)]; p[k] = a / (2 * w + 1); } };
  const calm = []; if (def.drop) { let z0 = -200; for (const n of notes) if ((n.kind === 'hopa' || n.kind === 'turn' && n.grade < 4) && n.s - z0 > (def.ps ? 230 : 380)) { calm.push(z0 = n.s + 14); } } // miejsca bez urwiska, dla kibiców
  for (const p of P) {
    let a = 0, w = 0; for (let j = -22; j <= 22; j++) { const q = 1 - Math.abs(j) / 23; a += raw[ix(p.i + j)] * q; w += q; }
    p.y = OS ? p.hp : a / w; for (const b of bumps) p.y += b.h * Math.exp(-((p.s - b.s) ** 2) / (2 * b.w * b.w));
    if (p.zone === 'miasto' || p.zone === 'tunel' || p.zone === 'most') p.fl = 1; p.y += p.el; if (p.zone === 'wies') p.fl = .6; if (LP) p.fl = def.flat === undefined ? .8 : def.flat;
    if (def.drop && !(SEA && SEA.x(p.z) - p.x < 80) && !p.zone && p.s > 90 && !fords.some(f => Math.abs(f.s - p.s) < 45) && !calm.some(c => Math.abs(c - p.s) < 40)) p.cl = clamp((noise(p.s / 230 + OX, 5.5) * 2 - 1) * 4, -1, 1);
  }
  soften('fl', 8); soften('cl', 9); soften('cb', 5);
  // bród: droga po obu stronach musi wyjść ponad wodę; mostek: woda płynie głęboko pod jezdnią
  for (const f of fords) { const i0 = Math.round(f.s / DS), p = P[i0]; if (f.br) { Object.assign(f, { x: p.x, z: p.z, th: p.th, bed: p.y - 2.5, y: p.y - 1.95 }); } else Object.assign(f, { x: p.x, z: p.z, th: p.th, bed: p.y, y: p.y + .36 }); for (let i = i0 - 260; i <= i0 + 260; i++) { const q = P[i]; if (!q) continue; const d = Math.abs(i - i0) * DS, t = f.y - .36 + .86 * smooth(5, 15, d) - .06 * Math.max(0, d - 42); if (q.y < t) q.y = t; } for (let r = 0; r < 3; r++) for (let i = i0 - 262; i <= i0 + 262; i++) if (P[i - 1] && P[i + 1] && Math.abs(i - i0) > 3) P[i].y = (P[i - 1].y + P[i].y * 2 + P[i + 1].y) / 4; }
  // mur (1) po zewnętrznej, skarpa (2) po wewnętrznej; mw / ms: 1 lewa, 2 prawa
  // skarpa stoi tylko tam, gdzie za nią jest grunt i nie ma innego kawałka drogi
  const solid = (p, sg) => { for (const l of [Hw + 5, Hw + 11]) { const x = p.x + Math.cos(p.th) * l * sg, z = p.z - Math.sin(p.th) * l * sg; if (terrainBase(x, z) + Math.max(0, p.cl * sg) * (def.drop || 0) * .4 < p.y - (OS ? 4.5 : 1.2)) return false; for (let i = 0; i < N; i += 4) { const q = P[i]; if (Math.abs(q.s - p.s) > 16 && (q.x - x) ** 2 + (q.z - z) ** 2 < (Hw + 7) ** 2) return false; } } return true; };
  const wallAt = p => { const c = p.ch, kk = P[Math.min(N - 1, p.i + 6)].k, sg = Math.abs(kk) > .004 ? Math.sign(kk) : (noise(p.s / 160, 7.7) > .5 ? 1 : -1), a = noise(p.s / 46 + OX, 2.2), b = noise(p.s / 60 + OX, 6.1); let hit = 0; const near = fords.some(f => Math.abs(f.s - p.s) < 22) || junc.some(j => p.s > j.s - 40 && p.s < j.s + 50) || Math.abs(p.cl) > .4 && !c.mur; if (near) return 0; if (c.mur && a < .25 + c.mur * .5) { p[sg > 0 ? 'wr' : 'wl'] = Hw + 1.1; p.mw |= sg > 0 ? 2 : 1; hit = 1; } if (c.skarpa && b < .22 + c.skarpa * .5 && p.cl * sg > -.06 && solid(p, sg)) { p[sg > 0 ? 'wl' : 'wr'] = Hw + 1.5; p.ms |= sg > 0 ? 1 : 2; hit = 1; } return hit; };
  for (const p of P) { p.mw = p.ms = 0; }
  for (const p of P) { // ściany: barierki po stronie urwiska, zaspy, fasady i tunele
    if (p.br) { p.wl = p.wr = Hw + .22; } else if (p.zone === 'tunel') { p.wl = p.wr = Hw + .8; } else if (p.zone === 'most') { p.wl = p.wr = Hw + .45; } else if (p.zone === 'miasto') { p.wl = p.wr = Hw + 1.25; } else if (def.bank && p.s > 60) { p.wl = p.wr = Hw + 1.15; p.soft = 1; } else if (def.hedge && p.s > 70) { for (const e of [1, -1]) if (noise(p.s / 70, e * 7 + 3) > .36 && !gates.some(i => Math.abs(i - p.i) < 5)) { p[e > 0 ? 'wl' : 'wr'] = Hw + 1.35; p.soft = 1; } } else if (p.ch && !p.zone && p.s > 80 && p.s < fin - 30 && (p.ch.mur || p.ch.skarpa) && wallAt(p)) ; else if (def.rail && p.s > 60 && p.s < fin + 60) { if (p.cl > .45) p.wr = Hw + 1.15; if (p.cl < -.45) p.wl = Hw + 1.15; }
  }
  // tarki: po wewnętrznej łuku i na wyjeździe po zewnętrznej (p.tk: 1 lewa, 2 prawa)
  if (def.tarki) { const M = LP ? Math.round(L / DS) : N, at = i => P[LP ? ((i % M) + M) % M : clamp(i, 0, N - 1)]; for (let i = 0; i < M; i++) { const p = at(i); if (p.surf !== 1) continue; let t = Math.abs(p.k) > .011 ? p.k > 0 ? 1 : 2 : 0; for (let j = 0; j < 12; j++) { const q = at(i - j), r = at(i - j + 5); if (Math.abs(q.k) > .011 && Math.abs(r.k) < .011) t |= q.k > 0 ? 2 : 1; } p.tk = t; } for (let i = M; i < N; i++) P[i].tk = P[i - M].tk; }
  // kibice za płotkiem: przy hopach, ciasnych zakrętach, na starcie i mecie; na Wolf Stage gęściej
  const at = f => P[ix(Math.round(f * N))], crowd = []; if (LP) {
    for (const [a, b, sg, w] of def.bandy || []) for (let i = Math.round(a * N); i < b * N; i++) for (const e of sg ? [sg] : [1, -1]) P[ix(i)][e > 0 ? 'wl' : 'wr'] = Hw + w;
    for (const [f, sg, n] of def.kibice || []) { const c0 = Math.round(f * N); crowd.push({ a: c0, b: c0 + (n || 9), sg }); for (let i = c0; i <= c0 + (n || 9); i++) { P[ix(i)].fn |= sg > 0 ? 1 : 2; P[ix(i)][sg > 0 ? 'wl' : 'wr'] = Hw + 2.7; } }
  }
  HILLS = (def.gorki || []).map(([f, sg, h, r]) => { const p = OS ? P[ix(Math.round((f + DOJ) / DS))] : at(f), l = sg * (Hw + 7 + r); return { x: p.x + Math.cos(p.th) * l, z: p.z - Math.sin(p.th) * l, h, r, i: p.i, sg }; });
  if (!LP && !def.test) { const Q = rng((def.off || 1) * 53 + 5), hot = notes.filter(n => n.kind === 'hopa' || n.junc || n.kind === 'turn' && n.grade < 4); let at = 34;
    while (at < fin + 40) { const h = hot.find(n => Math.abs(n.s - at) < 60), c0 = Math.round((h ? h.s + (h.kind === 'hopa' ? 10 : 4) : at) / DS), n = 9 + Math.floor(Q() * (def.ps ? 12 : 8)); let sg = Q() < .5 ? 1 : -1; if (h && h.kind === 'turn') sg = h.dir === 'L' ? 1 : -1; if (def.ps || Q() < .3) sg = [sg, -sg]; else sg = [sg];
      for (const e of sg) { let ok = true; for (let i = c0; i <= c0 + n; i++) { const p = P[i]; if (!p || p.s > fin + 70 || p.zone && p.zone !== 'miasto' || p.el > 0 || p.br || Math.abs(p.cl) > .35 || p.fn || !p.zone && !def.bank && (p.wl || p.wr) || gates.some(g => Math.abs(g - i) < 9) || fords.some(f => Math.abs(f.s - p.s) < 16) || Math.abs(p.s - 28) < 5 || Math.abs(p.s - fin) < 5) { ok = false; break; } }
        if (!ok) continue; crowd.push({ a: c0, b: c0 + n, sg: e, hop: h && h.kind === 'hopa' }); for (let i = c0; i <= c0 + n; i++) { const p = P[i]; p.fn |= e > 0 ? 1 : 2; if (!p.zone && !def.bank) p[e > 0 ? 'wl' : 'wr'] = Hw + 2.7; } }
      at = c0 * DS + n * DS + (def.ps ? 60 : 130) + Q() * (def.ps ? 90 : 170); } }

  // skrzyżowanie: środek i dwie zamknięte odnogi (na wprost i po przeciwnej stronie)
  for (const j of junc) { const p = P[Math.round(j.s / DS)], a = p.th, R0 = j.r || RADIUS[2]; j.x = p.x + Math.sin(a) * R0; j.z = p.z + Math.cos(a) * R0; const L1 = def.wide > 1.5 ? 62 : 46; j.arms = [[a, 0, L1], [a - j.dir * Math.PI / 2, 0, L1]]; for (const m of j.arms) { m[2] = 0; for (let l = 12; l <= L1; l += 3) { const x = j.x + Math.sin(m[0]) * l, z = j.z + Math.cos(m[0]) * l; if (P.some(q => Math.abs(q.s - j.s - 16) > 60 && (q.x - x) ** 2 + (q.z - z) ** 2 < (2 * Hw + 7) ** 2)) break; m[2] = l; } } }
  notes.sort((a, b) => a.s - b.s);
  if (LP) { const e = P[0].y - (P[N - 1].y * 2 - P[N - 2].y); for (let i = N - 60; i < N; i++) P[i].y += e * smooth(N - 61, N, i); for (const i of [0, 1]) P.push(Object.assign({}, P[i], { i: N + i, s: (N + i) * DS, th: P[i].th + Math.round((P[N - 1].th - P[0].th) / 6.2832) * 2 * Math.PI })); }
  return { P, N: P.length, loop: LP ? L : 0, laps: def.laps || 0, hills: HILLS, notes, fords, gates, blocks, crowd, junc, ronda, chap, multi: ups.length > 0, wk, Hw, pob: def.pob || 0, mt: LP ? 24 : (N - 1) * DS - (def.run || 190), off: def.snow || def.snowy ? 4 : 2, start: 24, finish: LP ? 24 + L * (def.laps || 1) : (N - 1) * DS - (def.run || 190), def };
}
let SEA = null; // brzeg morza: funkcja z -> x, za którym teren schodzi pod wodę
const terrainBase = (x, z) => { if (GH) { const [h, f] = GH(x, z); return h + (SEA ? -SEA.deep * smooth(0, 34, x - SEA.x(z)) : 0) + (noise(x / 190 + 7 + OX, z / 190 + 3) * 30 + noise(x / 60 + 40 + OX, z / 60) * 5 - 17.5) * AMP * f; } return (SEA ? -SEA.deep * smooth(0, 34, x - SEA.x(z)) : 0) + (noise(x / 190 + 7 + OX, z / 190 + 3) * 30 + noise(x / 60 + 40 + OX, z / 60) * 5) * AMP; };

const T = {}, P = [], CELL = 60, hash = new Map();
// wczytuje trasę; T i P to zawsze te same obiekty, zmienia się zawartość
function load(def) { if (def.teren) return loadTeren(def); T.open = null; const t = buildTrack(def); P.length = 0; for (const p of t.P) P.push(p); Object.assign(T, t, { P }); if (def.skrot) T.finish = T.mt = Math.round((T.start + (T.finish - T.start) * def.skrot) / DS) * DS; hash.clear(); obs.clear(); for (const p of P) { const k = Math.floor(p.x / CELL) + ',' + Math.floor(p.z / CELL); (hash.get(k) || hash.set(k, []).get(k)).push(p); }
  for (const b of T.blocks) { const p = P[b.i]; if (b.opony) { const w = b.sg > 0 ? p.wl : p.wr, k = w ? w - .4 : T.Hw + 7.8; b.do = k; for (let l = b.inn + .3; l < k; l += .55) for (const al of [0, .58]) addObstacle(p.x + Math.cos(p.th) * l * b.sg + Math.sin(p.th) * al, p.z - Math.sin(p.th) * l * b.sg + Math.cos(p.th) * al, .3).soft = 1; continue; } for (let l = .5; l < T.Hw + .6; l += .9) addObstacle(p.x + Math.cos(p.th) * l * b.sg, p.z - Math.sin(p.th) * l * b.sg, .5); } }

// tryb terenowy: zamiast drogi jest T.open (teren.js), a P to tylko start i bramki
function loadTeren(def) {
  const O = root.Teren.build(def.teren, noise, rng), pk = [{ x: O.start[0], z: O.start[1] }, ...O.bramki]; P.length = 0; hash.clear(); obs.clear(); GH = null; HILLS = []; SEA = null; OX = def.off || 0;
  pk.forEach((p, i) => { const n = pk[i + 1] || pk[1]; P.push({ i, s: i * DS, x: p.x, z: p.z, y: O.wys(p.x, p.z), th: i ? Math.atan2(n.x - p.x, n.z - p.z) : O.start[2] / 57.29578, k: 0, surf: 10, zone: '', cl: 0, fl: 0, wl: 0, wr: 0, soft: 0, el: 0, line: 0, fn: 0, cb: 0, br: 0, ch: null, mw: 0, ms: 0 }); });
  Object.assign(T, { P, N: P.length, loop: 0, laps: 0, hills: [], notes: [], fords: [], gates: [], blocks: [], crowd: [], junc: [], ronda: [], chap: [], multi: false, wk: 1, Hw: 4, pob: 0, mt: 0, off: 2, start: 0, finish: 1e9, def, open: O });
}
const OP = { s: 0, x: 0, z: 0, y: 0, th: 0, k: 0, surf: 10, zone: '', cl: 0, wl: 0, wr: 0, soft: 0, el: 0, line: 0, cb: 0, br: 0, ch: null, mw: 0, ms: 0, fn: 0 };
// wysokość, odległość od osi drogi i najbliższy punkt trasy
const Q = { el: 1e3, ep: null, cut: 0, h: 0, d: 0, lat: 0, p: null };
// hs: pozycja auta na trasie; na estakadach liczy się tylko najbliższy kawałek drogi, a nie ten poniżej
function query(x, z, hs) {
  if (T.open) { const h = T.open.h(x, z); OP.s = hs || 0; OP.x = x; OP.z = z; OP.y = h; OP.surf = T.open.surf(x, z, h); Q.p = OP; Q.h = h; Q.cut = Q.d = Q.lat = Q.cb = 0; Q.el = 1e3; Q.ep = null; return Q; }
  if (env.flat) { const p = P[clamp(Math.round((hs || 0) / DS), 0, T.N - 1)]; Q.p = p; Q.h = Q.cut = Q.d = Q.lat = Q.cb = 0; Q.el = 1e3; Q.ep = null; return Q; }
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); let best = 1e9, bp = null, sw = 0, sy = 0, sc = 0, sf = 0, sb = 0, be = 1e6, ep = null; const car = T.multi && hs !== undefined;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
    const c = hash.get((cx + i) + ',' + (cz + j)); if (!c) continue;
    for (const p of c) { const dx = x - p.x, dz = z - p.z, d = dx * dx + dz * dz; if (car) { if (Math.abs(p.s - hs) > 70) continue; } else if (p.el > .3) { if (d < be) { be = d; ep = p; } continue; } if (d < best) { best = d; bp = p; } const w = 1 / (d * d + 1.5); sw += w; sy += w * p.y; sf += w * p.fl; sb += w * p.cb; if (p.cl) sc += w * p.cl * clamp((dx * Math.cos(p.th) - dz * Math.sin(p.th)) / 20, -1, 1); }
  }
  const base = terrainBase(x, z) + (noise(x / 9, z / 9) - .5) * .9;
  Q.el = Math.sqrt(be); Q.ep = ep; Q.p = bp; if (!bp || best > 3600) { Q.h = base; Q.cut = 0; Q.d = bp ? Math.sqrt(best) : 99; Q.lat = Q.d; return Q; }
  const dx = x - bp.x, dz = z - bp.z, along = dx * Math.sin(bp.th) + dz * Math.cos(bp.th);
  Q.lat = dx * Math.cos(bp.th) - dz * Math.sin(bp.th);           // + = lewa strona
  Q.d = Math.abs(along) < 2.5 ? Math.abs(Q.lat) : Math.sqrt(best);
  if (bp.el > .3) { Q.h = sy / sw; Q.cut = 0; return Q; }
  const d = Q.d, H = T.Hw, fl = sf / sw, b = smooth(4 + 14 * fl, 34 + 20 * fl, d);
  const ditch = (-.32 * smooth(H + .3, H + 1.3, d) * (1 - smooth(H + 1.6, H + 3.6, d)) + .35 * smooth(H + 2.2, H + 4.5, d) * (1 - b)) * (1 - fl);
  const cut = T.def.drop ? sc / sw * smooth(H + 1.3, H + 7, d) * (1 - smooth(38, 58, d)) : 0; Q.cut = cut;
  Q.h = (sy / sw) * (1 - b) + base * b + ditch + cut * (T.def.drop || 0); Q.cb = sb / sw; if (Q.cb) Q.h -= clamp(Q.lat, -H - 1.2, H + 1.2) * Q.cb * (1 - smooth(H + 1.4, H + 8, d));
  for (const h of HILLS) { const e = (x - h.x) ** 2 + (z - h.z) ** 2; if (e < h.r * h.r * 5) Q.h += h.h * Math.exp(-e / (h.r * h.r * .62)) * smooth(H + 1.6, H + 6, d); }
  for (const f of T.fords) carve(f, x, z);
  return Q;
}

// ślepe odnogi skrzyżowań: czy punkt leży na jednej z nich (z zapasem m)
function stub(x, z, m) { for (const j of T.junc) for (const [th, l0, l1] of j.arms) { const dx = x - j.x, dz = z - j.z, a = dx * Math.sin(th) + dz * Math.cos(th), l = dx * Math.cos(th) - dz * Math.sin(th); if (a > -T.Hw - m && a < l1 + m && Math.abs(l) < T.Hw + m) return true; } return false; }
// koryto rzeki: poza drogą meandruje, ma zmienną szerokość, głębszy środek i skarpy
function river(f, x, z) { const fx = x - f.x, fz = z - f.z, al = fx * Math.sin(f.th) + fz * Math.cos(f.th), la = fx * Math.cos(f.th) - fz * Math.sin(f.th), L = Math.abs(la); if (Math.abs(al) > 44 || L > 104) return null; const w = smooth(9, 30, L), a = Math.abs(al - (noise(la / 27 + f.s, 3.3) - .5) * 30 * w - (noise(la / 9 + f.s, 8.1) - .5) * 5 * w), half = 5.4 + (noise(la / 15 + 40, f.s) - .45) * 7 * w, bank = 4.5 + noise(la / 11, f.s + 9) * 4; return { L, a, half, bank, w }; }
function carve(f, x, z) { const q = river(f, x, z); if (!q) return; const H = T.Hw, { L, a, half, bank, w } = q, end = 1 - smooth(80, 102, L), c = (1 - smooth(half - 1.5, half + bank, a)) * end * smooth(H, H + 2.6, L);
  Q.h = Q.h * (1 - c) + (f.bed - .22 - .6 * (1 - smooth(0, half, a)) * w) * c; const up = f.y + .7 * smooth(half + bank - 1.5, half + bank + 5, a) - .25; if (Q.h < up && a > half + 1) Q.h += (up - Q.h) * smooth(H + 1, H + 7, L) * smooth(half + 1, half + bank, a) * (1 - smooth(34, 44, a)); }
// głębokość wody w punkcie o wysokości terenu h (ujemna: ponad wodą)
function flood(x, z, h) { if (T.open) return T.open.woda - h; let d = -9; for (const f of T.fords) if (river(f, x, z)) d = Math.max(d, f.y - h); return d; }

// przeszkody
const obs = new Map(), OC = 8;
// czy w promieniu m od punktu stoi przeszkoda wyższa niż y
function zajete(x, z, y, m) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = obs.get((Math.floor(x / OC) + i) + ',' + (Math.floor(z / OC) + j)); if (c) for (const o of c) if (o.top > y && Math.hypot(o.x - x, o.z - z) < o.r + m) return true; } return false; }
function addObstacle(x, z, r, top = 1e9) { const o = { x, z, r, top }, R = Math.ceil(r / OC), cx = Math.floor(x / OC), cz = Math.floor(z / OC); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const k = (cx + i) + ',' + (cz + j); (obs.get(k) || obs.set(k, []).get(k)).push(o); } return o; }

// ---- PRZYCZEPNOŚĆ ----
// 0 szuter, 1 asfalt, 2 pobocze, 3 śnieg na drodze, 4 głęboki śnieg, 5 lód, 6 błoto, 7 bród
// mu = przyczepność, B = jak szybko opona „łapie” (mniej = dłuższy, łagodniejszy poślizg), rr = opór
const SURF = [{ mu: 0.837, B: 7.5, C: 1.38, rr: 230 }, { mu: 1.164, B: 12, C: 1.42, rr: 160 }, { mu: 0.594, B: 6, C: 1.35, rr: 1500 }, { mu: 0.558, B: 5.6, C: 1.33, rr: 300 }, { mu: 0.432, B: 5, C: 1.3, rr: 2400 }, { mu: 0.324, B: 5, C: 1.28, rr: 120 }, { mu: 0.648, B: 5.6, C: 1.34, rr: 900 }, { mu: 0.558, B: 5, C: 1.3, rr: 4200 },
  { mu: 1.067, B: 11, C: 1.4, rr: 180 }, { mu: 0.9, B: 8.6, C: 1.4, rr: 190 }, { mu: 0.783, B: 7, C: 1.37, rr: 330 }, { mu: 0.684, B: 5.6, C: 1.33, rr: 1300 }, { mu: 0.702, B: 6, C: 1.35, rr: 620 }, { mu: 1.164, B: 11, C: 1.4, rr: 170 }, { mu: 0.783, B: 6.6, C: 1.36, rr: 380 }];
// mnożnik na suchym dla każdej nawierzchni i strata na mokrym (szuter, asfalt, pobocze, śnieg, głęboki śnieg)
const TYRES = {
  road: { mu: [.88, .92, .86, .72, .82, .85, .78, .85, .92, .88, .88, .88, .78], wet: [.17, .24, .2, .1, .1, .1, .1, 0, .24, .17, .17, .17, .1] },
  gravel: { mu: [1, .87, 1.02, .82, .95, .9, 1.04, 1, .87, 1, 1, 1, 1.04], wet: [.1, .24, .14, .08, .08, .1, .06, 0, .24, .1, .1, .1, .06] },
  asphalt: { mu: [.82, 1.06, .74, .6, .7, .78, .66, .75, 1.06, .82, .82, .82, .66], wet: [.24, .4, .3, .1, .1, .1, .14, 0, .4, .24, .24, .24, .14] },
  rain: { mu: [.92, .96, .92, .78, .9, .88, .96, .97, .96, .92, .92, .92, .96], wet: [.05, .1, .1, .05, .05, .1, .04, 0, .1, .05, .05, .05, .04] },
  snow: { mu: [.88, .82, .95, 1.22, 1.15, 1.75, .95, .95, .82, .88, .88, .88, .95], wet: [.1, .25, .14, .04, .04, .05, .08, 0, .25, .1, .1, .1, .08] },
  teren: { mu: [1.04, .8, 1.08, .95, 1.1, .85, 1.22, 1.3, .8, 1, 1.12, 1.12, 1.12], wet: [.06, .24, .08, .06, .05, .1, .03, 0, .24, .08, .06, .05, .04] }
};
for (const t of Object.values(TYRES)) { t.mu[13] = +(t.mu[1] * (1 - t.wet[1])).toFixed(3); t.wet[13] = 0; t.mu[14] = t.mu[11]; t.wet[14] = t.wet[11]; } // 13: mokra łata na suchym asfalcie, 14: piaszczysty szuter
const ROUGH = [.009, 0, .028, .005, .009, 0, .019, .009, .005, .003, .022, .012, .014, 0, .008]; // nierówności: kamienisty szuter podbija auto, ubity jest gładki
const env = { wet: 0 }, side = d => T.pob && d < T.Hw + T.pob ? T.def.pobA ? 1 : 11 : T.off;
const BASE = { m: 1250, a: 1.22, b: 1.28, tw: .78, rw: .32, cg: .46, k: 31000, c: 3300, power: 215000, fmax: 9000, brake: 13500, bias: .58, rear: .58, peaky: .25, grip: 1, balF: 0, vmax: 58, looseSusp: 0, tyre: 'gravel' };
const GR = [0, .24, .37, .51, .66, .82, 1];
// Oś opony: koło ma własną prędkość u. Poślizg wzdłużny i boczny składają się w jeden wektor,
// więc zablokowane albo buksujące koło samo traci trzymanie boczne. Równanie rozwiązane niejawnie (bisekcja), stabilne przy 120 Hz.
const AX = [0, 0, 0], ME = 72, GIVE = .9, G0 = 9.81;
function axle(u0, vx, vy, L, B, C, Fd, Fb, dt, ex) { // ex: zapas asysty przy hamowaniu w skręcie
  const den = Math.max(Math.abs(vx), 3), sy = -vy / den, K = ME / dt;
  const F = u => { const sx = (u - vx) / den, q = Math.hypot(sx, sy); return q < 1e-6 ? 0 : L * (1 + ex * 2 * Math.abs(sx * sy) / (q * q)) * Math.sin(C * Math.atan(B * Math.atan(q))) / q; };
  const w = (Math.abs(Fd) + Fb + L) / K + Math.abs(u0 - vx) * .02 + .01; let lo = Math.min(u0, 0, u0 - w), hi = Math.max(u0, 0, u0 + w);
  for (let i = 0; i < 18; i++) { const u = (lo + hi) / 2, g = K * (u - u0) - Fd + (u > 0 ? Fb : -Fb) + F(u) * (u - vx) / den; if (g > 0) hi = u; else lo = u; }
  const u = Math.abs(lo + hi) < .01 ? 0 : (lo + hi) / 2, f = F(u); AX[0] = u; AX[1] = f * (u - vx) / den; AX[2] = f * sy;
}
const makeCfg = o => { const C = Object.assign({}, BASE, o); C.Iz = C.m * 1.72 * (o.bezw || 1); C.Iz *= Math.pow(C.Iz / 2070, o.rear === 1 ? .15 : .8); C.Iw = 2070; C.gm = Math.pow(1210 / C.m, .08); C.Is = Math.max(1, C.Iz / (C.m * 1.72 * (o.bezw || 1))); C.rest = .2 + (o.lift || 0) + G0 * C.m / (4 * C.k); C.Ip = C.m * 1.36; C.Ir = C.m * .5; C.arb = o.arb || 230; C.z0 = o.z0 || .23; C.gears = GR.map(g => g * C.vmax); return C; };
// Ciążenie w pionie mocniejsze niż ziemskie: krótsze loty, szybsze zawieszenie, twardsze lądowania.
// Opony dostają nacisk przeliczony z powrotem na 9,81, więc przyczepność i czasy się nie zmieniają.
const GV = 17.5, GK = GV / G0, GC = Math.sqrt(GK) * 1.12;
class Car {
  constructor(cfg) { this.C = makeCfg(cfg || {}); this.wheel = [0, 1, 2, 3].map(() => ({ g: 0, comp: .1, N: 0, surf: 0, slip: 0, y: 0 })); this.hits = []; this.setDamage(0); this.place(T.start); }
  // uszkodzenia: damage to suma (serwis, kariera), dm to konkretne części. Po częściowej naprawie części tanieją proporcjonalnie.
  setDamage(t, dm) { const z = { f: 0, b: 0, l: 0, r: 0, eng: 0, steer: 0, susp: [0, 0, 0, 0], tyre: [0, 0, 0, 0], tot: t };
    if (dm && dm.tot > 0) { const k = clamp(t / dm.tot, 0, 1); for (const q of ['f', 'b', 'l', 'r', 'eng', 'steer']) z[q] = dm[q] * k; z.susp = dm.susp.map(v => v * k); if (k > 0 && dm.tyre) z.tyre = dm.tyre.slice(); } else if (t) { z.f = t; z.r = t * .6; z.eng = t * .7; z.susp = [t * .3, t * .5, 0, t * .2]; }
    if (dm && dm.v) z.v = Object.assign({}, dm.v); this.damage = t; this.dm = z; }
  // ustawia auto w dowolnym miejscu terenu (wyciągarka)
  placeAt(x, z, th) { this.place(0); this.x = x; this.z = z; this.th = th; this.y = query(x, z, 0).h + this.C.rw + this.C.rest; this.wheels(0, true); }
  // reduktor: trzy razy większa siła, za to wolno
  reduktor(on) { const C = this.C; this.low = !!on; C.fmax0 = C.fmax0 || C.fmax; C.vmax0 = C.vmax0 || C.vmax; C.fmax = C.fmax0 * (on ? 2.1 : 1); C.gears = GR.map(g => g * C.vmax0 * (on ? .36 : 1)); }
  place(s) {
    const p = P[clamp(Math.round(s / DS), 0, T.N - 1)];
    Object.assign(this, { x: p.x, z: p.z, th: p.th, vx: 0, vz: 0, w: 0, vy: 0, pitch: 0, roll: 0, vp: 0, vr: 0, steer: 0, gear: 1, rpm: .2, s: p.s, d: 0, lat: 0, vf: 0, vl: 0, air: 0, spin: 0, hit: 0, shift: 0, ax: 0, ay: 0, land: 0, calm: 0, surf: p.surf, slide: 0, uf: 0, ur: 0, slipF: 0, slipR: 0, ays: 0, deep: 0, q: p.s, fyf: 0, fyr: 0, bc: 0 });
    this.rz = this.pz = 0; this.y = query(p.x, p.z, p.s).h + this.C.rw + this.C.rest;
    this.wheels(0, true);
  }
  wheels(dt, init) { const amor = v => v > .45 ? .45 + (v - .45) * .38 : v < -.9 ? -.9 + (v + .9) * .6 : v;
    let deep = 0;
    const C = this.C, sn = Math.sin(this.th), cs = Math.cos(this.th); let F = 0, Mp = 0, Mr = 0, on = 0;
    for (let i = 0; i < 4; i++) {
      const w = this.wheel[i], lz = i < 2 ? C.a : -C.b, lx = i % 2 ? -C.tw : C.tw;   // 0 LP, 1 PP, 2 LT, 3 PT
      const wx = this.x + sn * lz + cs * lx, wz = this.z + cs * lz - sn * lx, q = query(wx, wz, this.s);
      const off = q.d > T.Hw + .35; const sf = q.p ? q.p.surf : 2; w.surf = off ? side(q.d) : sf;
      let rough = off ? .03 : ROUGH[w.surf], g = q.h; w.tar = 0; const tp = q.p;
      // najazd na tarkę: ząbki co 80 cm, wyższe ku zewnętrznej
      if (tp && tp.tk && q.d > T.Hw - .15 && q.d < T.Hw + .95 && (q.lat > 0 ? tp.tk & 1 : tp.tk & 2)) { w.tar = 1; w.surf = 1; rough = 0; const al = tp.s + (wx - tp.x) * Math.sin(tp.th) + (wz - tp.z) * Math.cos(tp.th); g += .035 + .034 * Math.sin(al * 7.85); }
      g += rough * Math.sin(wx * 2.3) * Math.sin(wz * 1.9);
      const gv = init ? 0 : clamp((g - w.g) / dt, -14, 14); w.g = g;
      // amortyzator progresywny: wolny ruch nadwozia tłumi mocno, a szybkie uderzenie od kamienia czy krawędzi przepuszcza, zamiast kopać autem
      const mount = this.y + this.pitch * lz + this.roll * lx, mv = this.vy + this.vp * lz + this.vr * lx;
      const comp = g + C.rw + C.rest - mount; w.comp = comp; w.N = 0;
      if (comp > 0) { let f = C.k * GK * Math.min(comp, C.z0 + .14) + C.c * GC * amor(gv - mv); if (comp > C.z0) f += (Math.min(comp, C.z0 + .1) - C.z0) * 130000 * GK; if (comp > C.z0 + .14) deep = Math.max(deep, comp - C.z0 - .14); w.N = clamp(f, 0, 26000 * GK); on++; }
      // koło na ekranie: krótszy skok i własna bezwładność, drobne nierówności znikają w oponie
      { const cel = Math.max(-C.z0 - .11, g + C.rw - mount); w.o = init || w.o === undefined ? cel : w.o + (cel - w.o) * Math.min(1, dt * 13); w.y = mount + clamp(w.o, cel - .03, cel + .06); }
      F += w.N; Mp += w.N * lz; Mr += w.N * lx;
    }
    this.deep = deep; this.on = on; return [F, Mp, Mr];
  }
  // in: {steer -1..1 (+ = lewo), gas, brake 0..1, hand bool, assist 0..1}
  step(dt, inp) {
    const C = this.C, ty = TYRES[C.tyre], g = 9.81, sn = Math.sin(this.th), cs = Math.cos(this.th), A = Math.max(inp.assist || 0, .25); // zero pomocy = samo naturalne prostowanie się kół i masy
    let vf = this.vx * sn + this.vz * cs, vl = this.vx * cs - this.vz * sn; const sp = Math.hypot(vf, vl);
    // skręt: mniejszy przy prędkości + automatyczna kontra. Kontra puszcza, gdy kierowca sam wprowadza auto w poślizg
    const KO = inp.kontra === undefined ? 1 : inp.kontra, dm = this.dm, beta = sp > 4 && vf > 0 ? Math.atan2(vl, vf) : 0, hand = !!inp.hand, E0 = Math.max(inp.esp || 0, .14 * KO); this.dr = hand ? 1.3 : Math.max(0, (this.dr || 0) - dt); const E = hand ? 0 : E0 * (1 - .6 * Math.min(1, this.dr)), kat = Math.max(.52 - .36 * E0, Math.abs(this.bc || 0) + .09); this.odp = inp.odp || 1; // kat: ile rad poślizgu wolno, zanim komputer zacznie prostować; po ręcznym chwilę odpuszcza
    // Bok sterowany gałką: na luźnej nawierzchni skręt ustawia auto kątem do toru jazdy, gaz ten kąt trzyma, hamulec i odjęcie gazu go pogłębiają.
    // bc to kąt, do którego auto dąży; narasta i gaśnie z opóźnieniem, bo masa musi się obrócić.
    // po zaciągnięciu ręcznego (dz) auto zostaje w poślizgu, dopóki trzymasz skręt i gaz. Mokry asfalt puszcza prawie jak szuter.
    const k0 = KIN[this.wheel[2].surf], mok = k0 === 1 ? smooth(.15, .55, env.wet) : 1, trzy = beta * inp.steer < 0 && inp.gas > .3 && Math.abs(inp.steer) > .25 && sp > 6; this.dz = hand && sp > 5 ? 1 : Math.max(0, (this.dz || 0) - dt * (trzy ? .3 : 2.2)); const dz = this.dz;
    const luz0 = k0 === 1 ? .15 + .27 * mok : k0 === 0 ? .5 : k0 === 7 ? .25 : .54, luz = Math.max(luz0, dz * lerp(.42, .62, mok)), prz = inp.brake > .15 ? 1.25 : inp.gas < .25 ? 1.12 : 1;
    let cel = -clamp(Math.sign(inp.steer) * Math.pow(Math.abs(inp.steer), .8) * .82 + clamp(this.ays / (SURF[this.wheel[2].surf].mu * 9.8), -1, 1) * .62 * smooth(.02, .28, inp.steer * Math.sign(this.ays)), -1, 1) * luz * (C.rear === 0 ? .74 : C.rear === 1 ? 1.2 : 1) * prz * smooth(5 - 2 * dz, 11 - 4 * dz, vf + (sp - vf) * dz) * (1 - .45 * smooth(24, 42, sp)) * lerp(.94, .56 + .3 * dz, E0);
    // Puszczona gałka: auto nie odkręca się gwałtownie do toru jazdy, tylko prostuje się łagodnie, bez kontry w drugą stronę.
    const pusc = hand ? 0 : (1 - smooth(.12, .5, beta * inp.steer < 0 ? Math.abs(inp.steer) : 0)) * (1 - smooth(.08, .35, beta * inp.steer > 0 ? Math.abs(inp.steer) : 0)) * smooth(.05, .16, Math.abs(beta)) * smooth(5, 10, sp);
    if (hand) cel = -inp.steer * .6 * smooth(4, 9, sp); // ręczny: tył wychodzi do ok. 40 stopni i tam zostaje, bez obrotu w miejscu
    this.bc = (this.bc || 0) + (cel - (this.bc || 0)) * Math.min(1, dt * (Math.abs(cel) > Math.abs(this.bc || 0) && cel * (this.bc || 0) >= 0 ? 11 : 9 - 2 * pusc));
    const into = beta * inp.steer < 0 ? Math.abs(inp.steer) : 0;
    // Układ kierowniczy: koła same ustawiają się w kierunku jazdy (wyprzedzenie zwrotnicy), a gałka zadaje kąt pracy przedniej opony.
    // Dzięki temu pełny skręt przy 100 km/h daje pełną przyczepność, a nie pięć razy za duży obrót, który potem trzeba gasić.
    const sf0 = SURF[this.wheel[0].surf], zw = lerp(.88, 1, A) * (hand ? .8 : 1) * smooth(1.5, 5, sp), al = vf > 0 ? Math.atan2(vl + C.a * this.w, Math.max(vf, 3)) : 0;
    // wychylenie gałki jest proporcjonalne do siły bocznej, nie do kąta kół
    // KO: ile kontry robi gra. Mały kąt koła zawsze zbierają same (zwykły zakręt), ale w poślizgu koła stoją tak, jak trzyma je kierowca.
    const aL = lerp(.07, 1.2, KO * KO), alk = aL * Math.tanh(al / aL);
    const ga = Math.abs(inp.steer), kt = lerp(ga * .5, Math.tan(Math.asin(ga * .99) / sf0.C) / sf0.B * (1.14 - .2 * smooth(18, 38, sp)), smooth(2, 11, sp)), tgt = clamp(Math.sign(inp.steer) * kt + alk * zw + dm.steer * .07, -.62, .62);
    const stq = (beta * (tgt - this.steer) > 0 ? 4.2 : 3.2) * (1 + (C.str || 0) * .05) * dt; this.steer += clamp(tgt - this.steer, -stq, stq); const de = this.steer;
    const [F, Mp, Mr] = this.wheels(dt, false), W = this.wheel; for (const w of W) w.N /= GK;
    const mix = (a, b, k) => (SURF[W[a].surf][k] * W[a].N + SURF[W[b].surf][k] * W[b].N) / Math.max(1, W[a].N + W[b].N), N0 = C.m * g / 4;
    // przyczepność rośnie wolniej niż nacisk: przerzucenie masy na jedno koło (balans, dohamowanie) zabiera trzymanie całej osi
    const cap = (a, b, ks) => { let L = 0; for (const i of [a, b]) { const w = W[i], q = w.surf; L += SURF[q].mu * ty.mu[q] * (1 - ty.wet[q] * env.wet) * (1 + (q === 1 ? -1 : 1) * C.looseSusp) * w.N * clamp(1 - ks * (w.N / N0 - 1), .62, 1.12) * (1 - .3 * dm.susp[i]) * (dm.tyre[i] ? .55 : 1); } return L * C.grip * C.gm * (inp.przy || 1) * (1 + (C.aero || 0) * Math.min(1.6, (sp / 30) ** 2)); };
    // charakter napędu: po odjęciu gazu w łuku przód-napęd zacieśnia tyłem, 4x4 przy hamowaniu wyjeżdża przodem, tył-napęd rządzi się gazem (niżej)
    const puszcz = smooth(.3, 0, inp.gas) * smooth(6, 14, sp) * Math.abs(inp.steer);
    const Lf = (C.rear > 0 && C.rear < 1 ? 1 - .05 * inp.brake : 1) * cap(0, 1, .07) * (1.05 + .08 * A) * (1 + C.balF) * (1 + (C.str || 0) * .002), swing = this.ays * this.ay < 0 ? Math.min(1, Math.abs(this.ays - this.ay) / 9) : 0, Lr = cap(2, 3, .13) * (1 - (.34 + .16 * (1 - KO)) * (1 - .5 * E) * swing) * (1 + .12 * A + .05 * E) * (1 - C.balF) * (1 - puszcz * (C.rear === 0 ? .17 : C.rear === 1 ? .07 : .04) * (1 - .7 * E)) * (1 - (1 - KO) * (.1 * puszcz + .05 * Math.min(1, inp.brake * 2) * Math.abs(inp.steer))) * (1 - (1 - KO) * .12 * inp.gas * smooth(.1, .32, Math.abs(beta)) * smooth(.95, .6, Math.abs(beta)) * smooth(5, 10, sp)), GEARS = C.gears;
    // Im mniej kontruje gra (KO), tym słabiej sama gałka obraca auto, a tym mocniej robią to przerzucenie masy, odjęcie gazu, hamulec i gaz w poślizgu.
    // napęd
    let gas = inp.gas, brk = inp.brake, dir = 1;
    if (vf < 1.5 && sp < 4 && brk > .1 && gas < .1) { dir = -1; gas = brk * .6; brk = 0; } else if (vf < -.5 && gas > .1 && Math.abs(vl) < 3) { brk = gas; gas = 0; }
    if (this.shift > 0) this.shift -= dt;
    const av = Math.abs(vf), pull = Math.max(av, sp * .8); if (dir > 0 && this.shift <= 0) {
      if (this.gear < 6 && pull > GEARS[this.gear] * .97) { this.gear++; this.shift = .13; }
      else if (this.gear > 1 && pull < GEARS[this.gear - 1] * .78) { this.gear--; this.shift = .1; }
    }
    const rq = clamp(pull / GEARS[this.gear], .3, 1), miss = dm.eng > .35 && Math.sin(this.s * .9) + Math.sin(this.s * .37 + 1) > 2.1 - dm.eng * 1.2 ? .3 : 1;
    const pw = C.power * (T.def.alt || 1) * (1 - .5 * dm.eng) * miss * (1 - C.peaky * (1 - rq)) * (av > GEARS[6] ? 0 : 1); let drive = dir * gas * Math.min(C.fmax, pw / Math.max(pull, 5)) * (this.shift > 0 ? .25 : 1);
    if (dir < 0 && av > 11) drive = 0;
    // hamowanie silnikiem: po odjęciu gazu masa idzie na przód, a tył robi się lekki
    const eb = dir > 0 && this.shift <= 0 ? C.m * (.45 + 1.15 * rq * rq) * (1 - Math.min(1, gas * 2.5)) * Math.min(1, av / 5) * Math.sign(vf) : 0;
    // aktywny centralny dyferencjał: w poślizgu więcej momentu na tył. Ręczny rozłącza napęd tylnej osi.
    const awd = C.rear > 0 && C.rear < 1, kick = clamp(Math.abs(beta) * 2.4 + into * .3 + Math.abs(inp.steer) * .45, 0, 1) * gas * smooth(3, 9, sp), rs = awd ? Math.min(.92, C.rear + .36 * (1 - .6 * E) * kick) : C.rear; drive *= 1 + (C.rear === 1 ? .22 : .12) * (1 - .6 * E) * kick;
    // stabilizacja toru: gdy auto ustawia się bokiem, komputer zdejmuje gaz, a niżej dokłada moment prostujący
    const bok = Math.abs(beta), esz = E * smooth(kat, kat + .25, bok); drive *= 1 - .75 * esz;
    const sd = Math.sin(de), cd = Math.cos(de), vfy = vl + C.a * this.w, vry = vl - C.b * this.w, wl = -vf * sd + vfy * cd, wf = vf * cd + vfy * sd;
    const tcs = Math.min(1, A * 1.9), slip = (u, v) => (u - v) / Math.max(Math.abs(v), 3), ease = q => 1 - tcs * .7 * smooth(.35, .95, Math.abs(q));
    let Df = drive * (1 - rs) * ease(slip(this.uf, wf)), Dr = drive * rs * ease(slip(this.ur, vf));
    // przedni napęd: szpera i asysta zostawiają kołom zapas przyczepności na skręcanie, więc mocne auto nie jedzie prosto w las
    if (C.rear === 0 && Df > 0) { const mx = Lf * (.97 - .5 * Math.min(1, Math.abs(inp.steer) * 1.3)); if (Df > mx) Df += (mx - Df) * tcs; }
    if (hand) { Df *= .45; Dr = 0; } else if (awd) { const q = clamp((this.uf - this.ur) * 700, -.35 * Lf, .35 * Lr); Df -= q; Dr += q; }
    Df -= eb * (1 - rs) * .8; Dr -= hand ? 0 : eb * (rs + (awd ? .08 : 0));
    // hamulec: asysta pilnuje, żeby przednie koła nie stanęły i auto dalej skręcało. Tył dostaje więcej, gdy dohamowujesz w skręcie.
    const gv = GIVE * A * smooth(.1, .4, brk), tar = smooth(8, 11, mix(2, 3, 'B')), bt = brk * C.brake, tb = Math.min(.12, Math.abs(inp.steer) * .12) * (1 - tar * tcs * .9); let Bf = bt * (C.bias - tb), Br = bt * (1 - C.bias + tb);
    Bf += (Math.min(Bf, Lf * (.9 + (C.abs || 0) - .22 * Math.abs(inp.steer))) - Bf) * tcs; Br += (Math.min(Br, Lr * (.8 + (C.abs || 0) - (.16 + .22 * tar) * Math.abs(inp.steer) - .4 * Math.min(1, Math.abs(beta) * 1.8))) - Br) * tcs; if (hand) Br = C.m * 11;
    axle(this.uf, wf, wl, Lf, mix(0, 1, 'B'), mix(0, 1, 'C'), Df, Bf, dt, gv); this.uf = AX[0]; const lz = q => KIN[q] === 1 ? .55 : 1.05, rel = (o, n, q) => o + (n - o) * Math.min(1, dt * Math.max(sp, 3) / lz(q)); const Fxf = AX[1], Fyf = this.fyf = rel(this.fyf, AX[2], W[0].surf);
    axle(this.ur, vf, vry, Lr, mix(2, 3, 'B'), mix(2, 3, 'C'), Dr, Br, dt, hand ? 0 : gv); this.ur = AX[0]; const Fxr = AX[1], Fyr = this.fyr = rel(this.fyr, AX[2], W[2].surf);
    this.slipF = slip(this.uf, wf); this.slipR = slip(this.ur, vf); this.spin = Math.max(0, gas > .05 ? Math.max(Math.abs(this.slipF), Math.abs(this.slipR)) - .12 : 0) * 1.2;
    let X = Fxf * cd - Fyf * sd + Fxr, Y = Fxf * sd + Fyf * cd + Fyr;
    let M = C.a * (Fxf * sd + Fyf * cd) - C.b * Fyr;
    if (this.on > 1) {
      // asysta: łapie dopiero duży kąt i mocniej bez gazu, więc drift na gazie trwa, a obrót o 180 stopni nie
      const hold = hand ? 0 : smooth(.15, .4, brk) * smooth(5, 10, sp), ex = Math.abs(beta) - (hand ? .95 : lerp(.6 + .12 * gas, .34 - .2 * tar, hold)); if (ex > 0) M += Math.sign(beta) * ex * lerp(19000, 34000 + 42000 * tar, hold) * A * C.Is * lerp(.3, 1, KO);
      if (E) { const x = Math.max(0, bok - kat); M += Math.sign(beta) * Math.min(x, .5) * 62000 * C.Is * E * Math.min(1, sp / 8); const wz = clamp(vf, 0, 40) * Math.tan(clamp(de - beta * .4, -.5, .5)) / (C.a + C.b), nad = Math.abs(this.w) - Math.abs(wz) * 1.05 - .12; if (nad > 0) M -= Math.sign(this.w) * Math.min(nad, .8) * 9000 * E * smooth(kat * .5, kat * 1.1, bok); }
      M -= this.w * (380 + 900 * A * (hand ? .4 : 1)) * Math.min(1, sp / 10);
      // tłumienie bujania rufą: obrót auta ma nadążać za tym, jak naprawdę skręca tor jazdy
      if (vf > 3) { // obrót, którego chce kierowca: gałka razy przyczepność przodu. Auto wchodzi w zakręt od razu, a nie dopiero, gdy opony się ułożą
        const tor = Y / C.m / Math.max(sp, 6), chce = inp.steer * Lf / C.m * 2 * .92 / Math.max(sp, 6), u = (hand ? 1 : .5) * (inp.steer * beta > 0 ? 0 : 1) * smooth(.45, .15, bok); M -= C.Iz * (this.w - clamp(tor + (chce - tor) * u * C.Iw / C.Iz, -1.6, 1.6)) * (4 + 1 * A) * lerp(.4, 1, KO) * smooth(4, 13, sp) * Math.max(1 - .85 * Math.min(1, this.dr), dz * .75) * (1 - .45 * kick * into); }
      // sama gałka na Pro obraca auto z siłą 45%, a kontra kierowcy tym mocniej, im dalej wychyli gałkę (lekka trzyma poślizg, pełna go gasi)
      // tłumienie: gdy auto dochodzi do kąta, o który prosi kierowca, albo się prostuje, obrót ma się zrównać z torem jazdy, bez przelatywania i odbicia
      if (vf > 4 && !hand) { const tl = this.bc * beta > 0 ? smooth(.45, 1, Math.abs(beta) / Math.max(.1, Math.abs(this.bc))) * smooth(.04, .12, Math.abs(beta)) : 0; M -= C.Iz * (this.w - clamp(Y / C.m / Math.max(sp, 6), -1.6, 1.6)) * Math.max(lerp(4, 7, smooth(.2, .45, KO)) * tl, 3 * smooth(.1, .5, KO) * pusc * (1 - Math.min(1, this.dr))) * (1 - .5 * KO) * smooth(4, 10, sp) * (1 - dz); }
      if (vf > 4) M -= C.Iz * clamp(this.bc - beta, -.5, .5) * (this.bc * beta < 0 && bok > .06 ? lerp(Math.max(C.rear === 1 ? .85 : .15, Math.min(1, Math.abs(inp.steer) * 1.3 - .15)), 1, KO) : (.45 + .55 * smooth(.2, .85, KO)) * ((this.bc - beta) * this.bc > 0 ? lerp(.55, 1, KO) * C.Iw / C.Iz : lerp(.2, 1, KO))) * (30 - 14 * E0 + 16 * dz) * (k0 === 1 ? 1 - E0 * (1 - Math.max(.6 * mok, dz)) : 1) * smooth(6 - 3 * dz, 13 - 5 * dz, sp) * Math.max(1 - Math.min(1, this.dr), dz);
      const rr = SURF[W[2].surf].rr * (T.open ? W[2].surf === 6 ? 3.4 : W[2].surf === 11 ? 1.9 : W[2].surf === 7 ? 1.2 : 1 : 1); X -= clamp(vf * 400, -rr, rr);
      for (let i = 0; i < 4; i++) if (dm.tyre[i] || dm.susp[i] > .3) { const q = clamp(vf * 200, -1, 1) * (dm.tyre[i] ? 700 : 0) + clamp(vf * 200, -1, 1) * dm.susp[i] * 260; X -= q; M += (i % 2 ? -C.tw : C.tw) * q; }
    } else M -= this.w * 900;
    if (this.on > 1 && sp > 3) { const q = C.m * (KIN[W[2].surf] === 1 ? 1.5 : 2.3) * smooth(.1, .75, bok) * Math.min(1, sp / 10); X -= q * vf / sp; Y -= q * vl / sp; }
    X -= .62 * vf * Math.abs(vf);
    // nachylenie
    const sl = (W[0].g + W[1].g - W[2].g - W[3].g) / (2 * (C.a + C.b)), sr = (W[0].g + W[2].g - W[1].g - W[3].g) / (4 * C.tw), gr = Math.min(1, F / (C.m * GV));
    let ax = X / C.m - g * sl * gr * .85, ay = Y / C.m - g * clamp(sr, -.5, .5) * gr * .6;
    if (sp < .4 && gas < .05) { ax = -vf * 8; ay = -vl * 8; }
    { const f = 1 - Math.pow(.9, dt * 120); this.ax += (ax - this.ax) * f; this.ay += (ay - this.ay) * f; } this.ays += (this.ay - this.ays) * Math.min(1, dt / .4);
    this.vx += (ax * sn + ay * cs) * dt; this.vz += (ax * cs - ay * sn) * dt; this.w += M / C.Iz * dt;
    if (sp < 1) this.w *= .96;
    this.x += this.vx * dt; this.z += this.vz * dt; this.th += this.w * dt;
    // nadwozie: góra-dół, pochylenie, przechył
    const was = this.air; if (this.on === 0) this.air += dt; else { if (was > .18) this.land = Math.min(1, -this.vy / 7 + .15); this.air = 0; }
    this.vy += (F / C.m - GV) * dt; this.y += this.vy * dt;
    this.vp += ((Mp + X * C.cg * GK) / C.Ip - (this.on ? 0 : this.vp * .6)) * dt; this.vr += ((Mr + Y * C.cg * GK) / C.Ir - (this.on ? 0 : this.vr)) * dt;
    // stabilizatory: rajdówka jest zwarta. Nadwozie trzyma płaszczyznę drogi, przechyla się o 2-3 stopnie i nie huśta się po zakręcie
    { const o = this.on / 4, rz = ((W[0].g + W[2].g) - (W[1].g + W[3].g)) / (4 * C.tw), pz = ((W[0].g + W[1].g) - (W[2].g + W[3].g)) / (2 * (C.a + C.b)), kr = (clamp(rz, -.55, .55) - this.rz) * 16, kp = (clamp(pz, -.68, .68) - this.pz) * 16; this.rz += kr * dt; this.pz += kp * dt; this.vr -= o * (C.arb * (this.roll - this.rz) + 26 * (this.vr - clamp(kr, -2, 2))) * dt; this.vp -= o * (45 * (this.pitch - this.pz) + 9 * (this.vp - clamp(kp, -2, 2))) * dt; }
    this.calm -= dt; if (this.deep) { this.y += this.deep; if (this.vy < 0) this.vy *= .3; } // auto wepchnięte w skarpę: podnieś, nie wystrzel
    if (this.on) this.vy = Math.min(this.vy, (this.calm > 0 ? .8 : 3.4) + Math.min(this.calm > 0 ? 1.2 : 5.5, Math.max(0, vf * clamp(sl, -.4, .4) + vl * clamp(sr, -.3, .3)))); this.vp = clamp(this.vp, -3, 3); this.vr = clamp(this.vr, -3.5, 3.5);
    this.pitch = clamp(this.pitch + this.vp * dt, -.7, .7); this.roll = clamp(this.roll + this.vr * dt, -.6, .6);
    const floor = query(this.x, this.z, this.s); if (this.y < floor.h + .3) { this.y = floor.h + .3; if (this.vy < 0) this.vy = 0; }
    this.d = floor.d; this.lat = floor.lat; if (floor.p) { if (T.loop) { let e = floor.p.s - this.s; e -= Math.round(e / T.loop) * T.loop; this.q += e; } this.s = floor.p.s; this.surf = floor.d > T.Hw + .35 ? side(floor.d) : floor.p.surf; }
    this.collide();
    this.vf = vf; this.vl = vl; this.speed = sp; this.beta = beta; this.slide = this.on ? Math.min(1, Math.abs(vry) / 7 + (hand && sp > 3 ? .5 : 0)) : 0;
    const wv = clamp(Math.max(av, C.rear > 0 ? this.ur : 0, C.rear < 1 ? this.uf : 0), 0, GEARS[this.gear] * 1.08), lo = this.gear > 1 ? GEARS[this.gear - 1] * .45 : 0, rp = clamp((wv - lo) / (GEARS[this.gear] - lo), .12, 1.05);
    this.rpm += (Math.min(1.08, rp) - this.rpm) * Math.min(1, dt * 14); this.gas = gas; this.rev = dir < 0 && vf < -.3;
  }
  collide() {
    const sn = Math.sin(this.th), cs = Math.cos(this.th);
    if (T.open) { // ściana wyrobiska: za stromo, żeby wjechać, więc działa jak mur; granica mapy to las
      for (const lz of [1.75, -1.6]) { const x = this.x + sn * lz, z = this.z + cs * lz, [gx, gz] = T.open.nach(x, z), g = Math.hypot(gx, gz); if (g > 1.02 && (this.vx * gx + this.vz * gz) > 0 && T.open.wys(x, z) > this.y - .5) this.bounce(-gx / g, -gz / g, .015, lz, .35, .05); }
      const r = Math.hypot(this.x, this.z); if (r > T.open.R) this.bounce(-this.x / r, -this.z / r, Math.min(.2, r - T.open.R), 0, .2, .1);
    }
    for (const lz of [1.15, -1.1]) {
      let x = this.x + sn * lz, z = this.z + cs * lz; const q = query(x, z, this.s), p = q.p;
      if (p && (p.wl || p.wr)) { const w = q.lat > 0 ? p.wl : p.wr, over = Math.abs(q.lat) - (w - .88); if (w && over > 0 && over < 3.2) { const sg = q.lat > 0 ? -1 : 1; this.bounce(sg * Math.cos(p.th), -sg * Math.sin(p.th), over, lz, p.soft ? .25 : .7, p.soft ? .08 : .14, 1); } }
      x = this.x + sn * lz; z = this.z + cs * lz; const c = obs.get(Math.floor(x / OC) + ',' + Math.floor(z / OC)); if (!c) continue;
      for (const o of c) { if (this.y > o.top + .8) continue; const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), r = o.r + .88; if (d >= r || d < 1e-4) continue; this.bounce(dx / d, dz / d, r - d, lz, o.soft ? .42 : 1, o.soft ? .22 : .1); }
    }
  }
  bounce(nx, nz, pen, lz, hard, e0, sc) { // n: kierunek od przeszkody
    this.x += nx * pen; this.z += nz * pen; const rx = Math.sin(this.th) * lz, rz = Math.cos(this.th) * lz, pvx = this.vx + this.w * rz, pvz = this.vz - this.w * rx, vn = pvx * nx + pvz * nz; if (vn >= 0) return;
    const rn = rz * nx - rx * nz, j = -(1 + e0) * vn / (1 / this.C.m + rn * rn / this.C.Iz);
    this.vx += nx * j / this.C.m; this.vz += nz * j / this.C.m; this.w = clamp(this.w + rn * j / this.C.Iz * (hard < 1 ? .6 : 1), -3.5, 3.5); if (hard < 1) { this.vx *= .994; this.vz *= .994; }
    const e = -vn; if (e <= 2) return; if (e * hard > 4) { this.calm = 1.2; this.vy = Math.min(this.vy, 1); } const sn = Math.sin(this.th), cs = Math.cos(this.th), ln = nx * cs - nz * sn, lf = nx * sn + nz * cs, add = (e - 2) * .011 * hard * (this.odp || 1), z = this.dm;
    this.hit = Math.max(this.hit, Math.min(1, e * hard / 16)); this.damage = Math.min(1, this.damage + add); z.tot = this.damage; this.hitFront = lz > 0; this.vp += clamp(lf * e * hard * .07, -.9, .9); this.vr -= clamp(ln * e * hard * .05, -.7, .7);
    // widoczne uszkodzenia: zależą od siły uderzenia, nie od poziomu trudności
    { const E = clamp((e * hard - 2.2) * .046, 0, 1), q = z.v = stanV(z), dod = (n, x) => { if (x < .02) return 0; const w = x / (x + q[n]); q[n] = Math.min(1, Math.max(q[n], x) + .3 * Math.min(q[n], x)); return w; }, cx = -ln * .88, fz = Math.max(0, -lf) ** 2, bz = Math.max(0, lf) ** 2; let w;
      if (w = dod('f', E * fz)) { q.cf += (clamp(cx * 1.15, -.75, .75) - q.cf) * w; q.wf += ((sc ? 1 : 0) - q.wf) * w; } if (w = dod('b', E * bz)) { q.cb += (clamp(cx * 1.15, -.75, .75) - q.cb) * w; q.wb += ((sc ? 1 : 0) - q.wb) * w; } const st = ln > 0 ? 'r' : 'l'; if (w = dod(st, E * ln * ln)) q['z' + st] += (lz - lf * .88 - q['z' + st]) * w; }
    const up = (k, v) => { z[k] = Math.min(1, z[k] + v); }, f = Math.max(0, -lf) ** 2, k = Math.max(0, lf) ** 2, sd = ln * ln, i = (lz > 0 ? 0 : 2) + (ln > 0 ? 1 : 0); // ln > 0: przeszkoda z prawej
    up('f', add * f * 2.4); up('b', add * k * 2.4); up(ln > 0 ? 'r' : 'l', add * sd * 2.4); if (lz > 0) up('eng', Math.max(0, add - .03) * f * 1.9);
    z.susp[i] = Math.min(1, z.susp[i] + Math.max(0, add - .02) * (sd * 2.6 + .7)); if (lz > 0) z.steer = clamp(z.steer + (ln > 0 ? -1 : 1) * Math.max(0, add - .03) * (.6 + sd * 1.4), -1, 1); if (sd > .3 && e * hard > 9 && z.susp[i] > .3) z.tyre[i] = 1;
    for (const k of ['f', 'b', 'l', 'r']) z.v['_' + k] = z[k];
    if (this.hits.length < 6) this.hits.push({ x: -ln * .88, z: lz - lf * .88, nx: ln, nz: lf, e: e * hard });
  }
}
// stan blach po naprawach: naprawiona w serwisie część cofa też widoczne uszkodzenie
function stanV(z) { const v = Object.assign({ f: 0, b: 0, l: 0, r: 0, cf: 0, cb: 0, wf: .5, wb: .5, zl: .1, zr: -.3, _f: 0, _b: 0, _l: 0, _r: 0 }, z.v); for (const k of ['f', 'b', 'l', 'r']) { if (!z.v) v[k] = z[k] > .03 ? Math.min(.6, z[k] * 1.1) : 0; else if (v['_' + k] > 0) v[k] *= clamp(z[k] / v['_' + k], 0, 1); else if (z[k] < .001) v[k] = 0; v['_' + k] = z[k]; } return v; }
// pomoc dla początkujących: zdejmuje gaz i dohamowuje przed zakrętem, przy krawędzi drogi lekko dokręca do środka. h = siła 0..1
function pomoc(c, inp, h, tor = 0) {
  if (!h && !tor || inp.hand || c.d > T.Hw + 5) return; const v = c.speed || 0, L = T.loop ? Math.round(T.loop / DS) : 0, i0 = Math.round((T.loop ? c.q : c.s) / DS), at = i => P[L ? ((i % L) + L) % L : clamp(i, 0, T.N - 1)], ty = TYRES[c.C.tyre]; let vt = 80;
  for (let j = 1; j < 70; j++) { const p = at(i0 + j); if (!p) break; const mu = SURF[p.surf].mu * ty.mu[p.surf] * (1 - ty.wet[p.surf] * env.wet) * c.C.grip * (inp.przy || 1), a = at(i0 + j + 2).line || 0, b = p.line || 0, d = at(i0 + j - 2).line || 0, k = Math.abs(p.k) + Math.abs(a - 2 * b + d) / 16; vt = Math.min(vt, Math.sqrt(Math.min(7, 9.8 * .52 * mu) / (k + .0008) + 2 * 9.8 * .5 * mu * Math.max(0, j * DS - 3 - v * .22))); }
  const lim = vt + (1 - h) * 6; if (h && v > lim - 1) inp.gas *= 1 - h * smooth(-1, .6, v - lim); if (h && v > lim + .5) inp.brake = Math.max(inp.brake, h * clamp((v - lim) * .3, 0, 1));
  if (v > 4) { const p = at(i0 + Math.round((4 + v * .45) / DS)), l = p.line || 0, dx = p.x + Math.cos(p.th) * l - c.x, dz = p.z - Math.sin(p.th) * l - c.z; let e = Math.atan2(dx, dz) - c.th - (v > 6 && c.vf > 0 ? c.beta * .75 : 0); e = Math.atan2(Math.sin(e), Math.cos(e)); const kr = smooth(.35, 1, c.d / T.Hw); inp.steer = clamp(inp.steer * (1 - .35 * tor) + clamp(e * 3, -1, 1) * tor * (.3 * Math.min(1, Math.abs(inp.steer) * 2.5) + .7 * kr), -1, 1); }
}
// szybki przejazd "na papierze" po wczytanej trasie: z ilorazu dwóch aut widać, ile dają części i opony (zgadza się z pełną fizyką do ok. 2%)
function szac(ph, wet, push = .55) { const C = makeCfg(ph), ty = TYRES[ph.tyre], L = T.loop ? Math.round(T.loop / DS) : 0, N = L || Math.round(T.finish / DS), at = i => P[L ? ((i % L) + L) % L : clamp(i, 0, T.N - 1)], mu = p => SURF[p.surf].mu * ty.mu[p.surf] * (1 - ty.wet[p.surf] * wet) * C.grip, V = [];
  for (let i = 0; i < N; i++) { const p = at(i), a = 9.8 * push * mu(p); V.push(Math.min(C.vmax, Math.sqrt(a / Math.max(Math.abs(p.k) + .0008 - a * (C.aero || 0) / 900, .0006)))); }
  for (let r = 0; r < (L ? 2 : 1); r++) for (let i = N - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * 9.8 * .55 * mu(at(i)) * (1 + (C.abs || 0) * .8) * DS));
  const nap = C.rear > 0 && C.rear < 1 ? 1 : .55; let t = 0, v = L ? V[0] : 1; for (let i = L ? 0 : Math.round(T.start / DS); i < N; i++) { const a = Math.min(C.power / C.m / Math.max(v, 3) * .8, C.fmax / C.m, 9.8 * mu(at(i)) * nap * .8) - .1 - v * v * .0016; v = Math.min(V[i], Math.sqrt(Math.max(1, v * v + 2 * a * DS))); t += DS / v; } return t; }
root.Sim = { szac, pomoc, stanV, zajete, T, P, DS, HALF, RADIUS, SURF, KIN, seaX: z => SEA ? SEA.x(z) : 1e9, stub, sea: (x, z) => SEA ? SEA.x(z) - x : 1e9, TYRES, env, load, generate, makeCfg, Car, query, river, flood, addObstacle, noise, rng, clamp, smooth };
})(typeof window === 'undefined' ? globalThis : window);
