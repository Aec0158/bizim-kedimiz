import {test,expect} from '@playwright/test'
import {writeFileSync} from 'node:fs'
// Run with playwright.games.config.mjs: real React app + Godot, local demo data.
test.use({viewport:{width:412,height:915},deviceScaleFactor:2.6,hasTouch:true,headless:false,launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',args:['--enable-gpu']}})
test('mobile room transition phase timings',async({page,context})=>{
 test.skip(!process.env.ROOM_PERF_OUTPUT&&!process.env.ROOM_PERF_MAX_MS,'Opt in with ROOM_PERF_OUTPUT; use playwright.games.config.mjs for local demo data')
 test.setTimeout(180000)
 await page.addInitScript(()=>{
  localStorage.setItem('bizim-person','Ölçüm');localStorage.setItem('bizim-room','PERFTEST01')
  localStorage.setItem('bizim-experience',JSON.stringify({motion:true,lighting:'day',lamps:'off',quality:'balanced'}))
  window.roomTimings=[]
  const stamp=()=>performance.timeOrigin+performance.now()
  if(window===parent){
   document.addEventListener('click',e=>{if(e.target.closest('.house-compass button,.care-dock button'))window.roomTimings.push({phase:'click',at:stamp()})},true)
   new MutationObserver(()=>{const el=document.querySelector('.godot-scene');if(!el)return;const value=[document.querySelector('.house-heading h2')?.textContent,el.dataset.journey].join(':');if(value!==window.lastPhase){window.lastPhase=value;window.roomTimings.push({phase:'react/behavior',value,at:stamp()})}}).observe(document,{subtree:true,attributes:true,childList:true})
   window.addEventListener('message',e=>{if(e.data?.action==='sceneReady')window.roomTimings.push({phase:'drawn',at:stamp(),...e.data})})
  }else window.addEventListener('message',e=>{if(e.data?.type==='bizim-state'){const p=e.data.payload;if(window.lastRoom!==p.room){window.lastRoom=p.room;parent.roomTimings.push({phase:'iframe-receive',room:p.room,at:stamp()})}}})
 })
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
 await page.goto('/')
 const scene=page.locator('.godot-scene');await scene.scrollIntoViewIfNeeded({timeout:30000})
 await expect(scene).toHaveAttribute('data-rendered-room','home',{timeout:90000})
 const results=[]
 for(const [label,target,care] of [['Yatak Odası','sleep'],['Salon','home'],['Mutfak','feed'],['Salon','home'],['Banyo','bath'],['Salon','home'],['Besle','feed',true],['Uyut','sleep',true]]){
  await expect(scene).toHaveAttribute('data-journey','idle',{timeout:15000})
  await page.evaluate(()=>{window.roomTimings=[]})
  const button=care?page.locator('.care-dock button').filter({hasText:label}):page.locator('.house-compass button').filter({hasText:label})
  await button.click()
  await expect(scene).toHaveAttribute('data-rendered-room',target,{timeout:20000})
  await expect(scene).toHaveAttribute('data-journey','idle',{timeout:20000})
  const events=await page.evaluate(()=>window.roomTimings),click=events.find(e=>e.phase==='click'),drawn=events.findLast(e=>e.phase==='drawn'&&e.room===target)
  expect(drawn).toBeTruthy()
  const result={label,target,totalMs:Math.round(drawn.at-click.at),events:events.map(e=>({...e,at:Math.round(e.at-click.at)}))}
  results.push(result)
  console.log(label,JSON.stringify(result));writeFileSync(process.env.ROOM_PERF_OUTPUT||'test-results/room-transition.json',JSON.stringify(results,null,2))
  if(process.env.ROOM_PERF_MAX_MS)expect(result.totalMs).toBeLessThan(Number(process.env.ROOM_PERF_MAX_MS))
 }
 console.log('ROOM_TRANSITIONS',JSON.stringify(results))
 writeFileSync(process.env.ROOM_PERF_OUTPUT||'test-results/room-transition.json',JSON.stringify(results,null,2))
})
