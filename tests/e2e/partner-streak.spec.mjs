import {test,expect} from '@playwright/test'
import {openToday} from './house-helpers.mjs'
test('partner streak stays compact at home and explains both daily contributions',async({page})=>{
 test.setTimeout(90000)
 await page.setViewportSize({width:390,height:844})
 await page.addInitScript(()=>{
  if(window!==parent)return
  localStorage.setItem('bizim-room','STREAK0001');localStorage.setItem('bizim-person','Ahmet')
  const now=Date.now(),careLog=[{id:'1',actorUid:'a',actor:'Ahmet',action:'pet',at:now-86400000},{id:'2',actorUid:'b',actor:'Eda',action:'feed',at:now-86400000},{id:'3',actorUid:'a',actor:'Ahmet',action:'sleep',at:now},{id:'4',actorUid:'b',actor:'Eda',action:'pet',at:now}]
  localStorage.setItem('bizim-data-STREAK0001',JSON.stringify({members:{ownerUid:'a',partnerUid:'b'},profiles:{a:{name:'Ahmet'},b:{name:'Eda'}},careLog,pet:{name:'Misket',hunger:80,joy:80,energy:80,updatedAt:now,actions:{feed:now+900000},feedCooldownMs:900000}}))
 })
 await page.goto('/')
 const scene=page.locator('.godot-scene')
 await expect(scene).toHaveAttribute('data-rendered-room','home',{timeout:60000})
 // The streak now lives inside the Bugün sheet (the home screen keeps only the Bugün chip).
 await openToday(page)
 const streak=page.getByRole('region',{name:'Partnerle günlük seri'})
 await expect(streak).toContainText('2 günlük seri');await expect(streak).toContainText('Bugün tamam')
 await streak.getByRole('button').click()
 await expect(streak).toContainText('Her gün ikiniz de en az bir bakım yapın.')
 await page.screenshot({path:'test-results/partner-streak-mobile.png'})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await streak.getByRole('button').click()
 await expect(page.getByRole('button',{name:/Besle/}).first()).toBeVisible()
})

test('opening screen uses the real game cat and keeps actual progress visible',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await page.addInitScript(()=>{localStorage.setItem('bizim-room','OPENING001');localStorage.setItem('bizim-person','Ahmet')})
 await page.route('**/godot/launcher-*.html',route=>route.fulfill({contentType:'text/html',body:'<script>parent.postMessage({type:"bizim-3d",action:"boot"},location.origin)</script>'}))
 await page.goto('/')
 const loader=page.getByRole('dialog',{name:'Evimiz yükleniyor'})
 await expect(loader).toBeVisible();await expect(loader.getByRole('heading',{name:'Birlikte, aynı evde.'})).toBeVisible()
 await expect(loader.getByRole('img',{name:'Oyundaki Misket'})).toHaveAttribute('src','/brand/misket.png')
 await expect(loader.getByRole('progressbar')).toBeVisible()
 await page.screenshot({path:'test-results/opening-real-misket-mobile.png'})
})

test('old feeding saves show 15-minute eligibility in the Bugün quick care row',async({page})=>{
 test.setTimeout(90000)
 await page.addInitScript(()=>{
  if(window!==parent)return
  const now=Date.now()
  localStorage.setItem('bizim-room','FEED150001');localStorage.setItem('bizim-person','Ahmet')
  localStorage.setItem('bizim-data-FEED150001',JSON.stringify({pet:{name:'Misket',hunger:70,joy:80,energy:80,updatedAt:now-16*60000,actions:{feed:now-16*60000+3600000}}}))
 })
 await page.goto('/')
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','home',{timeout:60000})
 await expect((await openToday(page)).getByRole('button',{name:'Besle',exact:true})).toBeEnabled()
})
