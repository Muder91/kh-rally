// Wersja na ekran główny telefonu: gra działa też bez internetu.
// Kod gry idzie najpierw z sieci (nowa wersja sama się pojawia), a gdy sieci brak lub jest wolna, z pamięci. Muzyka, modele i biblioteka 3D najpierw z pamięci.
const NAZWA = 'kh-rally-1', TRZY = 'https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.min.js';
const KOD = ['./', 'fonty.css', 'teren.js', 'sim.js', 'data.js', 'trasy.js', 'livery.js', 'szkody.js', 'cars3d.js', 'terenowka.js', 'structures.js', 'scene.js', 'sound.js', 'game.js', 'career.js', 'manifest.webmanifest'];
const DUZE = [TRZY, 'audio/pilot.mp3', 'audio/menu.mp3', 'audio/odcinek.mp3', 'auta/tora.bin', 'auta/strix.bin', 'auta/baram.bin', 'auta/hayate.bin'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAZWA).then(async c => { await c.addAll(KOD); await Promise.all(DUZE.map(u => c.add(u).catch(() => {}))); })); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kh-rally-') && n !== NAZWA).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin && r.url !== TRZY) return;
  const siec = () => fetch(r, u.origin === location.origin ? { cache: 'no-cache' } : undefined).then(o => { if (o.ok && o.status === 200) { const k = o.clone(); e.waitUntil(caches.open(NAZWA).then(c => c.put(r, k))); } return o; });
  if (r.url === TRZY || /\.(mp3|bin|png)$/.test(u.pathname)) { e.respondWith(caches.match(r).then(m => m || siec())); return; }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(m => m ? Promise.race([siec(), new Promise(ok => setTimeout(ok, 3500, m))]).catch(() => m) : siec()));
});
