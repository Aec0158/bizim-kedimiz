import {chromiumArgs} from './chromium-options.mjs'
import {test,expect} from '@playwright/test'
test.use({viewport:{width:390,height:844},launchOptions:{args:chromiumArgs('--enable-unsafe-swiftshader')}})
test('demo tower and catch load GLBs without console errors and reuse cached models',async({page})=>{
 const errors=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 page.on('request',r=>{if(r.url().endsWith('.glb')&&r.url().includes('/models/games/'))requests.push(r.url())})
 await page.addInitScript(()=>{localStorage.setItem('bizim-person','Oyun');localStorage.setItem('bizim-room','DEMO1234')})
 await page.goto('/')
 await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click()
 const start=async name=>{await page.locator('.game-card').filter({hasText:name}).getByRole('button',{name:'Oyna',exact:true}).click();await expect(page.locator('.webgl-game canvas')).toBeVisible();await expect.poll(()=>page.locator('.webgl-game').getAttribute('data-models-loaded')).not.toBeNull()}
 await start('Pati kulesi')
 await page.getByRole('button',{name:'Tuğlayı bırak',exact:true}).click()
 await expect(page.locator('.webgl-game').getByRole('alert')).toHaveCount(0)
 await page.getByRole('button',{name:'✕ Çık',exact:true}).click()
 const count=requests.length
 await start('Pati kulesi')
 expect(requests.length).toBe(count)
 await page.getByRole('button',{name:'✕ Çık',exact:true}).click()
 await start('Oyuncağı yakala')
 expect(requests.some(url=>url.includes('/catch/'))).toBe(true)
 expect(errors).toEqual([])
})
test('demo tower remains playable when GLB loading fails',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/models/games/**/*.glb',r=>r.fulfill({status:404,body:'missing'}))
 await page.addInitScript(()=>{localStorage.setItem('bizim-person','Oyun');localStorage.setItem('bizim-room','DEMO1234')})
 await page.goto('/')
 await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click()
 await page.locator('.game-card').filter({hasText:'Pati kulesi'}).getByRole('button',{name:'Oyna',exact:true}).click()
 await expect(page.locator('.webgl-game canvas')).toBeVisible()
 await expect(page.getByRole('button',{name:'Tuğlayı bırak',exact:true})).toBeEnabled()
 await page.getByRole('button',{name:'Tuğlayı bırak',exact:true}).click()
 expect(errors).toEqual([])
})
