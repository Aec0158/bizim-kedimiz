import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
test('installed navigation returns immediately while its network refresh is still pending',async()=>{
 const handlers={},writes=[];let finishNetwork,networkCalls=0
 const cache={match:async key=>key==='/index.html'?new Response('installed shell'):undefined,put:async(...args)=>writes.push(args)}
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn}
 vm.runInNewContext(await readFile('public/sw.js','utf8'),{self,URL,Map,Set,Response,caches:{open:async()=>cache},fetch:()=>{networkCalls++;return new Promise(resolve=>finishNetwork=resolve)}})
 let result,refresh
 handlers.fetch({request:{method:'GET',url:'https://cat.test/?room=ABC123',mode:'navigate'},respondWith:p=>result=p,waitUntil:p=>refresh=p})
 assert.equal(await(await result).text(),'installed shell');assert.equal(networkCalls,1);assert.equal(writes.length,0)
 finishNetwork(new Response('fresh shell'));await refresh;assert.equal(writes.length,1)
})
test('installed hash-named JavaScript is read without contacting the server',async()=>{
 const handlers={};let downloads=0
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn}
 vm.runInNewContext(await readFile('public/sw.js','utf8'),{self,URL,Map,Set,Response,caches:{open:async()=>({match:async(_request,options)=>{assert.equal(options.ignoreVary,true);return new Response('installed code')}})},fetch:async()=>{downloads++;throw Error('Network must not be needed')}})
 let result;handlers.fetch({request:{method:'GET',url:'https://cat.test/assets/app-hash.js'},respondWith:p=>result=p})
 assert.equal(await(await result).text(),'installed code');assert.equal(downloads,0)
})
