/* Inkgrain v2.3 · © 2026 Samuel Alejandro Aguilar Martínez. Todos los derechos reservados.
   Service worker: guarda los archivos de la app para que abra sin internet.
   Solo atiende peticiones del mismo origen; no descarga ni ejecuta nada externo. */
const CACHE = 'inkgrain-v8';
const FILES = ['./', './index.html', './boot.js', './lang.js', './app.js', './manifest.webmanifest',
  './icons/inkgrain.svg', './icons/icon-32.png', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './icons/maskable-512.png', './icons/sc-nuevo.png', './icons/sc-acuarela.png'];

// La librería (unos 10 MB) se guarda después de la app, sin frenar la instalación:
// así personas, vegetación, cielos y materiales también funcionan sin internet.
async function cacheLibrary(c) {
  try {
    const r = await fetch('./lib/index.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.clone().json(); await c.put('./lib/index.json', r);
    const names = ['thumbs', ...(j.packs || [])].map(String).filter(n => /^[a-z]{2,12}$/.test(n));
    for (const n of names) {
      const u = './lib/' + n + '.pack';
      try { const q = await fetch(u, { cache: 'no-cache' }); if (q.ok) await c.put(u, q); } catch (e) { }
    }
  } catch (e) { }
}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
  caches.open(CACHE).then(cacheLibrary);
});
// Primero la red (para recibir actualizaciones); sin internet, la copia guardada.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
