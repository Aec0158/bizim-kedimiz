import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createLegacyServer,CURRENT_SITE} from '../server/legacy-origin.mjs'

async function bridge(t){const calls=[],server=createLegacyServer({fetchImpl:async(url,options)=>{calls.push({url:String(url),options});if(url.pathname==='/broken')throw new Error('offline');return new Response(options.method==='HEAD'?null:url.pathname.endsWith('.js')?'self.current=true':'<main>current room</main>',{headers:{'Content-Type':url.pathname.endsWith('.js')?'application/javascript':'text/html','Cache-Control':'max-age=3600','Content-Encoding':'gzip','Set-Cookie':'upstream=private'}})}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));return {calls,url:`http://127.0.0.1:${server.address().port}`}}
test('legacy origin serves current HTML and old pinned worker/entry URLs without redirecting the user',async t=>{
 const {calls,url}=await bridge(t)
 for(const [path,target] of [['/?room=ABC123','/?room=ABC123'],['/app-old-commit.html?room=ABC123','/index.html?room=ABC123'],['/sw-old-commit.js','/sw.js']]){const response=await fetch(url+path);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(calls.at(-1).url,CURRENT_SITE+target);assert.equal(response.headers.get('set-cookie'),null);assert.equal(response.headers.get('content-encoding'),null);await response.text()}
})
test('legacy proxy never forwards cookies/auth and cannot turn request paths into another upstream',async t=>{
 const {calls,url}=await bridge(t);const response=await fetch(url+'//untrusted.invalid/assets/app.js',{headers:{Cookie:'session=private',Authorization:'Bearer private'}});await response.text();assert.equal(new URL(calls.at(-1).url).origin,CURRENT_SITE);assert.equal(calls.at(-1).options.headers.Cookie,undefined);assert.equal(calls.at(-1).options.headers.Authorization,undefined)
})
test('legacy origin supports HEAD and local health, rejects writes, and does not return fake success on upstream failure',async t=>{
 const {calls,url}=await bridge(t);let response=await fetch(url+'/healthz');assert.equal(await response.text(),'ok');assert.equal(calls.length,0)
 response=await fetch(url+'/assets/app.js',{method:'HEAD'});assert.equal(response.status,200);assert.equal(await response.text(),'')
 const count=calls.length;response=await fetch(url+'/',{method:'POST',body:'no writes'});assert.equal(response.status,405);assert.equal(calls.length,count)
 response=await fetch(url+'/broken');assert.equal(response.status,502);assert.match(await response.text(),/ulaşılamıyor/)
})
