import {networkProxy} from './network.mjs'
import {spawn} from 'node:child_process'
import {mkdir,writeFile,readdir,rm,readFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {chromium} from '@playwright/test'
const label=process.argv[2]||'current',out=resolve('docs/performance/lhci',label)
await mkdir(out,{recursive:true})
const env={...process.env,CHROME_PATH:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',VITE_FIREBASE_API_KEY:'',VITE_FIREBASE_DATABASE_URL:'',VITE_FIREBASE_PROJECT_ID:'',VITE_FIREBASE_APP_ID:'',VITE_BACKEND_ENABLED:'false',PERF_REPORT:out+'/visualizer.html'}
function run(cmd,args){return new Promise((ok,fail)=>{const p=spawn(cmd,args,{env,stdio:'inherit'});p.on('exit',code=>code===0?ok():fail(new Error(`${cmd}: ${code}`)))})}
await run(process.execPath,['scripts/verify-godot.mjs'])
if(!process.env.PERF_SKIP_BUILD)await run('pnpm',['exec','vite','build','--outDir','.perf-dist'])
const assets=await readdir('.perf-dist/assets')
const js=await Promise.all(assets.filter(n=>n.endsWith('.js')).map(async name=>{const data=await readFile('.perf-dist/assets/'+name);return {name,bytes:data.length,gzipBytes:gzipSync(data).length}}))
const html=await readFile('.perf-dist/index.html','utf8'),initialFiles=[...html.matchAll(/(?:src|href)="\/assets\/([^"?]+\.js)"/g)].map(m=>m[1]),initial=js.filter(f=>initialFiles.includes(f.name))
await writeFile(out+'/bundles.json',JSON.stringify({js,initialJS:{files:initialFiles,bytes:initial.reduce((n,f)=>n+f.bytes,0),gzipBytes:initial.reduce((n,f)=>n+f.gzipBytes,0)}},null,2))
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--outDir','.perf-dist','--host','127.0.0.1','--port','4194','--strictPort'],{env,stdio:['ignore','pipe','pipe']})
const ready=new Promise((ok,fail)=>{server.stdout.on('data',data=>{process.stdout.write(data);if(String(data).includes('Local:'))ok()});server.stderr.on('data',data=>process.stderr.write(data));server.once('error',fail);server.once('exit',code=>fail(new Error('Preview exited: '+code)))})
let proxy
try{
 await ready;proxy=await networkProxy()
 if(!process.env.PERF_SKIP_RUNTIME){
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
 try{
 const results=[]
 for(const [network,latency,kbps] of [['Fast3G',562.5,1500],['Slow4G',150,1600]]){
  const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true,hasTouch:true})
  await context.addInitScript(()=>{
   if(window!==parent){window.addEventListener('message',e=>{if(e.data?.type==='bizim-state'&&parent.perfData)parent.perfData.stateMessages++});return}
   localStorage.setItem('bizim-room','PERFTEST01');localStorage.setItem('bizim-person','Ölçüm')
   window.perfData={longTasks:[],frames:[],splash100:null,splashGone:null,commits:0,renders:{},events:[],stateMessages:0}
   // React's commit hook works in production without adding application code.
   const names=new WeakMap()
   window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject:()=>1,onCommitFiberRoot:(_,root)=>{window.perfData.commits++;function visit(f,previous){if(!f)return;if(f!==previous&&(f.flags&1)&&typeof f.type==='function'){let name=names.get(f.type);if(!name){const source=String(f.type);name=source.includes('bizim-data-')&&source.includes('bizim-person')?'App':source.includes('immersive-house')?'HouseScene':source.includes('chat-card')?'ChatPanel':f.type.name||'anonymous';names.set(f.type,name)}window.perfData.renders[name]=(window.perfData.renders[name]||0)+1}if(f!==previous)visit(f.child,f.alternate?.child);visit(f.sibling,previous?.sibling)}visit(root.current,root.current.alternate)},onCommitFiberUnmount:()=>{}}
   new PerformanceObserver(list=>{window.perfData.longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))}).observe({type:'longtask',buffered:true})
   new PerformanceObserver(list=>window.perfData.events.push(...list.getEntries().filter(e=>e.interactionId).map(e=>({id:e.interactionId,duration:e.duration})))).observe({type:'event',buffered:true,durationThreshold:16})
   const save=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='bizim-startup-log'){try{const log=JSON.parse(value).at(-1);if(log?.events.some(e=>e.event==='scene'&&e.value===1)&&!window.perfData.splash100)window.perfData.splash100=performance.now()}catch{}}return save.call(this,key,value)}
   let last;function frame(t){if(last)window.perfData.frames.push({at:t,ms:t-last});last=t;requestAnimationFrame(frame)}requestAnimationFrame(frame)
   new MutationObserver(()=>{const p=document.querySelector('[aria-label="Açılış ilerlemesi"]');if(p?.getAttribute('aria-valuenow')==='100'&&!window.perfData.splash100)window.perfData.splash100=performance.now();if(!document.querySelector('.startup-loader')&&document.querySelector('.godot-scene[data-rendered-room="home"]')&&!window.perfData.splashGone)window.perfData.splashGone=performance.now()}).observe(document,{subtree:true,childList:true,attributes:true})
  })
  const page=await context.newPage(),cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Network.enable')
  proxy.set({latency,kbps})
  for(const mode of ['cold','warm']){
   proxy.reset()
   await page.goto('http://127.0.0.1:4193')
   let error;try{await page.waitForFunction(()=>window.perfData.splashGone,null,{timeout:240000})}catch(e){error=e.message}
   const bytesAtReady=proxy.bytes,start=await page.evaluate(()=>({at:performance.now(),commits:window.perfData.commits,renders:{...window.perfData.renders},stateMessages:window.perfData.stateMessages}))
   await page.waitForTimeout(10000)
   const home=await page.evaluate(start=>{const p=window.perfData,t=p.longTasks.filter(t=>t.start>=start.at),f=p.frames.filter(f=>f.at>=start.at);return {splash100:p.splash100,splashGone:p.splashGone,longTasks:t.length,longTaskMs:t.reduce((n,t)=>n+t.duration,0),fps:f.length/10,frameP95:f.map(f=>f.ms).sort((a,b)=>a-b)[Math.floor(f.length*.95)],reactCommits:p.commits-start.commits,stateMessages:p.stateMessages-start.stateMessages,renders:Object.fromEntries(Object.entries(p.renders).map(([name,n])=>[name,n-(start.renders[name]||0)]).filter(([,n])=>n>0))}},start)
   const tabs=[];let hiddenStateMessages
   if(!error)for(const name of ['Oyunlar','Notlar','Biz','Kedim']){const start=await page.evaluate(()=>performance.now());await page.getByRole('navigation',{name:'Ana menü'}).getByRole('button',{name,exact:true}).click();await page.waitForFunction(()=>!document.querySelector('main [data-perf-pending]'));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));tabs.push({name,ms:await page.evaluate(start=>performance.now()-start,start)});if(name==='Oyunlar'){const count=await page.evaluate(()=>window.perfData.stateMessages);await page.waitForTimeout(1000);hiddenStateMessages=await page.evaluate(count=>window.perfData.stateMessages-count,count)}}
   const visitedStart=await page.evaluate(()=>({at:performance.now(),renders:window.perfData.renders.ChatPanel||0}))
   await page.waitForTimeout(10000)
   const visitedChatRenders=await page.evaluate(start=>(window.perfData.renders.ChatPanel||0)-start.renders,visitedStart)
   const inpCandidateMs=await page.evaluate(()=>Math.max(0,...window.perfData.events.map(e=>e.duration)))
   const result={visitedChatRenders,inpCandidateMs,hiddenStateMessages,network,mode,bytesAtReady,bytesTotal:proxy.bytes,resources:proxy.resources,...home,tabs,error};results.push(result);console.log('PERF',JSON.stringify({...result,resources:undefined,renders:Object.fromEntries(Object.entries(home.renders).filter(([name])=>['App','HouseScene','ChatPanel'].includes(name)))}));await writeFile(out+'/runtime.json',JSON.stringify(results,null,2));if(error)throw new Error(error)
  }
  await context.close()
 }
 }finally{await browser.close()}
 }
 proxy.set(null)
 await rm('.lighthouseci',{recursive:true,force:true})
 for(let sample=0;sample<3;sample++)await run('pnpm',['exec','lhci','collect','--url=http://127.0.0.1:4193','--numberOfRuns=1','--additive=true','--puppeteerScript=scripts/performance/storage.cjs','--settings.formFactor=mobile','--settings.screenEmulation.width=412','--settings.screenEmulation.height=915','--settings.screenEmulation.deviceScaleFactor=2.6','--settings.throttling.cpuSlowdownMultiplier=4','--settings.throttling.rttMs=150','--settings.throttling.throughputKbps=1600','--settings.maxWaitForLoad=240000'])
 await run('pnpm',['exec','lhci','upload','--target=filesystem','--outputDir='+out])
}finally{proxy?.close();server.kill('SIGTERM')}
