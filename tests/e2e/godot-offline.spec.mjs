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
 const options={headless:true,viewport:{width:390,height:844},...(existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{})}
 let context
 try{
  context=await chromium.launchPersistentContext(profile,options)
  let page=await context.newPage()
  await page.goto('http://127.0.0.1:4173/')
  await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click()
  await page.getByLabel('E-posta adresin').fill(`reopen-${Date.now()}@example.com`)
  await page.getByLabel('Şifren').fill('Test12345!')
  await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click()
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
  await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'})
  await expect(page.getByAltText('Evimizin cihazda saklanan son görünümü')).toBeVisible({timeout:15000})
  await page.screenshot({path:'test-results/home-reopen-preview.png'})
  const scene=page.locator('.godot-scene')
  await expect(scene).toHaveAttribute('data-renderer','godot-3d',{timeout:45000})
  await page.locator('.house-compass button').filter({hasText:'Mutfak'}).click()
  await expect(scene).toHaveAttribute('data-rendered-room','feed',{timeout:6500})
  const after=await page.evaluate(async()=>{const cache=await caches.open('bizim-godot-immutable-v1');return(await cache.keys()).map(r=>r.url).sort()})
  expect(after).toEqual(before)
 }finally{await context?.close();await rm(profile,{recursive:true,force:true})}
})
