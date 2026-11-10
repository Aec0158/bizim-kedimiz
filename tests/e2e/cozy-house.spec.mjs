import {test,expect} from '@playwright/test'
test.use({viewport:{width:390,height:844}})
async function createAccount(page,name,url='/'){
 await page.addInitScript(()=>{localStorage.setItem('bizim-experience',JSON.stringify({lighting:'day',lamps:'off',motion:false,quality:'economy'}))})
 await page.goto(url);await page.waitForURL(/app-/)
 await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click();await page.getByLabel('E-posta adresin').fill(`cozy-${name}-${Date.now()}@example.com`);await page.getByLabel('Şifren').fill('Test12345!');await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click();await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}
async function addCactus(page){await page.getByRole('button',{name:'Evi düzenle',exact:true}).click();await page.getByRole('button',{name:'Bitkiler',exact:true}).click();await page.getByRole('button',{name:'Kaktüs ekle',exact:true}).click()}
async function cachedLayout(page){return page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('bizim-home-cache-'));return key?JSON.parse(localStorage.getItem(key)).roomLayouts?.home:null})}
test('çizgisel oda ve alttan katalog: yerleştir, döndür, geri al, kaydet ve yeniden yükle',async({page})=>{
 test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await createAccount(page,'Sahne');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();const scene=page.locator('.illustrated-scene');await expect(scene).toHaveAttribute('data-renderer','canvas-2d');const count=Number(await scene.getAttribute('data-item-count'))
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2&&document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await addCactus(page);await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toBeVisible();await expect(scene).toHaveAttribute('data-item-count',String(count+1));await page.getByRole('button',{name:'Sağa taşı',exact:true}).click();await page.getByRole('button',{name:'Döndür ↻',exact:true}).click();await expect(page.getByLabel('Eşyanın yönü')).toHaveText('90°');await page.getByRole('button',{name:'Geri al',exact:true}).click();await expect(page.getByLabel('Eşyanın yönü')).toHaveText('0°');await page.getByRole('button',{name:'İleri al',exact:true}).click();await expect(page.getByLabel('Eşyanın yönü')).toHaveText('90°')
 await page.getByRole('button',{name:'Eşya #ed9ba4',exact:true}).click();const selected=await scene.getAttribute('data-selected')
 // A real pointer drag has one checkpoint; DOM arrows remain an accessible alternative.
 const canvas=scene.locator('canvas'),rect=await canvas.boundingBox(),coords=(await scene.getAttribute('data-selection-screen')).split(',').map(Number)
 await page.mouse.move(rect.x+coords[0],rect.y+coords[1]);await page.mouse.down();await page.mouse.move(rect.x+coords[0]+12,rect.y+coords[1]+5,{steps:4});await page.mouse.up()
 await page.locator('.drawer-footer .primary-button').click();await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toHaveCount(0);await expect.poll(()=>cachedLayout(page).then(v=>v?.revision)).toBe(1)
 const saved=await cachedLayout(page);expect(saved.items[selected].color).toBe('#ed9ba4');expect(saved.items[selected].rotation).toBe(90);expect(Object.keys(saved.items)).toHaveLength(count+1)
 await page.reload();await expect(scene).toHaveAttribute('data-item-count',String(count+1));expect(await cachedLayout(page)).toEqual(saved);expect(errors).toEqual([])
})
test('iki kişinin eşzamanlı düzenlemesinde eski revizyon ortak düzenin üstüne yazılmaz',async({browser})=>{
 test.setTimeout(120000);const a=await browser.newContext({viewport:{width:390,height:844}}),b=await browser.newContext({viewport:{width:390,height:844}}),owner=await a.newPage(),partner=await b.newPage()
 try{await createAccount(owner,'EvSahibi');await owner.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await owner.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();const url=owner.url(),code=new URL(url).searchParams.get('room');await createAccount(partner,'Ortak',url);await partner.getByRole('button',{name:`Odaya katıl · ${code}`,exact:true}).click();await owner.getByRole('button',{name:'Onayla',exact:true}).click();await partner.getByRole('button',{name:`Odaya katıl · ${code}`,exact:true}).click();await partner.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor()
 await addCactus(owner);await addCactus(partner);await owner.locator('.drawer-footer .primary-button').click();await expect.poll(()=>cachedLayout(owner).then(v=>v?.revision)).toBe(1);await partner.getByRole('button',{name:'Eşya #ed9ba4',exact:true}).click();await partner.locator('.drawer-footer .primary-button').click();await expect(partner.locator('.drawer-footer')).toContainText('Partnerin bu odanın düzenini değiştirdi');await expect(partner.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toBeVisible();expect((await cachedLayout(owner)).revision).toBe(1)
 partner.once('dialog',d=>d.accept());await partner.getByRole('button',{name:'Düzenlemeyi iptal et',exact:true}).click();await partner.getByRole('button',{name:'Evi düzenle',exact:true}).click();expect((await cachedLayout(partner)).items).toEqual((await cachedLayout(owner)).items)
 }finally{await a.close();await b.close()}
})
