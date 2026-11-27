const RELEASE = 'startup-rooms-v9'
const APP_ENTRY = '/index.html'
const PRELOAD = []
const GODOT_PRELOAD = []
const APP_CACHE_PREFIX = 'bizim-kedimiz-'
const CACHE = APP_CACHE_PREFIX + RELEASE
const GODOT_CACHE = 'bizim-godot-immutable-v1'
const APP_PAGE = /^\/(?:index\.html|app-[a-zA-Z0-9-]+\.html)?$/
const SHELL = ['/brand/misket.png', '/manifest.webmanifest', '/cat-icon.svg', '/pwa-192.png', '/pwa-512.png', '/apple-touch-icon.png']
const htmlHelpers = new Map([
  ['/__/auth/handler', '/__/auth/handler.html'],
  ['/__/auth/iframe', '/__/auth/iframe.html'],
  ['/__/auth/links', '/__/auth/links.html'],
])
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const response = await fetch(APP_ENTRY, { cache: 'no-store' })
    if (!response.ok) throw new Error('Uygulama güncellemesi indirilemedi')
    const html = await response.clone().text()
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(match => match[1])
    if (PRELOAD.length && !assets.some(asset => asset.endsWith('.js') && PRELOAD.includes(asset))) {
      throw new Error('Uygulama sürümü değişti')
    }
    await cache.addAll([...new Set([...SHELL, ...assets, ...PRELOAD])])
    // A first visit already downloads the home. For an update, stage the changed 3D files too.
    if (self.registration.active) await stageHome()
    await cache.put(APP_ENTRY, response)
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const openEntries = new Set()
    for (const client of clients) {
      const url = new URL(client.url)
      if (url.origin === self.location.origin && url.pathname.startsWith('/app-') && APP_PAGE.test(url.pathname)) {
        openEntries.add(url.pathname)
      }
    }
    // Preserve the previous build for tabs still at / and any older build with a running game.
    const previous = (await caches.keys()).filter(key => key.startsWith(APP_CACHE_PREFIX) && key !== CACHE)
    await Promise.all(previous.slice(0, -1).map(async key => {
      const cache = await caches.open(key)
      for (const entry of openEntries) if (await cache.match(entry)) return
      await caches.delete(key)
    }))
    await self.clients.claim()
  })())
})

function checkRelease() {
  return self.registration.update().catch(() => {})
}

self.addEventListener('periodicsync', event => {
  if (event.tag === 'app-release') event.waitUntil(checkRelease())
})

self.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_GAME_FILES' || !event.source?.url || !event.ports[0]) return
  const source = new URL(event.source.url)
  if (source.origin !== self.location.origin || source.pathname !== '/game-sync.html') return
  const reply = event.ports[0]
  event.waitUntil(stageHome().then(
    () => reply.postMessage({ ready: true }),
    () => reply.postMessage({ ready: false })
  ))
})

async function stageHome() {
  await Promise.all(GODOT_PRELOAD.map(path => godotFile(path, { cache: 'force-cache', priority: 'low' })))
  const cache = await caches.open(GODOT_CACHE)
  const files = await Promise.all(GODOT_PRELOAD.map(path => cache.match(path, { ignoreVary: true })))
  if (files.some(file => !file)) throw new Error('3B ev güncellemesi tamamlanamadı')
}

async function godotFile(request, options) {
  const cache = await caches.open(GODOT_CACHE)
  const saved = await cache.match(request, { ignoreVary: true })
  if (saved) return saved
  const response = await fetch(request, options)
  const path = typeof request === 'string' ? request : new URL(request.url).pathname
  if (response.ok && (path.endsWith('.html') || !response.headers.get('content-type')?.includes('text/html'))) {
    try { await cache.put(request, response.clone()) } catch { /* The renderer can use the network response. */ }
  }
  return response
}

async function openApp(url) {
  // A new launch can pick up a release even when the browser did not run a background check.
  // Installed files cover offline launches and keep a slow connection from holding up startup.
  url.pathname = '/'
  const cache = await caches.open(CACHE)
  const saved = await cache.match(APP_ENTRY) || await cache.match('/index.html')
  const controller = new AbortController()
  const timer = saved && setTimeout(() => controller.abort(), 1000)
  try {
    const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) return response
    return saved || response
  } catch {
    return saved || Response.error()
  } finally {
    if (timer) clearTimeout(timer)
  }
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const requestUrl = new URL(request.url)
  if(requestUrl.pathname.startsWith('/godot/')){
    if(/^\/godot\/(?:engine|home|launcher)-[a-f0-9]{16}\.(?:html|js|wasm|pck|audio\.worklet\.js|audio\.position\.worklet\.js)$/.test(requestUrl.pathname)){
      event.respondWith(godotFile(request).catch(()=>Response.error()))
      return
    }
    event.respondWith(fetch(request,{cache:'no-cache'}).then(response=>{if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)))}return response}).catch(()=>caches.match(request).then(value=>value||Response.error())))
    return
  }
  if (requestUrl.pathname.startsWith('/__/') || requestUrl.pathname.startsWith('/api/')) {
    const helper = htmlHelpers.get(requestUrl.pathname)
    if (helper) requestUrl.pathname = helper
    event.respondWith(fetch(requestUrl, { credentials: 'same-origin', cache: 'no-store' }))
    return
  }
  if (APP_PAGE.test(requestUrl.pathname) && (request.mode === 'navigate' || !requestUrl.search)) {
    event.respondWith(openApp(requestUrl))
    return
  }
  if (requestUrl.search || !(requestUrl.pathname.startsWith('/assets/') || requestUrl.pathname.startsWith('/fonts/') || requestUrl.pathname.startsWith('/catalog/') || requestUrl.pathname.startsWith('/catalog-illustrated/') || requestUrl.pathname.startsWith('/models/games/') || requestUrl.pathname.startsWith('/art/') || SHELL.includes(requestUrl.pathname))) return
  const artwork=requestUrl.pathname.startsWith('/art/')||requestUrl.pathname.startsWith('/catalog/')||requestUrl.pathname.startsWith('/catalog-illustrated/') || requestUrl.pathname.startsWith('/models/games/')
  if(artwork){event.respondWith((async()=>{const cache=await caches.open(CACHE),cached=await cache.match(request);if(cached)return cached;const response=await fetch(request);if(response.ok){await cache.put(request,response.clone());const keys=(await cache.keys()).filter(r=>new URL(r.url).pathname.startsWith('/art/'));while(keys.length>16)await cache.delete(keys.shift())}return response})().catch(()=>Response.error()));return}
  // Code and local fonts are precached in this build-scoped cache. A new
  // release refreshes both; reopening must not redownload the preloaded font.
  if(requestUrl.pathname.startsWith('/assets/')||requestUrl.pathname.startsWith('/fonts/')){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE),cached=await cache.match(request,{ignoreVary:true})
      if(cached)return cached
      if(requestUrl.pathname.startsWith('/assets/')){
        const old=await caches.match(request,{ignoreVary:true})
        if(old)return old
      }
      const response=await fetch(request)
      if(response.ok)try{await cache.put(request,response.clone())}catch{}
      return response
    })().catch(()=>Response.error()))
    return
  }
  const networkResponse = fetch(request)
  event.waitUntil(networkResponse.then(response => {
    if (response.ok) return caches.open(CACHE).then(cache => cache.put(request, response.clone()))
  }).catch(() => {}))
  event.respondWith(networkResponse.catch(async () => {
    const cached = await caches.match(request, { ignoreVary: true })
    return cached || Response.error()
  }))
})

self.addEventListener('push', event => {
 let payload
 try { payload=event.data?.json()?.data } catch { return }
 if(!payload || !/^[A-Z0-9]{6,10}$/.test(payload.room||''))return
 event.waitUntil(Promise.all([
  checkRelease(),
  self.registration.showNotification(String(payload.title||'Bizim Kedimiz').slice(0,80),{body:String(payload.body||'').slice(0,160),icon:'/pwa-192.png',tag:`pet-${payload.room}`,data:{room:payload.room}}),
 ]))
})
self.addEventListener('notificationclick',event=>{event.notification.close();const room=event.notification.data?.room;if(!/^[A-Z0-9]{6,10}$/.test(room||''))return;event.waitUntil(clients.openWindow(`${self.location.origin}/?room=${room}`))})
