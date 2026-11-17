import {spawn} from 'node:child_process'
import {mkdir,writeFile,readdir,stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from '@playwright/test'
const label=process.argv[2]||'current',out=resolve('docs/performance/lhci',label)
await mkdir(out,{recursive:true})
const env={...process.env,VITE_FIREBASE_API_KEY:'',VITE_FIREBASE_DATABASE_URL:'',VITE_FIREBASE_PROJECT_ID:'',VITE_FIREBASE_APP_ID:'',VITE_BACKEND_ENABLED:'false',PERF_REPORT:out+'/visualizer.html'}
function run(cmd,args){return new Promise((ok,fail)=>{const p=spawn(cmd,args,{env,stdio:'inherit'});p.on('exit',code=>code===0?ok():fail(new Error(`${cmd}: ${code}`)))})}
await run('pnpm',['build'])
const assets=await readdir('dist/assets');await writeFile(out+'/bundles.json',JSON.stringify(await Promise.all(assets.filter(n=>n.endsWith('.js')).map(async name=>({name,bytes:(await stat('dist/assets/'+name)).size}))),null,2))
const server=spawn('pnpm',['exec','vite','preview','--host','127.0.0.1','--port','4193','--strictPort'],{env,stdio:'inherit'})
try{
 for(let n=0;n<100;n++){try{if((await fetch('http://127.0.0.1:4193')).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
 try{
 const results=[]
 for(const [network,latency,kbps] of [['Fast3G',150,1600],['Slow4G',150,1600]]){
  const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true,hasTouch:true})
  await context.addInitScript(()=>{
   localStorage.setItem('bizim-room','PERFTEST01');localStorage.setItem('bizim-person','Ölçüm')
   window.perfData={longTasks:[],frames:[],splash100:null,splashGone:null,commits:0}
   // React's commit hook works in production without adding application code.
   window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject:()=>1,onCommitFiberRoot:()=>window.perfData.commits++,onCommitFiberUnmount:()=>{}}
   new PerformanceObserver(list=>{window.perfData.longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))}).observe({type:'longtask',buffered:true})
   let last;function frame(t){if(last)window.perfData.frames.push({at:t,ms:t-last});last=t;requestAnimationFrame(frame)}requestAnimationFrame(frame)
   new MutationObserver(()=>{const p=document.querySelector('[aria-label="Açılış ilerlemesi"]');if(p?.getAttribute('aria-valuenow')==='100'&&!window.perfData.splash100)window.perfData.splash100=performance.now();if(!document.querySelector('.startup-loader')&&document.querySelector('.godot-scene[data-rendered-room="home"]')&&!window.perfData.splashGone)window.perfData.splashGone=performance.now()}).observe(document,{subtree:true,childList:true,attributes:true})
  })
  const page=await context.newPage(),cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:kbps*1000/8,uploadThroughput:750*1000/8})
  for(const mode of ['cold','warm']){
   let bytes=0;cdp.on('Network.loadingFinished',count);function count(e){bytes+=e.encodedDataLength}
   await page.goto('http://127.0.0.1:4193')
   let error;try{await page.waitForFunction(()=>window.perfData.splashGone,null,{timeout:240000})}catch(e){error=e.message}
   const bytesAtReady=bytes,start=await page.evaluate(()=>({at:performance.now(),commits:window.perfData.commits}))
   await page.waitForTimeout(10000)
   const home=await page.evaluate(start=>{const p=window.perfData,t=p.longTasks.filter(t=>t.start>=start.at),f=p.frames.filter(f=>f.at>=start.at);return {splash100:p.splash100,splashGone:p.splashGone,longTasks:t.length,longTaskMs:t.reduce((n,t)=>n+t.duration,0),fps:f.length/10,frameP95:f.map(f=>f.ms).sort((a,b)=>a-b)[Math.floor(f.length*.95)],reactCommits:p.commits-start.commits}},start)
   const tabs=[]
   if(!error)for(const name of ['Oyunlar','Notlar','Biz','Kedim']){const start=await page.evaluate(()=>performance.now());await page.getByRole('navigation',{name:'Ana menü'}).getByRole('button',{name,exact:true}).click();await page.waitForFunction(()=>!document.querySelector('main [data-perf-pending]'));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));tabs.push({name,ms:await page.evaluate(start=>performance.now()-start,start)})}
   const result={network,mode,bytesAtReady,bytesTotal:bytes,...home,tabs,error};results.push(result);console.log('PERF',JSON.stringify(result));await writeFile(out+'/runtime.json',JSON.stringify(results,null,2));cdp.off('Network.loadingFinished',count)
  }
  await context.close()
 }
 }finally{await browser.close()}
 await run('pnpm',['exec','lhci','collect','--url=http://127.0.0.1:4193','--numberOfRuns=3','--puppeteerScript=scripts/performance/storage.cjs','--settings.chromeFlags=--no-sandbox --headless --enable-unsafe-swiftshader','--settings.chromePath=/usr/bin/chromium','--settings.formFactor=mobile','--settings.screenEmulation.width=412','--settings.screenEmulation.height=915','--settings.screenEmulation.deviceScaleFactor=2.6','--settings.throttling.cpuSlowdownMultiplier=4','--settings.throttling.rttMs=150','--settings.throttling.throughputKbps=1600','--settings.maxWaitForLoad=240000'])
 await run('pnpm',['exec','lhci','upload','--target=filesystem','--outputDir='+out])
}finally{server.kill('SIGTERM')}
