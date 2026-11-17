import {spawn} from 'node:child_process'
import {chromium} from '@playwright/test'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
try{for(const [label,dir] of [['before','.perf-dist'],['after','dist']]){
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--outDir',dir,'--host','127.0.0.1','--port','4199','--strictPort'],{stdio:'ignore'})
 try{
  for(let n=0;n<100;n++){try{if((await fetch('http://127.0.0.1:4199')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
  const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,serviceWorkers:'block'})
  await context.addInitScript(()=>{const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[1794920400000]))}static now(){return 1794920400000}};localStorage.setItem('bizim-room','PERFTEST01');localStorage.setItem('bizim-person','Ölçüm');localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',lamps:'off',quality:'balanced'}))})
  const page=await context.newPage();await page.goto('http://127.0.0.1:4199');await page.waitForFunction(()=>document.querySelector('.godot-scene[data-rendered-room="home"]'),null,{timeout:120000});await page.waitForFunction(()=>!document.querySelector('.startup-loader'))
  await mkdir('docs/performance/visual/'+label,{recursive:true})
  for(const name of ['Kedim','Oyunlar','Notlar','Biz','Diğer']){
   await page.getByRole('navigation',{name:'Ana menü'}).getByRole('button',{name,exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-perf-pending]'));await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(600)
   await page.screenshot({path:`docs/performance/visual/${label}/${name}.png`,animations:'disabled',mask:[page.locator('.house-view')],fullPage:true})
  }
  await context.close()
 }finally{server.kill();await new Promise(r=>server.once('exit',r))}
}}finally{await browser.close()}
