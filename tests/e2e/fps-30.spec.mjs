import {test,expect,chromium} from '@playwright/test'
import {existsSync} from 'node:fs'
import {defaultAvatar} from '../../functions/world/appearance.js'
// Run with playwright.games.config.mjs. For several profiles, use scripts/performance/fps.mjs.
// engine frames are timed inside the Godot iframe (interval between two engine frame starts).
// 1. With a GPU and the CPU throttled 4x (a low-end phone's CPU), the first-person inside view holds
//    a 30 fps median (<= 34 ms). Machines without a GPU (SwiftShader only) skip it: software WebGL
//    is pixel bound at ~3 fps whatever the app does.
// 2. On a renderer far too slow for 30 fps (forced SwiftShader), the automatic quality steps down
//    economy -> lower render resolution and never climbs back (no oscillation).
test.use({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true})

async function seed(context,experience){
 await context.addInitScript(({look,experience})=>{
  if(window!==parent)return
  localStorage.setItem('bizim-person','Kare');localStorage.setItem('bizim-room','FPSCHECK01')
  localStorage.setItem('bizim-avatars-FPSCHECK01',JSON.stringify({Kare:{...look,version:1,updatedAt:1}}))
  localStorage.setItem('bizim-experience',JSON.stringify({motion:true,lighting:'day',lamps:'off',quality:'economy',cameraMode:'inside',firstPerson:true,...experience}))
 },{look:defaultAvatar(),experience})
}
async function ready(page){
 const scene=page.locator('.godot-scene')
 await expect(scene).toHaveAttribute('data-rendered-room',/.+/,{timeout:150000})
 await expect(scene).toHaveAttribute('data-prewarm',/rooms/,{timeout:150000})
 await expect(scene).toHaveAttribute('data-camera-view','eye',{timeout:30000})
 return scene
}
async function frameTimes(page,ms){
 const frame=page.frames().find(f=>f.url().includes('/godot/'))
 await frame.evaluate(()=>{const log=window.__fpsLog=[],native=window.requestAnimationFrame;window.requestAnimationFrame=cb=>native.call(window,t=>{log.push(performance.now());cb(t)})})
 await page.waitForTimeout(ms)
 const log=await frame.evaluate(()=>window.__fpsLog.splice(0))
 return log.slice(1).map((t,i)=>t-log[i]).sort((a,b)=>a-b)
}
const renderer=page=>page.evaluate(()=>{const gl=document.createElement('canvas').getContext('webgl2'),info=gl?.getExtension('WEBGL_debug_renderer_info');return info?String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)):''})

test('first person holds 30 fps on a 4x throttled CPU',async({page,context})=>{
 test.setTimeout(240000)
 test.skip(/swiftshader|llvmpipe|software/i.test(await renderer(page)),'needs a GPU: software WebGL is pixel bound')
 await seed(context,{autoQuality:false})
 await page.goto('/')
 const scene=await ready(page)
 await page.waitForTimeout(2000)
 const cdp=await context.newCDPSession(page)
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
 try{
  await page.waitForTimeout(2000)
  // Walk while measuring: route, damped eye camera and avatar animation are all in the frame.
  const box=await scene.boundingBox()
  await page.touchscreen.tap(box.x+box.width*.72,box.y+box.height*.8)
  const intervals=await frameTimes(page,8000)
  const median=intervals[intervals.length>>1],p95=intervals[Math.floor(intervals.length*.95)]
  console.log(`fps-30: ${intervals.length} frames, median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`)
  expect(intervals.length).toBeGreaterThan(200)
  expect(median).toBeLessThanOrEqual(34)
  expect(p95).toBeLessThanOrEqual(51)
 }finally{await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})}
})

test('a renderer too slow for 30 fps steps the quality down and never back up',async({baseURL})=>{
 test.setTimeout(420000)
 const executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
 const browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,baseURL})
  await seed(context,{autoQuality:true,quality:'balanced'})
  const page=await context.newPage()
  await page.goto('/')
  const scene=await ready(page)
  const levels=[]
  for(let i=0;i<150;i++){
   const value=Number(await scene.getAttribute('data-auto-quality'))
   if(levels.at(-1)!==value)levels.push(value)
   if(value===3)break
   await page.waitForTimeout(1000)
  }
  console.log('auto quality levels',levels.join(' -> '))
  expect(levels.at(-1)).toBe(3)
  for(let i=1;i<levels.length;i++)expect(levels[i]).toBeGreaterThan(levels[i-1])
  await expect(scene).toHaveAttribute('data-quality','economy')
  await expect(scene).toHaveAttribute('data-render-scale','0.68')
  // The low-resolution canvas is real (fewer pixels to shade), and remembered for the next launch.
  const frame=page.frames().find(f=>f.url().includes('/godot/'))
  const height=await frame.evaluate(()=>document.getElementById('canvas').height)
  expect(height).toBeLessThan(844*.75)
  expect(JSON.parse(await page.evaluate(()=>localStorage.getItem('bizim-render-level')))).toMatchObject({quality:'balanced',level:3})
  await page.waitForTimeout(8000)
  await expect(scene).toHaveAttribute('data-auto-quality','3')
 }finally{await browser.close()}
})
