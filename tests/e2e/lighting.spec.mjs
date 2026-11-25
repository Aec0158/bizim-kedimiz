import {test,expect} from '@playwright/test'
test.use({viewport:{width:390,height:844},launchOptions:{args:['--enable-unsafe-swiftshader']}})
// Light and lamp toggles live in the room gear menu; it is closed again before each measurement.
async function tool(page,name){const menu=page.locator('.room-scene-tools .experience-settings');if(!await menu.evaluate(d=>d.open))await page.getByLabel('Oda ayarlarını aç').click();await page.getByRole('button',{name,exact:true}).click();await page.keyboard.press('Escape');await expect(menu).toHaveJSProperty('open',false)}
// Measure rendered surfaces, so changing only a setting label cannot pass this regression.
async function roomBrightness(page){
 const room=page.locator('.house-webgl');await room.scrollIntoViewIfNeeded();await page.waitForTimeout(800)
 const image=await room.screenshot()
 return page.evaluate(async base64=>{
  const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode()
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
  const pixels=ctx.getImageData(Math.floor(c.width*.3),Math.floor(c.height*.4),Math.floor(c.width*.35),Math.floor(c.height*.2)).data
  let sum=0;for(let i=0;i<pixels.length;i+=4)sum+=pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722
  return sum/(pixels.length/4)
 },image.toString('base64'))
}
test('gündüz, gün batımı ve lambalar oda yüzeylerini gerçekten aydınlatır',async({page})=>{
 test.setTimeout(120000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{if(!localStorage.getItem('bizim-experience'))localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',lamps:'off',quality:'economy'}))})
 await page.goto('/');await page.waitForURL(/app-/)
 await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click()
 await page.getByLabel('E-posta adresin').fill(`lighting-${Date.now()}@example.com`)
 await page.getByLabel('Şifren').fill('Test12345!');await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue('Test12345!')
 await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click()
 await page.getByLabel('Sana nasıl seslenelim?').fill('Işık')
 await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click()
 const room=page.locator('.house-webgl');await expect(room).toHaveAttribute('data-renderer','godot-3d',{timeout:45000})
 const day=await roomBrightness(page)
 await tool(page,'Oda ışığını değiştir')
 const sunset=await roomBrightness(page)
 await tool(page,'Oda ışığını değiştir')
 const nightOff=await roomBrightness(page)
 await tool(page,'Oda lambalarını aç veya kapat')
 const nightOn=await roomBrightness(page)
 await test.info().attach('oda-isik-olcumleri',{body:JSON.stringify({day,sunset,nightOff,nightOn}),contentType:'application/json'})
 expect(day).toBeGreaterThan(nightOff*1.3);expect(Math.abs(day-sunset)).toBeGreaterThan(5);expect(nightOn).toBeGreaterThan(nightOff+5)
 await page.reload();await expect(room).toHaveAttribute('data-renderer','godot-3d',{timeout:45000});await room.scrollIntoViewIfNeeded()
 await expect(room).toHaveAttribute('data-light','night');await expect(room).toHaveAttribute('data-lamps','on')
 // No movable lamp exists in the default kitchen; its overhead light must still work.
 await page.locator('.house-compass button').filter({hasText:'Mutfak'}).click()
 await expect(room).toHaveAttribute('data-room','feed',{timeout:20000});await expect(room).toHaveAttribute('data-journey','idle',{timeout:15000})
 const kitchenOn=await roomBrightness(page)
 await tool(page,'Oda lambalarını aç veya kapat')
 const kitchenOff=await roomBrightness(page)
 expect(kitchenOn).toBeGreaterThan(kitchenOff+5);expect(errors).toEqual([])
})
