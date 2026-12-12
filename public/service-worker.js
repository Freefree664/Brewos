const CACHE_PREFIX = 'rivantoq-shell-'
const CACHE_NAME = CACHE_PREFIX + 'v2'
const APP_SHELL = [
  new URL('./', self.location.href).toString(),
  new URL('./index.html', self.location.href).toString(),
  new URL('./manifest.webmanifest', self.location.href).toString(),
  new URL('./rivantoq-mark.svg', self.location.href).toString(),
]
const INDEX_URL = new URL('./index.html', self.location.href).toString()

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

// Web Push messages are displayed only after a trusted server has sent them.
self.addEventListener('push', event => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : 'There is an update in Rivantoq.' }
  }
  const title = typeof payload.title === 'string' ? payload.title.slice(0, 80) : 'Rivantoq update'
  const body = typeof payload.body === 'string' ? payload.body.slice(0, 240) : 'Open Rivantoq to view the latest update.'
  let target = new URL('./', self.registration.scope)
  if (typeof payload.url === 'string') {
    try {
      const candidate = new URL(payload.url, self.registration.scope)
      if (candidate.origin === self.location.origin) target = candidate
    } catch {
      // Ignore malformed destinations.
    }
  }
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: new URL('./rivantoq-mark.svg', self.registration.scope).toString(),
    badge: new URL('./rivantoq-mark.svg', self.registration.scope).toString(),
    tag: typeof payload.tag === 'string' ? payload.tag.slice(0, 80) : 'rivantoq-update',
    data: { url: target.toString() },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const raw = event.notification.data && event.notification.data.url
  let target = new URL('./', self.registration.scope)
  try {
    const candidate = new URL(typeof raw === 'string' ? raw : './', self.registration.scope)
    if (candidate.origin === self.location.origin) target = candidate
  } catch {
    // Keep the safe app-home destination.
  }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue
      await client.navigate(target.toString())
      return client.focus()
    }
    return self.clients.openWindow(target.toString())
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // Keep authentication, database APIs and third-party services network-only.
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME)
          await cache.put(INDEX_URL, response.clone())
        }
        return response
      } catch {
        const cache = await caches.open(CACHE_NAME)
        return (await cache.match(INDEX_URL)) ||
          new Response('Rivantoq is offline. Reconnect to load the app.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
      }
    })())
    return
  }

  if (['script', 'style', 'worker', 'font', 'image'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME)
      try {
        const response = await fetch(request)
        if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
        return response
      } catch {
        return (await cache.match(request)) ||
          new Response('', { status: 503, statusText: 'Offline asset unavailable' })
      }
    })())
  }
})
