import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
test('worker upgrades old entries and preserves invitations, but never reloads the current entry just because app removed a query flag',async()=>{
 const source=(await readFile(new URL('../public/sw.js',import.meta.url),'utf8')).replace("const APP_ENTRY = '/index.html'","const APP_ENTRY = '/app-current.html'"),handlers={},navigations=[]
 const urls=['https://cat.test/app-current.html?room=ABC123TEST','https://cat.test/app-old.html?room=ABC123TEST#home','https://cat.test/?room=ABC123TEST','https://cat.test/__/auth/handler']
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting(){},clients:{claim:async()=>{},matchAll:async()=>urls.map(url=>({url,navigate:async next=>navigations.push(next)}))}}
 vm.runInNewContext(source,{self,URL,Map,caches:{keys:async()=>[],delete:async()=>true}});let finished;handlers.activate({waitUntil:p=>finished=p});await finished
 assert.equal(navigations.length,2);for(const value of navigations){const url=new URL(value);assert.equal(url.pathname,'/app-current.html');assert.equal(url.searchParams.get('room'),'ABC123TEST')};assert.equal(new URL(navigations[0]).hash,'#home')
})

test('managed tabs acknowledge an update and keep control of when to reload',async()=>{
 const source=(await readFile(new URL('../public/sw.js',import.meta.url),'utf8')).replace("const APP_ENTRY = '/index.html'","const APP_ENTRY = '/app-new.html'"),handlers={},messages=[],navigations=[]
 const client={id:'editing-tab',url:'https://cat.test/app-old.html?room=ABC123TEST',postMessage:message=>{messages.push(message);handlers.message({data:{type:'APP_UPDATE_ACK'},source:client})},navigate:async url=>navigations.push(url)}
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim:async()=>{},matchAll:async()=>[client]}}
 vm.runInNewContext(source,{self,URL,Map,Set,setTimeout:fn=>fn(),caches:{keys:async()=>[],delete:async()=>true}});let done;handlers.activate({waitUntil:p=>done=p});await done
 assert.equal(messages[0].entry,'/app-new.html');assert.deepEqual(navigations,[])
 handlers.message({data:{type:'GET_APP_RELEASE'},source:client});assert.equal(messages.length,2)
})

test('local fonts use the installed cache but a new release fetches the updated font',async()=>{
 const source=await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),stores=new Map()
 let downloads=0,font='font-v1'
 const caches={open:async name=>{if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);return {match:async request=>store.get(request.url)?.clone(),put:async(request,response)=>store.set(request.url,response.clone())}}}
 function worker(code){const handlers={};vm.runInNewContext(code,{self:{location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn},URL,Map,Set,Response,caches,fetch:async()=>{downloads++;return new Response(font)}});return async()=>{let response;handlers.fetch({request:new Request('https://cat.test/fonts/BizimKedimiz.woff2'),respondWith:p=>response=p});return (await response).text()}}
 const old=worker(source)
 assert.equal(await old(),'font-v1');assert.equal(downloads,1)
 assert.equal(await old(),'font-v1');assert.equal(downloads,1)
 font='font-v2'
 const updated=worker(source.replace(/const RELEASE = '[^']+'/,'const RELEASE = "font-v2"'))
 assert.equal(await updated(),'font-v2');assert.equal(downloads,2)
 assert.equal(await updated(),'font-v2');assert.equal(downloads,2)
})

test('a first install (no older app cache) never messages or force-navigates the freshly loaded tab',async()=>{
 const source=(await readFile(new URL('../public/sw.js',import.meta.url),'utf8')).replace("const APP_ENTRY = '/index.html'","const APP_ENTRY = '/app-new.html'"),handlers={},messages=[],navigations=[]
 const client={id:'login-tab',url:'https://cat.test/',postMessage:message=>messages.push(message),navigate:async url=>navigations.push(url)}
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claimed:false,async claim(){this.claimed=true},async matchAll(){return this.claimed?[client]:[]}}}
 vm.runInNewContext(source,{self,URL,Map,Set,setTimeout:fn=>fn(),caches:{keys:async()=>['bizim-godot-immutable-v1'],delete:async()=>true}});let done;handlers.activate({waitUntil:p=>done=p});await done
 assert.deepEqual(navigations,[]);assert.deepEqual(messages,[])
})
