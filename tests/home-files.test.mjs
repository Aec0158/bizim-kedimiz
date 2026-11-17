import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareHomeFiles,readHomePreview,saveHomePreview,previewKey,requestHomePersistence} from '../src/homeFiles.js'
const bundle={entry:'launcher-test.html',files:['launcher-test.html','engine-test.wasm','home-test.pck']}
test('a fresh launch reads the complete installed home package without a network request',async()=>{
 const files=new Map(),progress=[];let downloads=0
 const storage={open:async()=>({match:async(key,options)=>{assert.equal(options.ignoreVary,true);return files.get(key)},put:async(key,value)=>files.set(key,value)})}
 const fetchFile=async()=>{downloads++;return new Response('file')}
 assert.equal((await prepareHomeFiles(bundle,{storage,fetchFile,onProgress:p=>progress.push(p.done)})).persisted,true)
 assert.equal(files.size,3);assert.deepEqual([...new Set(progress.filter(Boolean))],[1,2,3])
 await prepareHomeFiles(bundle,{storage,fetchFile:()=>{throw Error('Must not download installed assets')}})
 assert.equal(downloads,3)
 files.delete('/godot/home-test.pck')
 await prepareHomeFiles(bundle,{storage,fetchFile});assert.equal(downloads,4)
})
test('failed installation can retry, and quota errors are never reported as persisted',async()=>{
 await assert.rejects(prepareHomeFiles(bundle,{storage:undefined,fetchFile:async()=>new Response('',{status:503})}))
 const result=await prepareHomeFiles(bundle,{storage:{open:async()=>{throw Error('Quota')}},fetchFile:async()=>new Response('file')})
 assert.equal(result.persisted,false)
 assert.equal(await requestHomePersistence({persisted:async()=>false,persist:async()=>false}),false)
})
test('home previews are separated by account and room and invalidated by layout changes',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},image='data:image/webp;base64,AAAA'
 assert.equal(saveHomePreview(storage,'room-owner','home','revision-1',image),true)
 assert.equal(readHomePreview(storage,'room-owner','home','revision-1'),image)
 for(const args of [['room-partner','home','revision-1'],['room-owner','feed','revision-1'],['room-owner','home','revision-2']])assert.equal(readHomePreview(storage,...args),null)
 assert.equal(saveHomePreview(storage,'room-owner','home','revision-1','https://external.invalid/picture'),false)
 values.set(previewKey('room-owner','home'),'invalid json');assert.equal(readHomePreview(storage,'room-owner','home','revision-1'),null)
})

test('streamed bytes and cached bytes both reach the manifest total',async()=>{
 const progress=[],files=new Map(),sized={entry:'sized',files:['a','b'],sizes:{a:4,b:4}}
 const storage={open:async()=>({match:async k=>files.get(k),put:async(k,v)=>files.set(k,v)})}
 await prepareHomeFiles(sized,{storage,fetchFile:async()=>new Response('file'),onProgress:p=>progress.push(p.loadedBytes)})
 assert.equal(progress.at(-1),8);assert.ok(progress.some(n=>n===4))
 const warm=[]
 await prepareHomeFiles(sized,{storage,fetchFile:()=>{throw Error('network')},onProgress:p=>warm.push(p.loadedBytes)})
 assert.equal(warm.at(-1),8)
})
