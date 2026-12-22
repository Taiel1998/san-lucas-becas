// Deja la aplicación instalable y abrible sin conexión: importa sobre todo en las visitas a
// domicilio, donde el relevamiento se completa aunque no haya señal. Solo guarda los archivos
// de la propia aplicación; los datos y las llamadas a Supabase nunca pasan por esta caché.
const CACHE = 'slb-v1'
const SIN_VARY = { ignoreVary: true }   // el servidor puede variar por Origin; el archivo es el mismo

self.addEventListener('install', (ev) => { self.skipWaiting(); ev.waitUntil(caches.open(CACHE).then((c) => c.add(new Request('./', { cache: 'reload' })).catch(() => {}))) })
self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('slb-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})

// La primera visita descarga todo antes de que este archivo tome el control: la página avisa qué
// usó y se guarda acá, para que la segunda apertura ya funcione sin señal.
self.addEventListener('message', (ev) => {
  if (ev.data?.tipo !== 'guardar') return
  ev.waitUntil(caches.open(CACHE).then((c) => Promise.all(ev.data.urls.map((u) => c.match(u, SIN_VARY).then((ya) => ya ?? c.add(u).catch(() => {}))))))
})

self.addEventListener('fetch', (ev) => {
  const req = ev.request, url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return
  const guardar = (res) => { if (res.ok && res.status === 200) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)) } return res }
  if (req.mode === 'navigate') {
    // la página: primero la red, para recibir versiones nuevas; sin señal, la última guardada
    ev.respondWith(fetch(req).then(guardar).catch(() => caches.match(req, SIN_VARY).then((r) => r ?? caches.match('./', SIN_VARY))))
  } else if (url.pathname.includes('/assets/')) {
    // archivos con huella en el nombre: no cambian nunca, van directo de la caché
    ev.respondWith(caches.match(req, SIN_VARY).then((r) => r ?? fetch(req).then(guardar)))
  } else {
    ev.respondWith(fetch(req).then(guardar).catch(() => caches.match(req, SIN_VARY)))
  }
})
