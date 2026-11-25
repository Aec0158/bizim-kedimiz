const RELEASE = 'startup-rooms-v9'
const APP_ENTRY = '/index.html'
const PRELOAD = []
const CACHE = `bizim-kedimiz-${RELEASE}`
const GODOT_CACHE = 'bizim-godot-immutable-v1'
const htmlHelpers = new Map([
  ['/__/auth/handler', '/__/auth/handler.html'],
  ['/__/auth/iframe', '/__/auth/iframe.html'],
  ['/__/auth/links', '/__/auth/links.html'],
])
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const shell = [ '/brand/misket.png', '/manifest.webmanifest', '/cat-icon.svg', '/pwa-192.png', '/pwa-512.png', '/apple-touch-icon.png']
    await cache.addAll(shell)
    const response = await fetch(APP_ENTRY, { cache: 'no-store' })
    if (!response.ok) throw new Error('Uygulama güncellemesi indirilemedi')
    await cache.put(APP_ENTRY, response.clone())
    await cache.put('/index.html', response.clone())
    await cache.put('/', response.clone())
    const html = await response.text()
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map(match => match[1])
    await cache.addAll([...new Set([...assets,...PRELOAD])])
  })())
  self.skipWaiting()
})
const updateAcknowledgements = new Set()
self.addEventListener('message', event => {
 // A tab that asks for the release (on load / controllerchange) already speaks the update protocol,
 // so it counts as acknowledged too: it must never be force-navigated while someone is typing.
 if((event.data?.type==='APP_UPDATE_ACK'||event.data?.type==='GET_APP_RELEASE')&&event.source?.id)updateAcknowledgements.add(event.source.id)
 if(event.data?.type==='GET_APP_RELEASE')event.source?.postMessage({type:'APP_UPDATE_READY',entry:APP_ENTRY,release:RELEASE})
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Only tabs an older worker controlled are upgraded. A tab without a worker (first visit) was just
    // served this release from the network and must never be force-navigated: that would wipe a
    // half-filled login form.
    const previouslyControlled=new Set((await self.clients.matchAll({ type: 'window' })).map(client=>client.id))
    await Promise.all((await caches.keys()).filter(key => key !== CACHE && key !== GODOT_CACHE).map(key => caches.delete(key)))
    await self.clients.claim()
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      if(client.id!==undefined&&!previouslyControlled.has(client.id))continue
      const url = new URL(client.url)
      if (url.origin === self.location.origin && (/^\/(?:index\.html|app-[a-zA-Z0-9-]+\.html)?$/.test(url.pathname)) && url.pathname !== APP_ENTRY) {
        url.pathname = APP_ENTRY
        url.searchParams.set('release', RELEASE)
        client.postMessage?.({type:'APP_UPDATE_READY',entry:APP_ENTRY,release:RELEASE})
        // Modern clients acknowledge and apply when their game/editor is safe.
        // Upgrade older installations that do not yet implement the protocol.
        // Under load the acknowledgement can take longer than a second; wait up to 5 s before treating
        // the tab as an old installation (a forced navigation would wipe a half-filled login form).
        if(client.postMessage)for(let i=0;i<25&&!updateAcknowledgements.has(client.id);i++)await new Promise(resolve=>setTimeout(resolve,200))
        if(!updateAcknowledgements.has(client.id))client.navigate(url.href).catch(() => {})
      }
    }
  })())
})
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const requestUrl = new URL(request.url)
  if(requestUrl.pathname.startsWith('/godot/')){
    if(/^\/godot\/(?:engine|home|launcher)-[a-f0-9]{16}\.(?:html|js|wasm|pck|audio\.worklet\.js|audio\.position\.worklet\.js)$/.test(requestUrl.pathname)){
      event.respondWith((async()=>{
        const cache=await caches.open(GODOT_CACHE),cached=await cache.match(request,{ignoreVary:true})
        if(cached)return cached
        const response=await fetch(request)
        if(response.ok){try{await cache.put(request,response.clone());const keys=await cache.keys();while(keys.length>16)await cache.delete(keys.shift())}catch{/* Storage quota must not prevent the downloaded game from starting. */}}
        return response
      })().catch(()=>Response.error()))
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
  if ((requestUrl.search && request.mode !== 'navigate') || !(requestUrl.pathname === '/' || requestUrl.pathname === '/index.html' || requestUrl.pathname === APP_ENTRY || requestUrl.pathname.startsWith('/assets/') || requestUrl.pathname.startsWith('/fonts/') || requestUrl.pathname.startsWith('/catalog/') || requestUrl.pathname.startsWith('/catalog-illustrated/') || requestUrl.pathname.startsWith('/models/games/') || requestUrl.pathname.startsWith('/art/') || ['/brand/misket.png', '/manifest.webmanifest', '/cat-icon.svg', '/pwa-192.png', '/pwa-512.png', '/apple-touch-icon.png'].includes(requestUrl.pathname))) return
  const helperPath = htmlHelpers.get(requestUrl.pathname)
  if (helperPath) {
    requestUrl.pathname = helperPath
    event.respondWith(fetch(requestUrl, { credentials: 'same-origin' }))
    return
  }
  const isPage = request.mode === 'navigate' || requestUrl.pathname === '/' || requestUrl.pathname === '/index.html'
  const freshUrl = new URL(request.url)
  if (isPage) { freshUrl.pathname=APP_ENTRY; freshUrl.searchParams.set('release', RELEASE) }
  const artwork=requestUrl.pathname.startsWith('/art/')||requestUrl.pathname.startsWith('/catalog/')||requestUrl.pathname.startsWith('/catalog-illustrated/') || requestUrl.pathname.startsWith('/models/games/')
  if(artwork){event.respondWith((async()=>{const cache=await caches.open(CACHE),cached=await cache.match(request);if(cached)return cached;const response=await fetch(request);if(response.ok){await cache.put(request,response.clone());const keys=(await cache.keys()).filter(r=>new URL(r.url).pathname.startsWith('/art/'));while(keys.length>16)await cache.delete(keys.shift())}return response})().catch(()=>Response.error()));return}
  // Code and local fonts are precached in this build-scoped cache. A new
  // release refreshes both; reopening must not redownload the preloaded font.
  if(requestUrl.pathname.startsWith('/assets/')||requestUrl.pathname.startsWith('/fonts/')){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE),cached=await cache.match(request,{ignoreVary:true})
      if(cached)return cached
      const response=await fetch(request)
      if(response.ok)try{await cache.put(request,response.clone())}catch{}
      return response
    })().catch(()=>Response.error()))
    return
  }
  const networkResponse = isPage ? fetch(freshUrl, { cache: 'no-store', credentials: 'same-origin' }) : fetch(request)
  event.waitUntil(networkResponse.then(response => {
    if (response.ok) return caches.open(CACHE).then(cache => cache.put(request, response.clone()))
  }).catch(() => {}))
  if(isPage){
    // Show the installed shell immediately; refresh it in the background.
    // The existing update protocol still applies new releases safely.
    event.respondWith((async()=>{
      try{const cache=await caches.open(CACHE),saved=await cache.match(APP_ENTRY);if(saved)return saved}catch{}
      return networkResponse.catch(()=>caches.match('/index.html'))
    })())
    return
  }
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
