// Frame pacing of the Godot house on a throttled "low-end phone" proxy.
//
//   FPS_DISTS=before:<dist>,after:<dist> node scripts/performance/fps.mjs <label>
//   (or FPS_DIST=<dist> for a single build, named "current")
//
// Serves demo builds (no Firebase) and opens them at 390x844 in Chromium with the CPU throttled over
// CDP. A saved local character makes the house the normal app's "personal" world. Several builds are
// measured interleaved (same scenario back to back), so a busy machine slows both alike.
// Engine frames are timed inside the Godot iframe by wrapping its requestAnimationFrame: the interval
// between two engine frame starts is what the user sees (CPU work, WebGL submission and the 30 fps
// pacing gate together); "work" is the time spent inside the engine's frame callback.
//
// FPS_GL=gpu (default) uses the machine's GPU: a CPU-bound low-end proxy. FPS_GL=swiftshader forces
// software WebGL: a fill-rate-bound worst case (every pixel is shaded on the CPU).
// Scenarios (FPS_SCENARIOS): <view>-<quality>[-auto], view = inside | firstperson | plan; `-auto` turns
// the automatic quality steps on (otherwise the chosen quality is measured as is).
// Output: FPS_OUTPUT_DIR/<label>.json (default: test-results/fps-30) and a table on stdout.
import {spawn} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from '@playwright/test'
import {defaultAvatar} from '../../functions/world/appearance.js'

const label=process.argv[2]||'current'
const builds=(process.env.FPS_DISTS||`current:${process.env.FPS_DIST||'.fps-dist'}`).split(',').map((entry,index)=>{const [name,...path]=entry.split(':');return {name,dist:path.join(':'),port:Number(process.env.FPS_PORT||4196)+index}})
const seconds=Number(process.env.FPS_SECONDS||10)
const rates=(process.env.FPS_RATES||'4,6').split(',').map(Number)
const dprs=(process.env.FPS_DPR||'2,3').split(',').map(Number)
const scenarios=(process.env.FPS_SCENARIOS||'inside-economy,inside-balanced,plan-economy').split(',')
const gl=process.env.FPS_GL||'gpu'
const out=resolve(process.env.FPS_OUTPUT_DIR||'test-results/fps-30')
await mkdir(out,{recursive:true})

const servers=await Promise.all(builds.map(async build=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--outDir',build.dist,'--host','127.0.0.1','--port',String(build.port),'--strictPort'],{stdio:['ignore','pipe','pipe']})
 await new Promise((ok,fail)=>{server.stdout.on('data',data=>{if(String(data).includes('Local:'))ok()});server.once('exit',code=>fail(new Error('preview exited '+code)))})
 return server
}))

const stats=list=>{
 const sorted=[...list].sort((a,b)=>a-b),at=p=>sorted[Math.min(sorted.length-1,Math.floor(p*sorted.length))]
 const mean=list.reduce((a,b)=>a+b,0)/Math.max(1,list.length)
 return {frames:list.length,medianMs:+at(.5).toFixed(1),p95Ms:+at(.95).toFixed(1),meanMs:+mean.toFixed(1),fps:+(1000/mean).toFixed(1),over50ms:list.filter(v=>v>50).length,over100ms:list.filter(v=>v>100).length}
}

async function measure(browser,{build,scenario,rate,dpr}){
 const [view,quality,auto]=scenario.split('-')
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:dpr,isMobile:true,hasTouch:true})
 const look=defaultAvatar()
 await context.addInitScript(({quality,view,look,auto})=>{
  if(window!==parent)return
  localStorage.setItem('bizim-person','Olcum');localStorage.setItem('bizim-room','FPSTEST001')
  localStorage.setItem('bizim-avatars-FPSTEST001',JSON.stringify({Olcum:{...look,version:1,updatedAt:1}}))
  localStorage.setItem('bizim-experience',JSON.stringify({motion:true,lighting:'day',lamps:'off',quality,cameraMode:view==='plan'?'plan':'inside',firstPerson:view==='firstperson',autoQuality:auto==='auto'}))
 },{quality,view,look,auto})
 const page=await context.newPage()
 try{
  await page.goto(`http://127.0.0.1:${build.port}/`)
  const scene=page.locator('.godot-scene')
  await scene.waitFor({timeout:90000})
  await page.waitForFunction(()=>document.querySelector('.godot-scene')?.dataset.renderedRoom,null,{timeout:180000})
  await page.waitForFunction(()=>document.querySelector('.godot-scene')?.dataset.prewarm,null,{timeout:180000}).catch(()=>{})
  await page.waitForTimeout(2500)
  const cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate})
  // With automatic quality on, give it time to settle (it judges 1 s windows for 4 s, then waits 5 s).
  await page.waitForTimeout(Number(process.env.FPS_WARM||(auto==='auto'?45:2))*1000)
  const frame=page.frames().find(f=>f.url().includes('/godot/'))
  await frame.evaluate(()=>{
   const log=window.__fpsLog=[],native=window.requestAnimationFrame
   window.requestAnimationFrame=cb=>native.call(window,t=>{const start=performance.now();try{cb(t)}finally{log.push([start,performance.now()-start])}})
  })
  // A walk in the middle of the window: route, avatar animation and camera follow are in the cost.
  const box=await scene.boundingBox()
  await page.waitForTimeout(seconds*500)
  await page.touchscreen.tap(box.x+box.width*.72,box.y+box.height*.8)
  await page.waitForTimeout(seconds*500)
  const log=await frame.evaluate(()=>window.__fpsLog.splice(0))
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})
  const intervals=log.slice(1).map(([start],i)=>start-log[i][0]),work=log.map(([,ms])=>ms)
  const dataset=await scene.evaluate(el=>({mode:el.dataset.cameraMode,view:el.dataset.cameraView||'',quality:el.dataset.quality||'',scale:el.dataset.renderScale||'',autoLevel:el.dataset.autoQuality||''}))
  const canvas=await frame.evaluate(()=>{const c=document.getElementById('canvas');return `${c.width}x${c.height}`})
  return {build:build.name,scenario,rate,dpr,...dataset,canvas,interval:stats(intervals),engineWork:stats(work)}
 }finally{await context.close()}
}

const args=['--no-sandbox','--enable-unsafe-swiftshader',...(gl==='swiftshader'?['--use-angle=swiftshader']:[])]
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',args})
const results=[]
let renderer=''
try{
 const probe=await browser.newPage()
 renderer=await probe.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2'),i=g?.getExtension('WEBGL_debug_renderer_info');return i?String(g.getParameter(i.UNMASKED_RENDERER_WEBGL)):''})
 await probe.close()
 console.log('WebGL:',renderer)
 for(const scenario of scenarios)for(const rate of rates)for(const dpr of dprs)for(const build of builds){
  if(scenario.startsWith('firstperson')&&build.name==='before')continue
  try{
   const result=await measure(browser,{build,scenario,rate,dpr})
   results.push(result)
   console.log(`${build.name.padEnd(7)} ${scenario.padEnd(26)} cpu×${rate} dpr${dpr}  median ${result.interval.medianMs} ms  p95 ${result.interval.p95Ms} ms  ${result.interval.fps} fps  >50ms ${result.interval.over50ms}/${result.interval.frames}  work ${result.engineWork.medianMs} ms  ${result.canvas} ${result.quality} L${result.autoLevel}`)
  }catch(error){console.log(`${build.name} ${scenario} cpu×${rate} dpr${dpr} failed: ${error.message}`);results.push({build:build.name,scenario,rate,dpr,error:error.message})}
 }
}finally{await browser.close();for(const server of servers)server.kill()}
await writeFile(`${out}/${label}.json`,JSON.stringify({label,date:new Date().toISOString(),browser:'system /usr/bin/chromium (headless)',webgl:renderer,seconds,results},null,2)+'\n')
