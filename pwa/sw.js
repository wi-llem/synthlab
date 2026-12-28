// Service worker: makes the app installable and lets it start offline.
// The build (pwa/plugin.ts) prepends `VERSION` and `FILES`.
/* global VERSION, FILES */

// Every site on a github.io domain shares one cache storage, so the name
// carries the scope, and only this app's own caches are ever deleted.
const PREFIX = `synthlab:${self.registration.scope}:`
const CACHE = PREFIX + VERSION
const PAGE = new URL('./index.html', self.location.href).href
/** How long a weak connection may hold up the launch before the saved page is used. */
const PAGE_TIMEOUT_MS = 3000

self.addEventListener('install', (event) => {
  // 'reload' skips the HTTP cache, which could still hold the previous deploy's page.
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }))
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)))
})

// No skipWaiting: an open page keeps the files it was started with. A new
// version's cache takes over once every window of the app has been closed.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))),
  )
})

async function page(request) {
  // Network first, so a new deploy shows up on the next launch.
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) })
    if (response.ok) return response
  } catch {
    // Offline or too slow: use the saved page.
  }
  const cache = await caches.open(CACHE)
  return (await cache.match(PAGE)) ?? fetch(request)
}

async function asset(request) {
  const cache = await caches.open(CACHE)
  return (await cache.match(request)) ?? fetch(request)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request))
})
