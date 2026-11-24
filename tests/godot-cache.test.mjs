import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFile} from 'node:fs/promises'
test('immutable Godot engine survives app updates and is not downloaded twice',async()=>{
 const handlers={},stored=new Map(),deleted=[];let downloads=0
 const cache={match:async(r,options)=>{assert.equal(options.ignoreVary,true);return stored.get(r.url)?.clone()},put:async(r,v)=>stored.set(r.url,v),keys:async()=>[...stored.keys()].map(url=>({url})),delete:async r=>stored.delete(r.url)}
 const self={location:{origin:'https://cat.test'},addEventListener:(name,fn)=>handlers[name]=fn,clients:{claim:async()=>{},matchAll:async()=>[]}}
 vm.runInNewContext(await readFile('public/sw.js','utf8'),{self,URL,Map,Set,Response,caches:{open:async()=>cache,keys:async()=>['old-app','bizim-godot-immutable-v1'],delete:async key=>deleted.push(key)},fetch:async()=>{downloads++;return new Response('engine')}})
 const request={url:'https://cat.test/godot/engine-0123456789abcdef.wasm',method:'GET'}
 async function load(){let response;handlers.fetch({request,respondWith:p=>response=p});assert.equal(await(await response).text(),'engine')}
 await load();let done;handlers.activate({waitUntil:p=>done=p});await done;await load()
 assert.equal(downloads,1);assert.deepEqual(deleted,['old-app'])
})
test('exported HTML references content-addressed engine and game files independently',async()=>{
 const {entry}=JSON.parse(await readFile('src/godotBundle.json','utf8'))
 const html=await readFile('public/godot/'+entry,'utf8'),manifest=JSON.parse(await readFile('public/godot/manifest.json','utf8'))
 // Only content-addressed files are published; plain index.* copies only bloat the bundle.
 const {readdir}=await import('node:fs/promises')
 assert.deepEqual((await readdir('public/godot')).filter(file=>/^index\./.test(file)),[])
 const config=JSON.parse(html.match(/const GODOT_CONFIG = (.+);/)[1])
 assert.match(config.executable,/^engine-[a-f0-9]{16}$/);assert.match(config.mainPack,/^home-[a-f0-9]{16}\.pck$/)
 for(const file of [config.executable+'.js',config.executable+'.wasm',config.mainPack])assert.ok(manifest.files[file])
 // 5.6 MB: 60 skeletal performances (was 20), shared animation library and ORM maps.
 // Compression keeps the new pack within ~65 KB of the previous 5,454,892-byte pack.
 assert.ok(manifest.files[config.mainPack].bytes<5_600_000,'room bundle exceeds mobile startup budget')
})
