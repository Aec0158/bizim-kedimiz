import {test,expect} from '@playwright/test'

test('installed game reopens offline with the same cached 3D engine',async({page,context})=>{
 test.setTimeout(90000)
 await page.goto('/godot/index.html')
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:45000})
 await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready})
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
 // The controlled reload stores content-addressed WASM, JS and PCK files.
 await page.reload()
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:45000})
 const cached=await page.evaluate(async()=>{const cache=await caches.open('bizim-godot-immutable-v1');return(await cache.keys()).map(r=>new URL(r.url).pathname)})
 expect(cached.some(path=>/engine-.*\.wasm$/.test(path))).toBe(true)
 expect(cached.some(path=>/home-.*\.pck$/.test(path))).toBe(true)
 await context.setOffline(true)
 try{
  await page.reload()
  await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:45000})
 }finally{await context.setOffline(false)}
})
