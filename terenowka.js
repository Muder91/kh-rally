// Modele terenówek z brył (przód w stronę +Z, y = 0 to oś kół). Ten sam interfejs co Cars3D.build.
window.Terenowka = (function () {
'use strict';
let V; const C = c => new V.Color(c);
function polacz(l) { const p = [], n = []; for (let g of l) { if (g.index) g = g.toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } const o = new V.BufferGeometry(); o.setAttribute('position', new V.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new V.Float32BufferAttribute(n, 3)); return o; }
// kształt boczny [z, y] rozciągnięty na szerokość w, ze ściętą krawędzią
function bok(pt, w, f = .02, x = 0, luki) { const s = new V.Shape(); pt.forEach(([z, y], i) => i ? s.lineTo(z, y) : s.moveTo(z, y)); if (luki) for (const [z, y, r] of luki) { const h = new V.Path(); h.absarc(z, y, r, 0, 6.2832, true); s.holes.push(h); } const g = new V.ExtrudeGeometry(s, { depth: w - 2 * f, bevelEnabled: true, bevelSize: f, bevelThickness: f, bevelSegments: 2, curveSegments: 14 }); g.translate(0, 0, -w / 2 + f); g.rotateY(-Math.PI / 2); g.translate(x, 0, 0); return g; }
const pud = (w, h, d, x, y, z, f = .012) => { const a = h / 2 - f, b = d / 2 - f; return bok([[-b, -a], [b, -a], [b, a], [-b, a]], w, f, 0).translate(x, y, z); };
const wal = (r, l, x, y, z, os = 'x', n = 16) => { const g = new V.CylinderGeometry(r, r, l, n); if (os === 'x') g.rotateZ(Math.PI / 2); if (os === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };
const rura = (a, b, r) => { const p = new V.Vector3(...a), q = new V.Vector3(...b), g = new V.CylinderGeometry(r, r, p.distanceTo(q), 8); g.applyQuaternion(new V.Quaternion().setFromUnitVectors(new V.Vector3(0, 1, 0), q.clone().sub(p).normalize())); return g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
const lustro = g => { const h = (g.index ? g.toNonIndexed() : g.clone()).scale(-1, 1, 1), p = h.attributes.position, n = h.attributes.normal; for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) { const t = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, ...t); } return h; };
const para = l => [...l, ...l.map(lustro)];

function kolo(R, W) { // opona MT z klockami i felga z ośmioma otworami
  const op = [], pr = [[-W / 2 + .015, R * .56], [-W / 2, R * .7], [-W / 2 + .012, R * .9], [-W / 2 + .05, R * .965], [W / 2 - .05, R * .965], [W / 2 - .012, R * .9], [W / 2, R * .7], [W / 2 - .015, R * .56]].map(([x, r]) => new V.Vector2(r, x)); op.push(new V.LatheGeometry(pr, 40).rotateZ(Math.PI / 2));
  for (let i = 0; i < 22; i++) for (const [x, w, o, k] of [[-W * .4, W * .27, 0, .06], [W * .4, W * .27, .5, .06], [-W * .12, W * .2, .5, .075], [W * .13, W * .2, 0, .075]]) { const g = new V.BoxGeometry(w, .032, k + (i % 2) * .012); g.rotateY((x > 0 ? -1 : 1) * .22); g.translate(x, R * .985, 0); op.push(g.rotateX((i + o) / 22 * 6.2832)); }
  const fe = [], r = R * .57, x0 = W * .3; fe.push(new V.CylinderGeometry(r, r, W * .9, 32, 1, true).rotateZ(Math.PI / 2), new V.TorusGeometry(r * .985, .014, 6, 36).rotateY(Math.PI / 2).translate(W * .46, 0, 0), wal(r * .34, .05, x0 + .03, 0, 0, 'x', 20)); for (let i = 0; i < 8; i++) fe.push(bok([[-.032, r * .25], [.032, r * .25], [.055, r * .97], [-.055, r * .97]], .035, .008, x0 + .02).rotateX(i / 8 * 6.2832)); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; fe.push(wal(.011, .03, x0 + .07, Math.sin(a) * r * .2, Math.cos(a) * r * .2, 'x', 6)); }
  return { op: polacz(op), fe: polacz(fe), ta: polacz([wal(r * .8, .02, 0, 0, 0, 'x', 28)]) };
}

function mesa(o) {
  const L = [], bl = [], me = [], sz = [], la = [], ty = [], cz = [], po = [], wn = [], RW = .41, tw = .8, A = 1.2, B = 1.24;
  // wanna nadwozia z wykrojem na tylne koło
  { const p = [[-1.72, .16], [-1.66, .1]], r = .53; for (let i = 0; i <= 10; i++) { const a = Math.PI - .18 + (.36 - Math.PI) * i / 10; p.push([-B + Math.cos(a) * r, Math.max(.1, .06 + Math.sin(a) * r * .98)]); } p.push([.5, .1], [.66, .26], [.66, .8], [-1.72, .8]); L.push(bok(p, 1.44, .025)); }
  // maska z przetłoczeniem i ściana przednia
  L.push(bok([[.64, .4], [1.5, .4], [1.53, .74], [1.47, .8], [.64, .86]], 1.14, .035), bok([[.72, .85], [1.36, .81], [1.32, .845], [.76, .89]], .5, .014), bok([[1.49, .3], [1.62, .32], [1.61, .74], [1.55, .8], [1.49, .8]], 1.24, .03));
  // błotniki: płaskie, kanciaste
  const bf = [[.6, .3], [.72, .54], [.84, .61], [1.52, .61], [1.7, .5], [1.72, .42], [1.66, .42], [1.49, .55], [.88, .55], [.78, .48], [.68, .3]], bt = [[-1.84, .36], [-1.74, .53], [-1.6, .615], [-.9, .615], [-.76, .53], [-.66, .3], [-.72, .28], [-.82, .47], [-.93, .55], [-1.57, .55], [-1.69, .47], [-1.78, .34]];
  bl.push(...para([bok(bf, .4, .018, .73), bok(bt, .24, .018, .82)])); L.push(...para([bok([[.66, .4], [1.5, .4], [1.5, .56], [.66, .56]], .06, .01, .56)]));
  // drzwi, zawiasy, klamki, progi z rur
  L.push(...para([bok([[-.55, .2], [.5, .2], [.5, .8], [-.55, .8]], .03, .01, .725)])); sz.push(...para([bok([[-.58, .16], [-.56, .16], [-.56, .81], [-.58, .81]], .02, .004, .718), bok([[.52, .16], [.54, .16], [.54, .81], [.52, .81]], .02, .004, .718), pud(.03, .035, .16, .748, .66, -.4), pud(.03, .05, .1, .745, .3, .5), pud(.03, .05, .1, .745, .62, .5)]));
  bl.push(...para([wal(.04, 1.26, .8, .06, -.02, 'z', 10), rura([.8, .06, .4], [.62, .1, .4], .028), rura([.8, .06, -.45], [.62, .1, -.45], .028)]));
  // szyba przednia, słupki, dach
  const sl = (z0, y0, z1, y1, x, r) => rura([x, y0, z0], [x * .955, y1, z1], r); L.push(...para([sl(.62, .8, .36, 1.4, .67, .035)]), rura([-.64, 1.4, .36], [.64, 1.4, .36], .035), pud(1.36, .05, .1, 0, .82, .62));
  bl.push(...para([sl(-.56, .8, -.58, 1.4, .69, .04), sl(-1.66, .8, -1.6, 1.4, .69, .045), pud(.05, .06, 2.0, .655, 1.4, -.62)])); L.push(bok([[-1.72, 1.4], [.4, 1.4], [.36, 1.46], [-1.66, 1.475]], 1.4, .022));
  wn.push(bok([[-1.62, .8], [.56, .8], [.32, 1.38], [-1.58, 1.38]], 1.22, .01)); wn.push(rura([-.62, .82, .585], [-.61, 1.38, .345], .004));
  const sk = para([bok([[-.52, .82], [.52, .82], [.32, 1.37], [-.52, 1.37]], .012, .003, .67), bok([[-1.6, .82], [-.6, .82], [-.6, 1.37], [-1.56, 1.37]], .012, .003, .67)]); po.push(...sk); { const g = new V.PlaneGeometry(1.24, .6); g.rotateX(-.41); po.push(g.translate(0, 1.1, .505)); const h = new V.PlaneGeometry(1.2, .5); h.rotateY(Math.PI); po.push(h.translate(0, 1.1, -1.66)); }
  // środek: deska, kierownica, fotele, klatka
  cz.push(pud(1.28, .2, .3, 0, .86, .36, .04), new V.TorusGeometry(.17, .018, 8, 22).rotateX(-.35).translate(.34, .98, .12), ...para([pud(.44, .14, .46, .34, .66, -.2, .04), bok([[-.5, .66], [-.36, .66], [-.44, 1.22], [-.54, 1.22]], .42, .035, .34)]));
  // przód: szczeliny w poprzek, zderzak z wyciągarką, haki
  for (let i = 0; i < 4; i++) sz.push(pud(.62, .04, .03, 0, .44 + i * .078, 1.632 - i * .004, .008)); bl.push(bok([[1.56, .1], [1.86, .16], [1.88, .3], [1.6, .34]], 1.5, .025), ...para([bok([[1.5, .16], [1.78, .2], [1.8, .3], [1.5, .32]], .2, .02, .84)])); me.push(wal(.075, .34, 0, .39, 1.76, 'x', 18), ...para([pud(.07, .14, .18, .22, .39, 1.76), rura([.44, .33, 1.76], [.44, .52, 1.7], .024)]), rura([-.44, .52, 1.7], [.44, .52, 1.7], .024)); ty.push(...[]);
  const hak = para([new V.TorusGeometry(.045, .014, 6, 14).rotateY(Math.PI / 2).translate(.5, .2, 1.89)]);
  // lampy: poziome sześciokąty, listwa na dachu
  la.push(...para([bok([[1.62, .555], [1.652, .555], [1.65, .69], [1.62, .69]], .17, .006, .47), pud(.12, .04, .02, .74, .52, 1.715, .006)])); sz.push(...para([bok([[1.6, .5], [1.643, .5], [1.638, .74], [1.6, .74]], .25, .01, .47)])); la.push(pud(.94, .055, .02, 0, 1.6, .375, .006)); bl.push(pud(1.0, .085, .07, 0, 1.6, .335, .015));
  // bagażnik dachowy, skrzynia, kanister, wlot powietrza
  bl.push(...para([rura([.62, 1.6, .2], [.62, 1.6, -1.6], .018), rura([.62, 1.48, .1], [.62, 1.6, .1], .016), rura([.62, 1.48, -.75], [.62, 1.6, -.75], .016), rura([.62, 1.48, -1.55], [.62, 1.6, -1.55], .016)]), ...[.2, -.25, -.7, -1.15, -1.6].map(z => rura([-.62, 1.585, z], [.62, 1.585, z], .014))); me.push(pud(.62, .2, .44, -.2, 1.7, -1.1, .025)); const kan = [pud(.17, .3, .34, .36, 1.75, -1.1, .03)];
  bl.push(rura([-.6, .74, .95], [-.7, .84, .62], .035), rura([-.7, .84, .62], [-.735, 1.52, .33], .035), pud(.1, .11, .12, -.735, 1.56, .35, .02)); bl.push(...para([rura([.74, .86, .5], [.9, .92, .52], .012), pud(.16, .2, .05, .93, .98, .52, .02)]));
  // tył: koło zapasowe, zderzak, lampy, kanister
  bl.push(bok([[-1.94, .14], [-1.7, .12], [-1.7, .3], [-1.94, .3]], 1.5, .02)); const tl = para([pud(.09, .24, .03, .64, .62, -1.745, .01)]);
  // nadkola od środka, żeby nie było prześwitu
  cz.push(...para([pud(.3, .5, 1.1, .56, .34, A, .02), pud(.32, .5, 1.12, .5, .36, -B, .02)]));
  // spód: ramy, mosty
  cz.push(...para([pud(.09, .1, 3.3, .42, .06, 0, .01)]), pud(.7, .08, 1.0, 0, .08, -.1, .02));
  const wys = { L, bl, me, sz, la, cz, po, wn, tl, hak, kan }; return { wys, RW, tw, A, B, W: .285, zapas: [.02, .74, -1.93] };
}
const MOD = { mesa };
function build(o, Vx) {
  V = Vx; const m = (MOD[o.model] || mesa)(o), S = (c, r, q = 0, x) => new V.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: q }, x)), lak = new V.MeshPhysicalMaterial({ color: o.color || '#c8702a', roughness: .42, metalness: .15, clearcoat: .7, clearcoatRoughness: .22 }), bl = S('#1d1f20', .8), me = S('#70757a', .45, .8), sz = S('#0d0e0f', .7), la = S('#f6f3e8', .2, 0, { emissive: C('#fff3d6'), emissiveIntensity: .5 }), tail = S('#7a100c', .35, 0, { emissive: C('#ff2a18'), emissiveIntensity: .12 }), wn = S('#141618', .95), po = S('#1b2327', .08, .2, { transparent: true, opacity: .55, side: V.DoubleSide, envMapIntensity: 1.3 }), hak = S('#c2301c', .5), kan = S('#59652f', .6), op = S('#191a1a', .95), fe = S('#6f7376', .45, .7), ta = S('#3a3b3c', .6, .5);
  const car = new V.Group(), dod = (l, mt, cien = 1) => { if (!l.length) return null; const q = new V.Mesh(polacz(l), mt); q.castShadow = !!cien; q.receiveShadow = true; car.add(q); return q; }, w = m.wys;
  const main = dod(w.L, lak); dod(w.bl, bl); dod(w.me, me); dod(w.sz, sz, 0); dod(w.la, la, 0); dod(w.tl, tail, 0); dod(w.cz, wn, 0); dod(w.hak, hak, 0); dod(w.kan, kan); const gl = dod(w.po, po, 0); gl.renderOrder = 2;
  const K = kolo(m.RW, m.W), obw = () => { const g = new V.Group(), sp = new V.Group(); for (const [ge, mt] of [[K.op, op], [K.fe, fe], [K.ta, ta]]) { const q = new V.Mesh(ge, mt); q.castShadow = true; sp.add(q); } g.add(sp); g.userData.sp = sp; return g; };
  const wheels = [0, 1, 2, 3].map(i => { const g = obw(); if (i % 2) { const f = new V.Group(); f.rotation.y = Math.PI; for (const c of g.userData.sp.children.slice()) f.add(c); g.userData.sp.add(f); } return g; });
  { const z = obw(); z.rotation.y = Math.PI / 2; z.position.set(...m.zapas); z.scale.setScalar(.96); car.add(z); }
  const bt = document.createElement('canvas'); bt.width = bt.height = 64; { const g = bt.getContext('2d'), q = g.createRadialGradient(32, 32, 6, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(.6, 'rgba(0,0,0,.45)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } const btx = new V.CanvasTexture(bt), blob = new V.Mesh(new V.PlaneGeometry(2.5, 4.6).rotateX(-Math.PI / 2), new V.MeshBasicMaterial({ map: btx, transparent: true, depthWrite: false })); blob.renderOrder = 1;
  const br = C('#6b5236'), baz = [[lak, .8], [bl, .55], [op, .6], [fe, .85], [me, .5]].map(([q, k]) => [q, q.color.clone(), k, q.roughness]);
  return { car, blob, wheels, textures: [btx], wbA: m.A, wbB: m.B, tw: m.tw, tail, lamp: la, main, gl, dirt(d) { for (const [q, c, k, r] of baz) { q.color.copy(c).lerp(br, d * k); q.roughness = r + (1 - r) * d * k; } lak.clearcoat = .7 * (1 - d); }, parts() {}, dent() {} };
}
return { build };
})();
