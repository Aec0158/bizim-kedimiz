import {test,expect} from '@playwright/test'
import {writeFileSync,mkdirSync} from 'node:fs'

test('cold and warm startup prepares all rooms and warm engine never accesses network',async({page,context})=>{
 test.setTimeout(180000)
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6})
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
   await expect(page.locator('.home-loading [role=progressbar]')).toHaveAttribute('aria-valuenow',/^(6[5-9]|[78]\d)$/,{timeout:60000})
   await page.screenshot({path:'test-results/acilis-2-engine.png'})
  }
  await page.waitForFunction(()=>!!window.pendingWarm)
  await expect(page.locator('.startup-loader')).toHaveCount(0)
  await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toBeVisible()
  if(mode==='cold')await page.screenshot({path:'test-results/acilis-3-rooms.png'})
  await page.evaluate(()=>{window.released=true;window.dispatchEvent(new MessageEvent('message',window.pendingWarm))})
  await page.waitForFunction(()=>window.scenes.some(e=>e.action==='prewarmReady'),null,{timeout:90000})
  await expect(page.locator('.startup-loader')).toHaveCount(0)
  const scenes=await page.evaluate(()=>window.scenes),ready=scenes.find(e=>e.action==='prewarmReady')
  metrics[mode]={firstSceneMs:scenes.find(e=>e.action==='sceneReady').at,interactiveMs:scenes.find(e=>e.action==='sceneReady').at,prewarmMs:ready.at,memory:ready,network:network.length,transitions:[]}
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

test('onboarding preserves the theme and does not download the 3D engine',async({page})=>{
 const requests=[]
 page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/godot/'))requests.push(request.url())})
 await page.addInitScript(()=>localStorage.setItem('bizim-theme','gece'))
 await page.goto('/')
 await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:3000})
 await expect(page.getByLabel('Sana nasıl seslenelim?')).toBeVisible()
 await expect(page.locator('html')).toHaveAttribute('data-theme','gece')
 expect(requests).toEqual([])
})

test('stalled download offers escape and a retry',async({page})=>{
 await page.clock.install()
 await page.route('**/godot/**',route=>route.abort())
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')})
 await page.goto('/')
 await expect(page.locator('.startup-loader')).toBeVisible()
 await page.clock.fastForward(11000)
 await expect(page.locator('.startup-loader')).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Yeniden dene'})).toBeVisible()
})

test('engine failure exposes the compatible room instead of trapping the splash',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')})
 await page.route('**/godot/launcher-*.html',route=>route.fulfill({contentType:'text/html',body:`<script>parent.postMessage({type:'bizim-3d',action:'error'},location.origin)</script>`}))
 await page.goto('/')
 await expect(page.getByText('3D açılamadı; uyumlu görünüm etkin.')).toBeVisible({timeout:60000})
 await expect(page.locator('.startup-loader')).toHaveCount(0)
 const scene=page.locator('[data-renderer="canvas-2d"]')
 await expect(scene).toHaveAttribute('data-room','home')
 await page.locator('.house-compass').getByRole('button',{name:'Banyo'}).click()
 await expect(scene).toHaveAttribute('data-room',/^(sleep|feed)$/,{timeout:10000})
 await expect(scene).toHaveAttribute('data-room','bath',{timeout:10000})
})

autoRecoveryTests()
function autoRecoveryTests(){
 test.describe('controlled renderer',()=>{
 test.use({serviceWorkers:'block'})
 test('slow engine escape keeps measured home progress; tab return keeps the engine, resume requires another draw',async({page,context})=>{
  test.setTimeout(120000)
  const {controlledEngine,frameAction,loadingHome}=await import('./startup-recovery-helper.mjs')
  const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6})
  await controlledEngine(page)
  await page.addInitScript(()=>{localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme');localStorage.setItem('bizim-theme','lavanta')})
  await page.goto('/')
  await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toHaveCount(1,{timeout:60000})
  // Fast 3G on an installed/warm engine; hold engine startup beyond the escape threshold.
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8})
  await page.getByRole('button',{name:'Bağlantı yavaş, yine de devam et'}).click({timeout:40000}).catch(async e=>{console.log(await page.evaluate(()=>({body:document.body.innerText.slice(-2000),logs:localStorage.getItem('bizim-startup-log')})));throw e})
  await loadingHome(page)
  await frameAction(page,'start');await expect(page.locator('.home-loading [role=progressbar]')).toHaveAttribute('aria-valuenow','80')
  await frameAction(page,'draw');await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toBeVisible()
  await page.locator('.mobile-dock button').filter({hasText:'Notlar'}).click()
  await expect(page.getByPlaceholder('Ona küçük bir not bırak…')).toBeVisible()
  await page.locator('.mobile-dock button').filter({hasText:'Kedim'}).click()
  // Tab switches keep the running engine (no reboot long tasks); the house is shown again without a new draw.
  await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toBeVisible()
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))})
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))})
  await loadingHome(page)
  await frameAction(page,'draw');await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toBeVisible()
  const logs=await page.evaluate(()=>JSON.parse(localStorage.getItem('bizim-startup-log')))
  expect(logs.at(-1).events.filter(e=>e.event==='mount').length).toBe(1)
  expect(logs.at(-1).events.some(e=>e.event==='continue')).toBe(true)
 })
 })
}

test('real WASM acknowledges resume and iframe restart before exposing the home',async({page,context})=>{
 test.setTimeout(120000)
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6})
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')})
 await page.goto('/')
 await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:90000})
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))})
 await expect(page.locator('.home-loading')).toBeVisible()
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))})
 await expect(page.locator('.home-loading')).toHaveCount(0,{timeout:15000})
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
 await expect(page.locator('.home-loading')).toHaveCount(0,{timeout:15000})
 await page.getByTitle('Bizim Kedimiz 3D ev').evaluate(el=>el.contentWindow.location.reload())
 await expect(page.locator('.home-loading')).toBeVisible()
 await expect(page.locator('.home-loading')).toHaveCount(0,{timeout:60000})
 await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toBeVisible()
 await expect(page.locator('.home-local-preview')).toHaveCount(0)
})
