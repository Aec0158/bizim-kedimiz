import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
test('a slow connection opens the installed app within the navigation budget',async()=>{
 const handlers={};let wait,networkCalls=0,aborted=false
 const cache={match:async key=>key==='/index.html'?new Response('installed shell'):undefined}
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn}
 const fetch = (_url,{signal}) => {
  networkCalls++
  return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(Error('Timed out'))}))
 }
 vm.runInNewContext(await readFile('public/sw.js','utf8'),{
  self,URL,Response,AbortController,caches:{open:async()=>cache},fetch,
  setTimeout:(run,ms)=>{wait=ms;queueMicrotask(run);return 1},clearTimeout:()=>{},
 })
 let result
 handlers.fetch({request:{method:'GET',url:'https://cat.test/?room=ABC123',mode:'navigate'},respondWith:p=>result=p})
 assert.equal(await(await result).text(),'installed shell')
 assert.equal(networkCalls,1)
 assert.equal(aborted,true)
 assert.ok(wait>0&&wait<=1000)
})
test('installed hash-named JavaScript is read without contacting the server',async()=>{
 const handlers={};let downloads=0
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn}
 vm.runInNewContext(await readFile('public/sw.js','utf8'),{self,URL,Map,Set,Response,caches:{open:async()=>({match:async(_request,options)=>{assert.equal(options.ignoreVary,true);return new Response('installed code')}})},fetch:async()=>{downloads++;throw Error('Network must not be needed')}})
 let result;handlers.fetch({request:{method:'GET',url:'https://cat.test/assets/app-hash.js'},respondWith:p=>result=p})
 assert.equal(await(await result).text(),'installed code');assert.equal(downloads,0)
})
