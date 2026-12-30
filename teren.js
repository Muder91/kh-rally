// Tryb terenowy: otwarta mapa wysokości zamiast drogi. Siatka co 2 m, ta sama dla fizyki i obrazu, do tego kamienie, po których wjeżdżają koła.
(function (root) {
'use strict';
const S = 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const bieg = (kat, r) => [Math.cos(kat / 57.29578) * r, Math.sin(kat / 57.29578) * r];
// opis map: granica jazdy (m od środka), poziom wody, bramki [x, z, nazwa], start [x, z, kierunek w stopniach]
const MAPY = {
  kamieniolom: {
    R: 184, G: 240, woda: -1,
    // limit: na start i dodatek za każdą bramkę (rampami starcza na styk, skróty dają zapas); medale: złoto, srebro w sekundach z kompletem bramek, brąz od tylu bramek
    limit: [35, 24, 28, 66, 24, 80, 34, 105, 42, 140], medal: [280, 400, 7],
    // drogi i rampy: [szerokość, rozmycie, punkty [kąt, promień, wysokość]]; twarde = stromy skrót po skałach
    drogi: [
      [3.6, 5, [[196, 48, 0], [214, 58, 2], [234, 68, 5], [252, 78, 8], [268, 84, 9]]],
      [3.6, 5, [[14, 86, 9], [32, 95, 11.5], [50, 106, 15], [66, 116, 18], [74, 121, 18]]],
      [3.6, 5, [[112, 122, 18], [130, 132, 20.5], [146, 143, 24], [160, 154, 27], [168, 160, 27]]],
      [2.6, 3.5, [[318, 46, 0], [318, 80, 9]], 1],
      [2.4, 3.5, [[88, 52, 0], [88, 76, 9]], 1],
      [2.6, 3.5, [[284, 92, 9], [284, 119, 18]], 1],
      [2.4, 3.5, [[228, 130, 18], [228, 154, 27]], 1]
    ],
    bramki: [[...bieg(150, 44), 'Ogród skalny'], [-14, 6, 'Hałda'], [32, -26, 'Wyspa'], [...bieg(88, 84), 'Pierwsze piętro'], [...bieg(128, 85), 'Muldy'], [...bieg(284, 125), 'Drugie piętro'], [...bieg(200, 119), 'Trawers'], [...bieg(228, 170), 'Krawędź'], [...bieg(318, 168), 'Punkt widokowy'], [...bieg(42, 34), 'Meta']],
    start: [...bieg(38, 46), 285],
    wys(x, z, n) {
      const r0 = Math.hypot(x, z), k = Math.atan2(z, x), kd = (k * 57.29578 + 360) % 360, r = r0 + (n(Math.cos(k) * 2.3 + 11, Math.sin(k) * 2.3 + 11) - .5) * 26 * smooth(30, 60, r0) + (n(x / 11 + 40, z / 11) - .5) * 5;
      let h = 9 * smooth(64, 71, r) + 9 * smooth(101, 108, r) + 9 * smooth(139, 147, r) + (n(x / 60 + 5, z / 60) - .5) * 7 * smooth(150, 185, r0);
      const okno = (a, b, m) => smooth(a, a + m, kd) * (1 - smooth(b - m, b, kd));
      h += okno(110, 148, 6) * smooth(74, 78, r) * (1 - smooth(92, 97, r)) * (Math.sin(kd * 1.45) * .5 + .15);                      // muldy: garby w poprzek półki
      h += okno(180, 220, 8) * .3 * clamp(r - 109, 0, 28) * (1 - smooth(136, 147, r) * .9);                                          // trawers: półka pochylona do środka
      h += 7.2 * Math.exp(-((x + 14) ** 2 + (z - 6) ** 2) / 150);                                                                      // hałda
      const w = Math.hypot(x - 32, z + 26); h -= 2.6 * (1 - smooth(15, 25, w)) - 3.3 * (1 - smooth(3, 9, w));                          // zalane wyrobisko z wyspą
      { const u = clamp(((x - 32) * -.6 + (z + 26) * .8), 0, 30), dx = x - 32 + .6 * u, dz = z + 26 - .8 * u, d = Math.hypot(dx, dz); if (u > 5) h = Math.max(h, -1.45 - 1.2 * smooth(2, 5, d)); } // brodzik do wyspy
      return h + (n(x / 9, z / 9) - .5) * .55 + (n(x / 3.6 + 9, z / 3.6) - .5) * .2;
    },
    // kamienie pod koła: [kąt, promień, rozrzut, ile, największa wysokość]
    glazy: [[150, 40, 15, 150, .42], [318, 62, 13, 60, .3], [88, 63, 9, 45, .34], [284, 106, 11, 55, .34], [228, 142, 10, 45, .36], [200, 122, 16, 40, .24], [200, 30, 30, 50, .2], [0, 85, 14, 30, .25]],
    // błoto i luźny żwir: [x, z, promień]
    bloto: [[32, -26, 42], [...bieg(48, 85), 15], [...bieg(178, 121), 13]], zwir: [[-14, 6, 17], [...bieg(338, 85), 17], [...bieg(248, 122), 17], [...bieg(196, 60), 12], [...bieg(270, 170), 20]]
  }
};
function build(id, noise, rng) {
  const M = MAPY[id], G = M.G, N = G * 2 / S + 1, H = new Float32Array(N * N), Dr = new Float32Array(N * N).fill(99), Tw = new Uint8Array(N * N);
  const drogi = M.drogi.map(([w, m, p, t]) => ({ w, m, t, p: p.map(([k, r, h]) => [...bieg(k, r), h]) }));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * S - G, z = j * S - G; let h = M.wys(x, z, noise);
    for (const d of drogi) { let b = 1e9, y = 0; for (let q = 0; q < d.p.length - 1; q++) { const [ax, az, ah] = d.p[q], [bx, bz, bh] = d.p[q + 1], ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1), e = Math.hypot(x - ax - ux * t, z - az - uz * t); if (e < b) { b = e; y = ah + (bh - ah) * t; } } if (b < d.w + d.m) { h = (y + (h - y) * smooth(d.w, d.w + d.m, b)) + (d.t ? (noise(x / 4 + 3, z / 4) - .5) * .7 * (1 - smooth(d.w, d.w + d.m, b)) : 0); Dr[j * N + i] = Math.min(Dr[j * N + i], b - d.w); if (d.t) Tw[j * N + i] = 1; } }
    for (const [bx, bz] of M.bramki) { const e = Math.hypot(x - bx, z - bz); if (e < 7 && !(Math.hypot(bx + 14, bz - 6) < 1)) { const c = M.wys(bx, bz, () => .5); if (Math.abs(c - h) < 2.5) h += (c - h) * (1 - smooth(2.5, 7, e)); } }
    for (const [bx, bz, r] of M.bloto) { const e = Math.hypot(x - bx, z - bz); if (e < r && h > M.woda) h -= (noise(x / 3.1, z / 3.1 + 8) * .5 + Math.abs(Math.sin((x + z) * .9)) * .16) * smooth(r, r * .6, e); } // koleiny i dziury w błocie
    H[j * N + i] = h;
  }
  const wys = (x, z) => { const u = clamp((x + G) / S, 0, N - 1.001), v = clamp((z + G) / S, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, a = j * N + i, hj = H[a + 1], hl = H[a + N]; if (f + g < 1) { const h = H[a]; return h + (hj - h) * f + (hl - h) * g; } const m = H[a + N + 1]; return m + (hl - m) * (1 - f) + (hj - m) * (1 - g); };
  // kamienie: kopuły o promieniu r i wysokości h; koło wjeżdża na nie naprawdę
  const R = rng(4021), K = [], hash = new Map(), C = 4; for (const [k, r, s, n, mx] of M.glazy) { const [cx, cz] = bieg(k, r); for (let q = 0; q < n; q++) { const a = R() * 6.283, d = Math.sqrt(R()) * s, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, w = .45 + R() * R() * 1.1, h = Math.min(mx, w * (.42 + R() * .34)); if (M.bramki.some(b => Math.hypot(b[0] - x, b[1] - z) < 2.5) || Math.hypot(M.start[0] - x, M.start[1] - z) < 6 || Math.hypot(wys(x + 1.2, z) - wys(x - 1.2, z), wys(x, z + 1.2) - wys(x, z - 1.2)) > 1.9) continue; const o = { x, z, r: w, h, o: R() * 6.283 }; K.push(o); for (let i = Math.floor((x - w) / C); i <= Math.floor((x + w) / C); i++) for (let j = Math.floor((z - w) / C); j <= Math.floor((z + w) / C); j++) { const e = i * 1000 + j; (hash.get(e) || hash.set(e, []).get(e)).push(o); } } }
  const kam = (x, z) => { const l = hash.get(Math.floor(x / C) * 1000 + Math.floor(z / C)); let b = 0; if (l) for (const o of l) { const d = ((x - o.x) ** 2 + (z - o.z) ** 2) / (o.r * o.r); if (d < 1) b = Math.max(b, o.h * (1 - d)); } return b; };
  const droga = (x, z) => { const i = Math.round((x + G) / S), j = Math.round((z + G) / S), a = clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1); return Tw[a] ? 99 : Dr[a]; };
  // 0 ubity szuter na rampach, 6 błoto, 7 woda, 10 kamienisty grunt, 11 luźny żwir, 12 ziemia na górze
  const surf = (x, z, h) => { if (h < M.woda - .06) return 7; for (const [a, b, r] of M.bloto) if (Math.hypot(x - a, z - b) < r * (.72 + .56 * noise(x / 7 + 70, z / 7))) return 6; for (const [a, b, r] of M.zwir) if (Math.hypot(x - a, z - b) < r * (.75 + .5 * noise(x / 6 + 20, z / 6 + 9))) return 11; if (droga(x, z) < 1.5) return 0; return Math.hypot(x, z) > 158 && noise(x / 14, z / 14 + 30) > .35 ? 12 : 10; };
  const O = { id, S, N, G, H, R: M.R, woda: M.woda, limit: M.limit, medal: M.medal, wys, kam, surf, droga, kamienie: K, bramki: M.bramki.map(([x, z, n]) => ({ x, z, n, y: wys(x, z) })), start: M.start, drogi };
  O.h = (x, z) => wys(x, z) + kam(x, z);
  O.nach = (x, z) => { const e = 1.1; return [(wys(x + e, z) - wys(x - e, z)) / (2 * e), (wys(x, z + e) - wys(x, z - e)) / (2 * e)]; };
  return O;
}
root.Teren = { build, MAPY, bieg };
})(typeof window === 'undefined' ? globalThis : window);
