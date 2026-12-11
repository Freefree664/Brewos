const CACHE_PREFIX = 'rivantoq-shell-'
const CACHE_NAME = CACHE_PREFIX + 'v1'
const APP_SHELL = [
  new URL('./', self.location.href).toString(),
  new URL('./index.html', self.location.href).toString(),
  new URL('./manifest.webmanifest', self.location.href).toString(),
  new URL('./rivantoq-mark.svg', self.location.href).toString(),
]

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Keep authentication, database APIs and all third-party services network-only.
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME)
        return (await cache.match(new URL('./index.html', self.location.href).toString())) ||
          new Response('Rivantoq is offline. Reconnect to load the app.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
      })
    )
    return
  }

  if (['script', 'style', 'worker', 'font', 'image'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      const cached = await cache.match(request)
      if (cached) return cached
      try {
        const response = await fetch(request)
        if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
        return response
      } catch {
        return new Response('', { status: 503, statusText: 'Offline asset unavailable' })
      }
    })())
  }
})
