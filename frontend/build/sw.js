// Keeps all files of the page on the device. A new version starts only when no page is open any more, so nobody loses work.
const NAME = 'blackout-__VERSION__'
const FILES = ['__FILES__']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(NAME).then((cache) => cache.addAll(FILES.map((f) =>
    // Files with a fingerprint in their name never change. All others are asked for again.
    new Request(f === 'index.html' ? './' : f, { cache: f.startsWith('assets/') ? 'default' : 'no-cache' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('blackout-') && n !== NAME).map((n) => caches.delete(n)))))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname } = new URL(request.url)
  if (request.method !== 'GET' || origin !== self.location.origin || pathname.startsWith('/api/')) return
  const wanted = request.mode === 'navigate' ? './' : request
  event.respondWith(caches.open(NAME).then((cache) => cache.match(wanted, { ignoreSearch: true, ignoreVary: true })).then((kept) => kept ?? fetch(request)))
})
