import {spawn} from 'node:child_process'
import {chromium} from '@playwright/test'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
const port=Number(process.env.PERF_VISUAL_PORT||4493)
const runs=process.env.PERF_VISUAL_BASELINE_DIST?[['before',process.env.PERF_VISUAL_BASELINE_DIST],['after','dist']]:[['after','dist']]
try{for(const [label,dir] of runs){
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--outDir',dir,'--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:['ignore','pipe','pipe']})
 const ready=new Promise((ok,fail)=>{server.stdout.on('data',data=>{if(String(data).includes('Local:'))ok()});server.stderr.on('data',data=>process.stderr.write(data));server.once('error',fail);server.once('exit',code=>fail(new Error('Visual preview exited: '+code)))})
 try{
  await ready
  const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,serviceWorkers:'block'})
  await context.addInitScript(()=>{const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[1794920400000]))}static now(){return 1794920400000}};localStorage.setItem('bizim-room','PERFTEST01');localStorage.setItem('bizim-person','Ölçüm');localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',lamps:'off',quality:'balanced'}))})
  const page=await context.newPage();await page.goto('http://127.0.0.1:'+port);await page.waitForFunction(()=>document.querySelector('.godot-scene[data-rendered-room="home"]'),null,{timeout:120000});await page.waitForFunction(()=>!document.querySelector('.startup-loader'))
  await mkdir('docs/performance/visual/'+label,{recursive:true})
  for(const name of ['Kedim','Oyunlar','Notlar','Biz','Diğer']){
   await page.getByRole('navigation',{name:'Ana menü'}).getByRole('button',{name,exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-perf-pending]'));await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(600)
   await page.screenshot({path:`docs/performance/visual/${label}/${name}.png`,animations:'disabled',mask:[page.locator('.house-view')],fullPage:true})
  }
  await context.close()
 }finally{if(server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r))}}
}}finally{await browser.close()}
