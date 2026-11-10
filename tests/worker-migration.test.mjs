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
