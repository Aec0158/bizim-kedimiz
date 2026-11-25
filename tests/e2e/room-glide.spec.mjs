import {chromiumArgs} from './chromium-options.mjs'
import {test,expect} from '@playwright/test'
// Run with playwright.games.config.mjs: real React app + Godot, local demo data.
// A room switch is a visible eased camera glide across the one-piece house (never a cut), even on a
// throttled CPU; the header changes while the camera is on its way; reduced motion fades instead.
test.use({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,launchOptions:{...(process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH}:{}),args:chromiumArgs('--enable-gpu')}})

async function open(page,motion){
 await page.addInitScript(motion=>{
  localStorage.setItem('bizim-person','Kayma');localStorage.setItem('bizim-room','GLIDETEST1')
  localStorage.setItem('bizim-experience',JSON.stringify({motion,lighting:'day',lamps:'off',quality:'balanced'}))
 },motion)
 await page.goto('/')
 const scene=page.locator('.godot-scene');await scene.scrollIntoViewIfNeeded({timeout:30000})
 await expect(scene).toHaveAttribute('data-rendered-room','home',{timeout:90000})
 await expect(scene).toHaveAttribute('data-prewarm',/rooms/,{timeout:60000})
 await page.waitForTimeout(1500)
 return scene
}

// Samples the glide progress, the header and the cat every animation frame until the journey ends.
async function record(page,click){
 await page.evaluate(()=>{window.glideLog=[];const el=document.querySelector('.godot-scene'),t0=performance.now();const loop=()=>{window.glideLog.push({at:performance.now()-t0,glide:el.dataset.glide||'',room:el.dataset.glideRoom||'',header:document.querySelector('.house-heading h2')?.textContent||'',journey:el.dataset.journey});if(performance.now()-t0<6000)requestAnimationFrame(loop)};requestAnimationFrame(loop)})
 await click()
 await page.waitForFunction(()=>window.glideLog.at(-1)?.at>5900,null,{timeout:30000})
 return page.evaluate(()=>window.glideLog)
}

test('room switches glide with intermediate frames under CPU throttling',async({page,context})=>{
 test.setTimeout(240000)
 const scene=await open(page,true)
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
 for(const [label,target,header] of [['Mutfak','feed','Mutfak'],['Salon','home','Salon'],['Yatak Odası','sleep','Yatak Odası'],['Salon','home','Salon'],['Banyo','bath','Banyo']]){
  await expect(scene).toHaveAttribute('data-journey','idle',{timeout:20000})
  const log=await record(page,()=>page.locator('.house-compass button').filter({hasText:label}).click())
  const progress=log.filter(e=>e.room===target&&e.glide!=='').map(e=>Number(e.glide))
  const middle=new Set(progress.filter(t=>t>.1&&t<.9))
  expect(middle.size,`${label}: distinct mid-glide frames`).toBeGreaterThanOrEqual(5)
  const steps=progress.slice(1).map((t,i)=>t-progress[i]).filter(d=>d>0)
  expect(Math.max(...steps),`${label}: no frame skips a large part of the glide`).toBeLessThan(.3)
  expect(progress.at(-1)).toBe(1)
  // The header follows the picture: still the old room when the glide starts, the new one by its end.
  const start=log.find(e=>e.room===target&&Number(e.glide)>0&&Number(e.glide)<.5),end=log.find(e=>e.room===target&&e.glide==='1')
  expect(start.header,`${label}: header at glide start`).not.toBe(header)
  expect(end.header,`${label}: header at glide end`).toBe(header)
  await expect(scene).toHaveAttribute('data-rendered-room',target,{timeout:20000})
  expect(await page.locator('.house-3d-reaction').allTextContents()).not.toContainEqual(expect.stringMatching(/odaya geç|hoş geldik/))
 }
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})
})

test('reduced motion switches rooms without a glide',async({page})=>{
 test.setTimeout(180000)
 const scene=await open(page,false)
 const log=await record(page,()=>page.locator('.house-compass button').filter({hasText:'Mutfak'}).click())
 await expect(scene).toHaveAttribute('data-rendered-room','feed',{timeout:20000})
 expect(log.filter(e=>e.room==='feed'&&e.glide!==''&&e.glide!=='1').length).toBe(0)
 expect(log.at(-1).header).toBe('Mutfak')
})
