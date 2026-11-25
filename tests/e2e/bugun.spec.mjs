import {test,expect} from '@playwright/test'

const seed=(room,{done=false}={})=>({room,done})
async function open(page,{room,done},viewport={width:412,height:915}){
 await page.setViewportSize(viewport)
 await page.addInitScript(({room,done})=>{
  if(window!==parent||sessionStorage.getItem('bugun-seeded'))return
  sessionStorage.setItem('bugun-seeded','1')
  const now=Date.now(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul'}).format(new Date(now))
  localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person','Ahmet');localStorage.removeItem('bizim-bugun-open')
  const pet={name:'Misket',hunger:done?95:22,joy:95,energy:95,updatedAt:now,actions:{},feedCooldownMs:900000}
  localStorage.setItem(`bizim-data-${room}`,JSON.stringify({pet,houseCare:done?{water:{at:now},litter:{at:now}}:{litter:{at:now}},dailyAnswers:done?{[day]:{Ahmet:'Evet'}}:{}}))
 },{room,done})
 await page.goto('/')
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','home',{timeout:60000})
}

test('Bugün card lists prioritised daily tasks, runs care actions and remembers its state',async({page})=>{
 test.setTimeout(120000)
 await open(page,seed('BUGUN00001'))
 const chip=page.getByRole('button',{name:'Bugün: 3 iş bekliyor'})
 await expect(chip).toHaveAttribute('aria-expanded','false')
 // Collapsed, the chip shares the streak row and the 3D house stays fully on screen.
 const house=await page.locator('.godot-scene').boundingBox()
 expect(house.y+house.height).toBeLessThanOrEqual(915)
 expect(house.height).toBeGreaterThan(300)
 await chip.click()
 const sheet=page.getByRole('region',{name:'Bugün yapılacaklar'})
 await expect(sheet.getByRole('listitem')).toHaveCount(3)
 await expect(sheet.getByRole('listitem').first()).toContainText('Misket acıktı')
 await expect(sheet.getByRole('listitem').nth(1)).toContainText('Su kabını tazele')
 await expect(sheet.getByRole('listitem').nth(2)).toContainText('Günün sorusu seni bekliyor')
 for(const button of await sheet.getByRole('button').all()){const box=await button.boundingBox();expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44)}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await sheet.getByRole('button',{name:'Tazele · Su kabını tazele'}).click()
 await expect(page.locator('.app-toast')).toContainText('Su kabı tazelendi.')
 await expect(sheet.getByRole('listitem')).toHaveCount(2)
 await page.screenshot({path:'test-results/bugun-open.png'})
 // Open state survives a reload on this device.
 await page.reload()
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','home',{timeout:60000})
 await expect(page.getByRole('region',{name:'Bugün yapılacaklar'})).toBeVisible()
 await page.getByRole('button',{name:'Bugün listesini kapat'}).focus()
 await page.keyboard.press('Escape')
 await expect(page.getByRole('region',{name:'Bugün yapılacaklar'})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Bugün: 2 iş bekliyor'})).toBeFocused()
 await page.reload()
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','home',{timeout:60000})
 await expect(page.getByRole('button',{name:'Bugün: 2 iş bekliyor'})).toHaveAttribute('aria-expanded','false')
 // The daily question row jumps to İkiniz için.
 await page.getByRole('button',{name:'Bugün: 2 iş bekliyor'}).click()
 await page.getByRole('button',{name:'Yanıtla · Günün sorusu seni bekliyor'}).click()
 await expect(page.getByRole('heading',{name:/İkiniz için/})).toBeVisible()
 await expect(page.getByRole('textbox',{name:'Günün sorusuna cevabın'})).toBeVisible()
})

test('Bugün card shows a calm all-done state on a small phone',async({page})=>{
 test.setTimeout(90000)
 await open(page,seed('BUGUN00002',{done:true}),{width:360,height:800})
 const chip=page.getByRole('button',{name:'Bugün: her şey tamam'})
 await expect(chip).toBeVisible()
 const house=await page.locator('.godot-scene').boundingBox()
 expect(house.y+house.height).toBeLessThanOrEqual(800)
 await chip.click()
 await expect(page.getByRole('region',{name:'Bugün yapılacaklar'})).toContainText('Bugün her şey tamam')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.getByRole('button',{name:'Bugün listesini kapat'}).click()
 await expect(chip).toHaveAttribute('aria-expanded','false')
})
