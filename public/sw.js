// Opens the app without a connection. Data always comes fresh from the network.
const CACHE = 'hausmate-1'
const MAX_FILES = 40

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name)
    await self.clients.claim()
  })())
})

async function save(request, response) {
  const cache = await caches.open(CACHE)
  await cache.put(request, response)
  const files = await cache.keys()
  for (const old of files.slice(0, Math.max(0, files.length - MAX_FILES))) await cache.delete(old)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return

  // Pages: the newest version if there is a connection. All of them are the same file.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request)
        if (response.ok) event.waitUntil(save('/', response.clone()))
        return response
      } catch {
        return (await caches.match('/')) ?? Response.error()
      }
    })())
    return
  }

  // Built files have a hash in their name, so a saved copy is never out of date.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const saved = await caches.match(request)
      if (saved) return saved
      const response = await fetch(request)
      if (response.ok) event.waitUntil(save(request, response.clone()))
      return response
    })())
  }
})
