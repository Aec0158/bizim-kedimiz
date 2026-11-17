import {test,expect} from '@playwright/test'
import {writeFileSync,mkdirSync} from 'node:fs'

test('cold and warm startup prepares all rooms and warm engine never accesses network',async({page,context})=>{
 test.setTimeout(180000)
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
 await page.addInitScript(()=>{
  localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')
  window.scenes=[];window.addEventListener('message',e=>{if(e.data?.type==='bizim-3d')window.scenes.push({...e.data,at:performance.now()})})
  document.addEventListener('click',()=>{window.clickAt=performance.now()},true)
  window.addEventListener('message',e=>{if(e.data?.action==='prewarmReady'&&!window.released){e.stopImmediatePropagation();window.pendingWarm={data:e.data,origin:e.origin,source:e.source}}})
  window.progress=[];new MutationObserver(()=>{const el=document.querySelector('[role="progressbar"]');if(el)window.progress.push(Number(el.getAttribute('aria-valuenow')))}).observe(document,{subtree:true,attributes:true,childList:true})
 })
 const metrics={}
 let network=[]
 await context.route('**/godot/**',route=>{network.push(route.request().url());return route.continue()})
 for(const mode of ['cold','warm']){
  network=[]
  await page.goto('/')
  if(mode==='cold'){
   await page.screenshot({path:'test-results/acilis-1-files.png'})
   await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow',/^(6[5-9]|[78]\d)$/,{timeout:60000})
   await page.screenshot({path:'test-results/acilis-2-engine.png'})
  }
  await page.waitForFunction(()=>!!window.pendingWarm)
  if(mode==='cold')await page.screenshot({path:'test-results/acilis-3-rooms.png'})
  await page.evaluate(()=>{window.released=true;window.dispatchEvent(new MessageEvent('message',window.pendingWarm))})
  await page.waitForFunction(()=>window.scenes.some(e=>e.action==='prewarmReady'),null,{timeout:90000})
  await expect(page.locator('.startup-loader')).toHaveCount(0)
  const scenes=await page.evaluate(()=>window.scenes),ready=scenes.find(e=>e.action==='prewarmReady')
  metrics[mode]={firstSceneMs:scenes.find(e=>e.action==='sceneReady').at,interactiveMs:ready.at,memory:ready,network:network.length,transitions:[]}
  if(mode==='warm')expect(network).toEqual([])
  const progress=await page.evaluate(()=>window.progress);expect(progress.every((n,i)=>i===0||n>=progress[i-1])).toBe(true)
  for(const [room,label] of [['feed','Mutfak'],['home','Salon'],['sleep','Yatak Odası'],['home','Salon'],['bath','Banyo']]){
   await expect(page.locator('.godot-scene')).toHaveAttribute('data-journey','idle')
   await page.locator('.house-compass button').filter({hasText:label}).click()
   await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room',room)
   const event=await page.evaluate(room=>window.scenes.filter(e=>e.action==='sceneReady'&&e.room===room).at(-1),room)
   expect(event.cacheHit).toBe(true);metrics[mode].transitions.push({room,ms:event.at-await page.evaluate(()=>window.clickAt),buildMs:event.buildMs})
  }
  if(mode==='cold')await page.screenshot({path:'test-results/acilis-3-ready.png'})

 }
 const stored=await page.evaluate(async()=>{await navigator.serviceWorker.ready;const names=await caches.keys();return(await Promise.all(names.map(async name=>(await(await caches.open(name)).keys()).map(r=>new URL(r.url).pathname)))).flat()})
 expect(stored.some(p=>p.startsWith('/catalog-illustrated/'))).toBe(true)
 expect(stored.some(p=>p.startsWith('/models/games/'))).toBe(true)
 expect(stored.some(p=>p.startsWith('/api/')||p.startsWith('/__/'))).toBe(false)
 mkdirSync('docs/performance',{recursive:true});writeFileSync('docs/performance/acilis-after.json',JSON.stringify(metrics,null,2));console.log(JSON.stringify(metrics))
})

test('onboarding is short while immutable engine is warmed; themes are preserved',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('bizim-theme','gece'))
 await page.goto('/')
 await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:3000})
 await expect(page.getByLabel('Sana nasıl seslenelim?')).toBeVisible()
 await expect(page.locator('html')).toHaveAttribute('data-theme','gece')
 await expect(page.getByTitle('Misket arka planda uyanıyor')).toHaveCount(1,{timeout:60000})
})

test('stalled download offers escape and a retry',async({page})=>{
 await page.clock.install()
 await page.route('**/godot/**',route=>route.abort())
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')})
 await page.goto('/')
 await page.clock.fastForward(21000)
 await page.getByRole('button',{name:'Bağlantı yavaş, yine de devam et'}).click()
 await expect(page.locator('.startup-loader')).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Yeniden dene'})).toBeVisible()
})

test('engine failure exposes the compatible room instead of trapping the splash',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')})
 await page.route('**/godot/launcher-*.html',route=>route.fulfill({contentType:'text/html',body:`<script>parent.postMessage({type:'bizim-3d',action:'error'},location.origin)</script>`}))
 await page.goto('/')
 await expect(page.getByText('3D açılamadı; uyumlu görünüm etkin.')).toBeVisible({timeout:60000})
 await expect(page.locator('.startup-loader')).toHaveCount(0)
})
