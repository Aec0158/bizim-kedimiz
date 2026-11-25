import {chromiumArgs} from './chromium-options.mjs'
import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
const GODOT_ENTRY='/godot/'+JSON.parse(readFileSync('src/godotBundle.json','utf8')).entry
import {chromium} from '@playwright/test'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {existsSync} from 'node:fs'

test('installed game reopens offline with the same cached 3D engine',async({page,context})=>{
 test.setTimeout(90000)
 await page.goto(GODOT_ENTRY)
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:45000})
 await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready})
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
 // The controlled reload stores content-addressed WASM, JS and PCK files.
 await page.reload()
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:45000})
 const cached=await page.evaluate(async()=>{const cache=await caches.open('bizim-godot-immutable-v1');return(await cache.keys()).map(r=>new URL(r.url).pathname)})
 expect(cached.some(path=>/engine-.*\.wasm$/.test(path))).toBe(true)
 expect(cached.some(path=>/home-.*\.pck$/.test(path))).toBe(true)
 await context.setOffline(true)
 try{
  await page.reload()
  await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:45000})
 }finally{await context.setOffline(false)}
})

test('closing the entire browser preserves the installed home, preview and offline room changes',async()=>{
 test.setTimeout(120000)
 const profile=await mkdtemp(join(tmpdir(),'bizim-home-reopen-'))
 const options={headless:true,args:chromiumArgs(),viewport:{width:390,height:844},baseURL:test.info().project.use.baseURL,...(existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{})}
 let context
 try{
  context=await chromium.launchPersistentContext(profile,options)
  let page=await context.newPage()
  await page.goto('/')
  await page.getByLabel('Sana nasıl seslenelim?').fill('Misket')
  await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click()
  await expect(page.locator('.godot-scene')).toHaveAttribute('data-renderer','godot-3d',{timeout:45000})
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>key.startsWith('bizim-home-preview-v1:')))
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  const before=await page.evaluate(async()=>{const cache=await caches.open('bizim-godot-immutable-v1');return(await cache.keys()).map(r=>r.url).sort()})
  expect(before.some(url=>url.includes('launcher-'))).toBe(true)
  await context.close()
  context=await chromium.launchPersistentContext(profile,options)
  await context.setOffline(true)
  page=await context.newPage()
  await page.goto('/',{waitUntil:'domcontentloaded'})
  await expect(page.getByRole('dialog',{name:'Evimiz yükleniyor'})).toBeVisible({timeout:15000})
  await page.screenshot({path:'test-results/home-reopen-preview.png'})
  const scene=page.locator('.godot-scene')
  await expect(scene).toHaveAttribute('data-renderer','godot-3d',{timeout:45000})
  await page.locator('.house-compass button').filter({hasText:'Mutfak'}).click()
  await expect(scene).toHaveAttribute('data-rendered-room','feed',{timeout:6500})
  const after=await page.evaluate(async()=>{const cache=await caches.open('bizim-godot-immutable-v1');return(await cache.keys()).map(r=>r.url).sort()})
  expect(after).toEqual(before)
 }finally{await context?.close();await rm(profile,{recursive:true,force:true})}
})

test('unvisited lazy screens load offline and notes keep their draft between tabs',async({page,context})=>{
 test.setTimeout(120000)
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','OFFLINE001');localStorage.setItem('bizim-person','Deneme')})
 await page.goto('/')
 await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:90000})
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
 await context.setOffline(true)
 const dock=page.getByRole('navigation',{name:'Ana menü'})
 await dock.getByRole('button',{name:'Oyunlar',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Oyun alanı',exact:true})).toBeVisible()
 await dock.getByRole('button',{name:'Notlar',exact:true}).click()
 const input=page.getByPlaceholder('Ona küçük bir not bırak…')
 await input.fill('Kaybolmayan taslak')
 await dock.getByRole('button',{name:'Biz',exact:true}).click()
 await dock.getByRole('button',{name:'Notlar',exact:true}).click()
 await expect(input).toHaveValue('Kaybolmayan taslak')
 await dock.getByRole('button',{name:'Kedim',exact:true}).click()
 await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 await expect(page.locator('.room-designer')).toBeVisible()
})
