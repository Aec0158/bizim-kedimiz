import {test,expect} from '@playwright/test'

const seed=(room,{done=false,joy=95}={})=>({room,done,joy})
async function open(page,{room,done,joy},viewport={width:412,height:915}){
 await page.setViewportSize(viewport)
 await page.addInitScript(({room,done,joy})=>{
  if(window!==parent||sessionStorage.getItem('bugun-seeded'))return
  sessionStorage.setItem('bugun-seeded','1')
  const now=Date.now(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul'}).format(new Date(now))
  localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person','Ahmet');localStorage.removeItem('bizim-bugun-open')
  const pet={name:'Misket',hunger:done?95:22,joy,energy:95,updatedAt:now,actions:{},feedCooldownMs:900000}
  localStorage.setItem(`bizim-data-${room}`,JSON.stringify({pet,houseCare:done?{water:{at:now},litter:{at:now}}:{litter:{at:now}},dailyAnswers:done?{[day]:{Ahmet:'Evet'}}:{}}))
 },{room,done,joy})
 await page.goto('/')
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','home',{timeout:60000})
}

test('Bugün card lists prioritised daily tasks, runs care actions and remembers its state',async({page})=>{
 test.setTimeout(120000)
 await open(page,seed('BUGUN00001'))
 const chip=page.getByRole('button',{name:'Bugün: 3 iş bekliyor'})
 await expect(chip).toHaveAttribute('aria-expanded','false')
 // Collapsed, the chip floats inside the scene and the house stays fully on screen.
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

test('tapping the cat pets it; feed, sleep and play run from the Bugün quick care row',async({page})=>{
 test.setTimeout(150000)
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.addInitScript(()=>localStorage.setItem('bizim-experience',JSON.stringify({lighting:'day',motion:false,quality:'economy',cameraMode:'plan'})))
 await open(page,seed('BUGUN00003',{joy:25}),{width:390,height:844})
 // The old Sev/Besle/Oyna/Uyut buttons under the house are gone.
 await expect(page.locator('.care-dock')).toHaveCount(0)
 const pet=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('bizim-data-BUGUN00003')).pet)
 const canvas=page.frameLocator('.godot-scene iframe').locator('canvas')
 const scene=await canvas.boundingBox()
 // The stationary Misket in the default Salon is on the front half of the rug.
 const tapCat=()=>canvas.click({position:{x:scene.width*.41,y:scene.height*.59}})
 const before=(await pet()).careCount||0
 // A tap on the cat is the real Sev care action: cooldown, saved care and a purr with a heart.
 await Promise.all([
  expect(page.locator('.app-toast')).toContainText('Kediyi okşadın'),
  expect(page.locator('.cat-speech')).toContainText('Mırr…'),
  tapCat(),
 ])
 await expect.poll(async()=>(await pet()).careCount).toBe(before+1)
 expect((await pet()).actions.pet).toBeGreaterThan(Date.now())
 // While Sev cools down a tap only purrs: nothing is spent.
 await tapCat()
 await expect(page.locator('.cat-speech')).toContainText('sonra yine sevebilirsin')
 await page.waitForTimeout(500)
 expect((await pet()).careCount).toBe(before+1)
 // Bugün: the quick care row is always there, with cooldowns and the Kiler stock line.
 await page.getByRole('button',{name:/^Bugün:/}).click()
 const care=page.getByRole('group',{name:'Hızlı kedi bakımı'})
 await expect(care.getByRole('button')).toHaveCount(4)
 // Sev stays in Bugün as the keyboard / screen-reader path; it shares the cat tap's cooldown.
 await expect(care.getByRole('button',{name:/^Sev · .+ sonra$/})).toBeDisabled()
 for(const button of await care.getByRole('button').all()){const box=await button.boundingBox();expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44)}
 await care.getByRole('button',{name:'Besle',exact:true}).click()
 // The sheet steps aside so the walk to the bowl stays visible; the cat feeds in the kitchen.
 await expect(page.getByRole('region',{name:'Bugün yapılacaklar'})).toHaveCount(0)
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','feed',{timeout:30000})
 await expect(page.locator('.app-toast')).toContainText('Kediyi besledin',{timeout:30000})
 await expect.poll(async()=>(await pet()).careCount,{timeout:15000}).toBe(before+2)
 await page.getByRole('button',{name:/^Bugün:/}).click()
 await expect(care.getByRole('button',{name:/^Besle · .+ sonra$/})).toBeDisabled()
 await care.getByRole('button',{name:'Uyut',exact:true}).click()
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','sleep',{timeout:30000})
 await expect(page.locator('.app-toast')).toContainText('Kediyi dinlendirdin',{timeout:30000})
 await expect.poll(async()=>(await pet()).careCount,{timeout:15000}).toBe(before+3)
 // Oyna leads to the games, as the old button did.
 await page.getByRole('button',{name:/^Bugün:/}).click()
 await care.getByRole('button',{name:'Oyna',exact:true}).click()
 await expect(page.locator('.mobile-dock button[aria-current=page]')).toContainText('Oyunlar')
})
