import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'

const origin = 'https://cat.test'
const source = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8')
const html = body => new Response(body, {headers:{'content-type':'text/html'}})

function storage() {
 const stores = new Map()
 const key = request => new URL(request.url || request, origin).href
 return {
  async open(name) {
   if (!stores.has(name)) stores.set(name, new Map())
   const entries = stores.get(name)
   return {
    match: async request => entries.get(key(request))?.clone(),
    put: async (request, response) => entries.set(key(request), response.clone()),
    addAll: async requests => requests.forEach(request => entries.set(key(request), new Response(key(request))))
   }
  },
  keys: async () => [...stores.keys()],
  delete: async name => stores.delete(name),
  match: async request => [...stores.values()].find(store => store.has(key(request)))?.get(key(request)).clone(),
 }
}

function worker({release='new', clients=[], caches=storage(), fetch=async()=>{throw Error('Offline')}, active=false}={}) {
 const handlers = {}, activity = []
 const self = {
  location:{origin},
  registration:{active,update:async()=>activity.push('check')},
  addEventListener:(name, handle)=>handlers[name]=handle,
  skipWaiting:async()=>activity.push('activate'),
  clients:{matchAll:async()=>clients,claim:async()=>activity.push('claim')},
 }
 const code = source.replace(/const RELEASE = '[^']+'/,`const RELEASE = '${release}'`)
  .replace("const APP_ENTRY = '/index.html'",`const APP_ENTRY = '/app-${release}.html'`)
  .replace('const GODOT_PRELOAD = []',"const GODOT_PRELOAD = ['/godot/home-0123456789abcdef.pck']")
 vm.runInNewContext(code,{self, URL, Request, Response, caches, fetch, AbortController, setTimeout, clearTimeout})
 function dispatch(name, data) {
  let result
  const respond = value => { result = value }
  handlers[name]?.({waitUntil:respond, respondWith:respond, ...data})
  return result
 }
 return {caches,activity,dispatch,request:(path,mode='same-origin')=>dispatch('fetch',{request:{method:'GET',mode,url:origin+path}})}
}

test('activation leaves the game running and retains assets for open pages and the previous build',async()=>{
 const actions = []
 const clients = ['/?room=ABC123TEST','/app-open.html?room=ABC123TEST#home','/__/auth/handler'].map(path=>({
  url:origin+path, postMessage:message=>actions.push(message), navigate:async url=>actions.push(url),
 }))
 const app = worker({clients})
 await app.caches.open('bizim-kedimiz-closed')
 const pinned = await app.caches.open('bizim-kedimiz-open')
 await pinned.put('/app-open.html',html('Old app'))
 await pinned.put('/assets/old-hash.js',new Response('Old code'))
 await app.caches.open('bizim-kedimiz-previous')
 await app.caches.open('bizim-godot-immutable-v1')
 await app.caches.open('unrelated')
 await app.dispatch('activate')
 app.dispatch('message',{data:{type:'GET_APP_RELEASE'},source:clients[0]})
 assert.deepEqual(actions,[])
 assert.deepEqual(app.activity,['claim'])
 assert.deepEqual(await app.caches.keys(),['bizim-kedimiz-open','bizim-kedimiz-previous','bizim-godot-immutable-v1','unrelated'])
 assert.equal(await (await app.request('/assets/old-hash.js')).text(),'Old code')
})

test('a new navigation uses fresh HTML and keeps the invitation, with an installed offline fallback',async()=>{
 let online = true
 const requests = []
 const app = worker({fetch: async request => {
  requests.push(String(request))
  if (!online) throw Error('Offline')
  return html('Fresh app')
 }})
 const cache = await app.caches.open('bizim-kedimiz-new')
 await cache.put('/app-new.html',html('Installed app'))
 assert.equal(await (await app.request('/app-old.html?room=ABC123TEST','navigate')).text(),'Fresh app')
 assert.deepEqual(requests,[origin+'/?room=ABC123TEST'])
 assert.equal(await (await app.request('/__/auth/handler','navigate')).text(),'Fresh app')
 assert.equal(requests.at(-1),origin+'/__/auth/handler.html')
 online = false
 assert.equal(await (await app.request('/?room=ABC123TEST','navigate')).text(),'Installed app')
})

test('a background check stages the 3D bundle and activates silently before the next launch',async()=>{
 const requests = []
 const caches = storage()
 const fetch = async path => {
  requests.push(path)
  return path.endsWith('.pck') ? new Response('3D home') : html('New app')
 }
 const first = worker({caches,fetch,release:'first'})
 await first.dispatch('install')
 assert.deepEqual(requests,['/app-first.html'])
 const newer = worker({caches,fetch,active:true})
 await newer.dispatch('periodicsync',{tag:'app-release'})
 await newer.dispatch('install')
 assert.deepEqual(requests,['/app-first.html','/app-new.html','/godot/home-0123456789abcdef.pck'])
 assert.deepEqual(newer.activity,['check','activate'])
 const godot = await caches.open('bizim-godot-immutable-v1')
 assert.equal(await (await godot.match('/godot/home-0123456789abcdef.pck')).text(),'3D home')
 const latest = worker({caches,fetch,active:true,release:'latest'})
 await latest.dispatch('install')
 assert.equal(requests.at(-1),'/app-latest.html')
 assert.equal(requests.filter(path=>path.endsWith('.pck')).length,1)
})

test('an incomplete 3D download leaves the running release active',async()=>{
 const app = worker({active:true, fetch: async path =>
  path.endsWith('.pck') ? new Response(null,{status:503}) : html('New app'),
 })
 await assert.rejects(app.dispatch('install'), /3B ev güncellemesi tamamlanamadı/)
 assert.deepEqual(app.activity,[])
 const cache = await app.caches.open('bizim-kedimiz-new')
 assert.equal(await cache.match('/app-new.html'),undefined)
})

test('the Android maintenance page can stage game files without any open game client',async()=>{
 const app=worker({fetch:async path=>new Response(path)})
 const replies=[]
 const message={data:{type:'CACHE_GAME_FILES'},ports:[{postMessage:value=>replies.push(value.ready)}]}
 assert.equal(app.dispatch('message',{...message,source:{url:origin+'/app-new.html'}}),undefined)
 await app.dispatch('message',{...message,source:{url:origin+'/game-sync.html'}})
 assert.deepEqual(replies,[true])
})

test('local fonts use the installed cache but a new release fetches the updated font',async()=>{
 const caches = storage()
 let downloads = 0, font = 'font-v1'
 const fetch = async()=>{downloads++;return new Response(font)}
 const first = worker({caches,fetch,release:'first'})
 const readFont = async app => (await app.request('/fonts/BizimKedimiz.woff2')).text()
 assert.equal(await readFont(first),'font-v1')
 assert.equal(await readFont(first),'font-v1')
 assert.equal(downloads,1)
 font = 'font-v2'
 const newer = worker({caches,fetch})
 assert.equal(await readFont(newer),'font-v2')
 assert.equal(await readFont(newer),'font-v2')
 assert.equal(downloads,2)
})
