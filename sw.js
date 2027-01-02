// Wersja na ekran główny telefonu: gra działa też bez internetu.
// Każda wersja gry ma własny schowek, a pliki kodu numer wersji w adresie (?v=...), więc stare i nowe pliki nigdy się nie mieszają.
// WERSJA wpisuje tools/strona.sh. Muzyka, modele i biblioteka 3D są we wspólnym schowku i nie pobierają się od nowa.
const WERSJA = '2701021336', KODY = 'kh-rally-' + WERSJA, STALE = 'kh-stale-1', TRZY = 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.min.js', q = u => WERSJA === 'dev' ? u : u + '?v=' + WERSJA;
const KOD = ['fonty.css', 'teren.js', 'proby.js', 'sim.js', 'data.js', 'trasy.js', 'livery.js', 'szkody.js', 'uprosc.js', 'nadwozia.js', 'cars3d.js', 'terenowka.js', 'structures.js', 'scene.js', 'sound.js', 'game.js', 'career.js'];
const DUZE = [TRZY, 'audio/pilot.mp3', 'audio/menu.mp3', 'audio/odcinek.mp3', 'auta/tora-5.bin', 'auta/strix-5.bin', 'auta/baram-5.bin', 'auta/hayate-5.bin'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil((async () => {
  const c = await caches.open(KODY); await c.addAll(['./', 'manifest.webmanifest', ...KOD.map(q)].map(u => new Request(u, { cache: 'reload' })));
  const s = await caches.open(STALE); await Promise.all(DUZE.map(async u => { if (!await s.match(u)) await s.add(u).catch(() => {}); })); })()); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kh-') && n !== KODY && n !== STALE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
const siec = (r, gdzie) => fetch(r).then(o => { if (gdzie && o.ok && o.status === 200) { const k = o.clone(); caches.open(gdzie).then(c => c.put(r, k)).catch(() => {}); } return o; });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin && r.url !== TRZY || u.search.startsWith('?n=')) return;
  if (r.mode === 'navigate') { // strona: najpierw sieć, a gdy jej brak lub jest wolna, ostatnia pełna wersja
    e.respondWith(caches.open(KODY).then(c => c.match('./')).then(m => { const s = fetch(r.url, { cache: 'no-cache' }); return m ? Promise.race([s.then(o => o.ok ? o : m), new Promise(ok => setTimeout(ok, 3500, m.clone()))]).catch(() => m) : s; })); return; }
  e.respondWith(caches.match(r).then(m => m || siec(r, r.url === TRZY || /\.(mp3|bin|png)$/.test(u.pathname) ? STALE : KODY)));
});
