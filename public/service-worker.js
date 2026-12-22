const CACHE_PREFIX = 'science-x-shell-'
const CACHE_NAME = `${CACHE_PREFIX}v1`
const APP_SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/offline.html']

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME)
  await cache.addAll(APP_SHELL)
  const response = await fetch('/')
  if (!response.ok) throw new Error(`Could not cache the app shell (${response.status}).`)
  const html = await response.clone().text()
  await cache.put('/', response)
  const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
    .map(match => match[1])
    .filter(path => path.startsWith('/assets/') && /\.(?:css|js|mjs)$/.test(path))
  await Promise.all([...new Set(assets)].map(path => cache.add(path)))
}

self.addEventListener('install', event => {
  event.waitUntil(
    precacheAppShell()
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.toLowerCase().endsWith('.pdf') ||
    request.headers.has('range')
  ) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async response => {
          if (response.ok && url.pathname === '/') {
            await caches.open(CACHE_NAME).then(cache => cache.put('/', response.clone()))
          }
          return response
        })
        .catch(async () => (await caches.match('/')) || caches.match('/offline.html'))
    )
    return
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME)
    const cached = await cache.match(request)
    const immutableAsset = url.pathname.startsWith('/assets/')
    if (cached && immutableAsset) return cached

    try {
      const response = await fetch(request)
      const cacheControl = response.headers.get('cache-control') || ''
      if (response.ok && response.type === 'basic' && !/no-store|private/i.test(cacheControl)) {
        await cache.put(request, response.clone())
      }
      return response
    } catch {
      if (cached) return cached
      return new Response('This resource is not available offline.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
  })())
})

self.addEventListener('push', event => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data?.text() || 'New learning material is available.' }
  }

  event.waitUntil(self.registration.showNotification(payload.title || 'New course content', {
    body: payload.body || 'New learning material is available.',
    data: payload.data || {},
    tag: payload.data?.notificationId || 'course-content',
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const data = event.notification.data || {}
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async windows => {
    const app = windows.find(client => new URL(client.url).origin === self.location.origin)
    if (app) {
      await app.focus()
      app.postMessage({ type: 'science-navigate', section: data.section, questionId: data.questionId })
      return
    }
    const destination = new URL('/', self.location.origin)
    if (data.section === 'community') destination.searchParams.set('open', 'community')
    return self.clients.openWindow(destination.toString())
  }))
})
