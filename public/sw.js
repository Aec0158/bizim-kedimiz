const CACHE = 'bizim-kedimiz-v7'
const htmlHelpers = new Map([
  ['/__/auth/handler', '/__/auth/handler.html'],
  ['/__/auth/iframe', '/__/auth/iframe.html'],
  ['/__/auth/links', '/__/auth/links.html'],
])
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const shell = ['/', '/index.html', '/manifest.webmanifest', '/cat-icon.svg', '/pwa-192.png', '/pwa-512.png', '/apple-touch-icon.png']
    await cache.addAll(shell)
    const html = await (await cache.match('/index.html')).text()
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(match => match[1])
    await cache.addAll(assets)
  })())
  self.skipWaiting()
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))))
  self.clients.claim()
})
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const requestUrl = new URL(request.url)
  if (requestUrl.pathname.startsWith('/__/') || requestUrl.pathname.startsWith('/api/')) {
    const helper = htmlHelpers.get(requestUrl.pathname)
    if (helper) requestUrl.pathname = helper
    event.respondWith(fetch(requestUrl, { credentials: 'same-origin', cache: 'no-store' }))
    return
  }
  if (requestUrl.search || !(requestUrl.pathname === '/' || requestUrl.pathname === '/index.html' || requestUrl.pathname.startsWith('/assets/') || ['/manifest.webmanifest', '/cat-icon.svg', '/pwa-192.png', '/pwa-512.png', '/apple-touch-icon.png'].includes(requestUrl.pathname))) return
  const helperPath = htmlHelpers.get(requestUrl.pathname)
  if (helperPath) {
    requestUrl.pathname = helperPath
    event.respondWith(fetch(requestUrl, { credentials: 'same-origin' }))
    return
  }
  const networkResponse = fetch(request)
  event.waitUntil(networkResponse.then(response => {
    if (response.ok) return caches.open(CACHE).then(cache => cache.put(request, response.clone()))
  }).catch(() => {}))
  event.respondWith(networkResponse.catch(async () => {
    const cached = await caches.match(request, { ignoreVary: true })
    if (cached) return cached
    return request.mode === 'navigate' ? caches.match('/index.html') : Response.error()
  }))
})

self.addEventListener('push', event => {
 let payload
 try { payload=event.data?.json()?.data } catch { return }
 if(!payload || !/^[A-Z0-9]{6,10}$/.test(payload.room||''))return
 event.waitUntil(self.registration.showNotification(String(payload.title||'Bizim Kedimiz').slice(0,80),{body:String(payload.body||'').slice(0,160),icon:'/pwa-192.png',tag:`pet-${payload.room}`,data:{room:payload.room}}))
})
self.addEventListener('notificationclick',event=>{event.notification.close();const room=event.notification.data?.room;if(!/^[A-Z0-9]{6,10}$/.test(room||''))return;event.waitUntil(clients.openWindow(`${self.location.origin}/?room=${room}`))})
