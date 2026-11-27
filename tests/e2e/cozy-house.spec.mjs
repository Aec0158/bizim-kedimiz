import {test,expect} from '@playwright/test'
test.use({viewport:{width:390,height:844}})
async function createAccount(page,name,url='/'){
 await page.addInitScript(()=>{localStorage.setItem('bizim-experience',JSON.stringify({lighting:'day',lamps:'off',motion:false,quality:'economy'}))})
 await page.goto(url);await page.waitForURL(/app-/)
 await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click();await page.getByLabel('E-posta adresin').fill(`cozy-${name}-${Date.now()}@example.com`);await page.getByLabel('Şifren').fill('Test12345!');await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue('Test12345!');await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click();await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}
async function addCactus(page){await page.getByRole('button',{name:'Evi düzenle',exact:true}).click();await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Bitkiler',exact:true}).click();await page.getByRole('button',{name:'Kaktüs ekle',exact:true}).click()}
async function cachedLayout(page){return page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('bizim-home-cache-'));return key?JSON.parse(localStorage.getItem(key)).roomLayouts?.home:null})}
async function chooseWall(page,label){
 await page.locator('.editor-walls summary').click()
 await page.getByRole('navigation',{name:'Duvar görünümü'}).getByRole('button',{name:label,exact:true}).click()
}
test('çizgisel oda ve alttan katalog: yerleştir, döndür, geri al, kaydet ve yeniden yükle',async({page})=>{
 test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await createAccount(page,'Sahne');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();const scene=page.locator('.illustrated-scene');await expect(scene).toHaveAttribute('data-renderer','godot-3d',{timeout:45000});await expect(scene).toHaveAttribute('data-emotion','happy');const count=Number(await scene.getAttribute('data-item-count'))
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2&&document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await addCactus(page);await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toBeVisible();await expect(scene).toHaveAttribute('data-item-count',String(count+1));await page.getByRole('button',{name:'Sağa taşı',exact:true}).click();await page.getByRole('button',{name:'Döndür ↻',exact:true}).click();await expect(page.getByLabel('Eşyanın yönü')).toHaveText('90°');await page.getByRole('button',{name:'Geri al',exact:true}).click();await expect(page.getByLabel('Eşyanın yönü')).toHaveText('0°');await page.getByRole('button',{name:'İleri al',exact:true}).click();await expect(page.getByLabel('Eşyanın yönü')).toHaveText('90°')
 await page.getByRole('button',{name:'Eşya #ed9ba4',exact:true}).click();const selected=await scene.getAttribute('data-selected')
 // A real pointer drag has one checkpoint; DOM arrows remain an accessible alternative.
 const canvas=scene.locator('iframe'),rect=await canvas.boundingBox();await expect(scene).toHaveAttribute('data-selection-screen',/^-?[\d.]+,-?[\d.]+$/);const coords=(await scene.getAttribute('data-selection-screen')).split(',').map(Number)
 await page.mouse.move(rect.x+coords[0],rect.y+coords[1]);await page.mouse.down();await page.mouse.move(rect.x+coords[0]+12,rect.y+coords[1]+5,{steps:4});await page.mouse.up();await expect(scene).not.toHaveAttribute('data-selection-screen',coords.map(n=>n.toFixed(1)).join(','))
 await page.getByRole('button',{name:'Düzeni kaydet',exact:true}).click();await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toHaveCount(0);await expect.poll(()=>cachedLayout(page).then(v=>v?.revision)).toBe(1)
 const saved=await cachedLayout(page);expect(saved.items[selected].color).toBe('#ed9ba4');expect(saved.items[selected].rotation).toBe(90);expect(Object.keys(saved.items)).toHaveLength(count+1)
 await page.reload();await expect(scene).toHaveAttribute('data-item-count',String(count+1));expect(await cachedLayout(page)).toEqual(saved);expect(errors).toEqual([])
})
test('iki kişinin eşzamanlı düzenlemesinde eski revizyon ortak düzenin üstüne yazılmaz',async({browser})=>{
 test.setTimeout(120000);const a=await browser.newContext({viewport:{width:390,height:844}}),b=await browser.newContext({viewport:{width:390,height:844}}),owner=await a.newPage(),partner=await b.newPage()
 try{await createAccount(owner,'EvSahibi');await owner.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await owner.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();const url=owner.url(),code=new URL(url).searchParams.get('room');await createAccount(partner,'Ortak',url);await partner.getByRole('button',{name:`Odaya katıl · ${code}`,exact:true}).click();await owner.getByRole('button',{name:'Onayla',exact:true}).click();await partner.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor()
 await addCactus(owner);await addCactus(partner);await owner.getByRole('button',{name:'Düzeni kaydet',exact:true}).click();await expect.poll(()=>cachedLayout(owner).then(v=>v?.revision)).toBe(1);await partner.getByRole('button',{name:'Eşya #ed9ba4',exact:true}).click();await partner.getByRole('button',{name:'Düzeni kaydet',exact:true}).click();await expect(partner.locator('.drawer-footer')).toContainText('Partnerin bu odanın düzenini değiştirdi');await expect(partner.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toBeVisible();expect((await cachedLayout(owner)).revision).toBe(1)
 partner.once('dialog',d=>d.accept());await partner.getByRole('button',{name:'Düzenlemeyi iptal et',exact:true}).click();await partner.getByRole('button',{name:'Evi düzenle',exact:true}).click();expect((await cachedLayout(partner)).items).toEqual((await cachedLayout(owner)).items)
 }finally{await a.close();await b.close()}
})
test('her odada ürün kartına dokunarak farklı eşyalar ve aksesuarlar eklenir, kaydedilir ve yenilemede korunur',async({page})=>{
 test.setTimeout(180000);await createAccount(page,'Dekor');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();const scene=page.locator('.illustrated-scene');await expect(scene).toHaveAttribute('data-room','home')
 for(const area of ['home','sleep','feed','bath']){
  if(area!=='home'){if(await scene.getAttribute('data-room')!=='home'){await page.locator('.house-compass button').filter({hasText:'Salon'}).click();await expect(scene).toHaveAttribute('data-room','home',{timeout:20000});await expect(scene).toHaveAttribute('data-journey','idle',{timeout:15000})}await page.locator('.house-compass button').filter({hasText:({sleep:'Yatak Odası',feed:'Mutfak',bath:'Banyo'})[area]}).click();await expect(scene).toHaveAttribute('data-room',area,{timeout:20000});await expect(scene).toHaveAttribute('data-journey','idle',{timeout:15000})}
  const count=Number(await scene.getAttribute('data-item-count'));await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
  await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Bitkiler',exact:true}).click();const card=page.getByRole('button',{name:'Kaktüs ekle',exact:true});await card.locator('img').click();await expect(scene).toHaveAttribute('data-item-count',String(count+1));await expect(page.getByRole('button',{name:'Düzeni kaydet',exact:true})).toBeEnabled()
  await page.getByRole('button',{name:'Başka eşya ekle',exact:true}).click();await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Kedi eşyaları',exact:true}).click();await page.getByRole('button',{name:'Örgü Oyuncak Sepeti ekle',exact:true}).click();await expect(scene).toHaveAttribute('data-item-count',String(count+2));await expect(page.getByRole('button',{name:'Düzeni kaydet',exact:true})).toBeEnabled()
  await page.getByRole('button',{name:'Başka eşya ekle',exact:true}).click();await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Dekor',exact:true}).click();await page.getByRole('button',{name:'Tilkiyle Dostluk tablosunu ekle',exact:true}).click();await expect(scene).toHaveAttribute('data-item-count',String(count+3));await expect(page.getByRole('button',{name:'Düzeni kaydet',exact:true})).toBeEnabled()
  await page.getByRole('button',{name:'Düzeni kaydet',exact:true}).click();await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toHaveCount(0)
 }
 await page.reload();await expect(scene).toHaveAttribute('data-room','home');const saved=await page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('bizim-home-cache-'));return JSON.parse(localStorage.getItem(key)).roomLayouts});for(const area of ['home','sleep','feed','bath']){expect(saved[area].revision).toBe(1);expect(Object.values(saved[area].items).some(v=>v.product==='cactus')).toBe(true)}
})
test('katalog yukarı sürüklenince büyür, ev küçülür; eşya seçince standart boyuta döner',async({page})=>{
 await createAccount(page,'Katalog');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 const drawer=page.locator('.illustrated-drawer'),view=page.locator('.house-view'),grip=page.locator('.drawer-grip'),normal=await drawer.boundingBox(),house=await view.boundingBox(),handle=await grip.boundingBox()
 await page.mouse.move(handle.x+handle.width/2,handle.y+20);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2,handle.y-60,{steps:4});expect((await drawer.boundingBox()).height).toBeGreaterThan(normal.height+40);await page.mouse.move(handle.x+handle.width/2,handle.y-130,{steps:4});await page.mouse.up()
 await expect(grip).toHaveAttribute('aria-expanded','true');await expect.poll(async()=>(await drawer.boundingBox()).height).toBeGreaterThan(normal.height+100);expect((await view.boundingBox()).height).toBeLessThan(house.height-100)
 await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Bitkiler',exact:true}).click();await page.getByRole('button',{name:'Kaktüs ekle',exact:true}).click();await expect(grip).toHaveAttribute('aria-expanded','false');await expect.poll(async()=>Math.abs((await drawer.boundingBox()).height-normal.height)).toBeLessThan(2)
 for(const [width,height] of [[360,800],[390,844],[412,915],[1280,900]]){await page.setViewportSize({width,height});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.waitForTimeout(300);await page.screenshot({path:`test-results/editor-${width}.png`})}
 await page.setViewportSize({width:390,height:844});const toolbar=await page.getByRole('group',{name:'Düzenleme işlemleri'}).boundingBox(),room=await view.boundingBox();expect(toolbar.y+toolbar.height).toBeLessThanOrEqual(room.y);await expect(page.locator('.drawer-footer button')).toHaveCount(0);await expect(page.getByRole('button',{name:'Düzeni kaydet',exact:true})).toBeEnabled()
})

test('sayfa ve katalog menüleri animasyonla geçer; hareket azaltma tercihi korunur',async({page})=>{
 await createAccount(page,'Hareket');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();
 // Record real Web Animations calls: a 230ms animation can finish before
 // Playwright's click returns on a busy software-rendered browser.
 await page.evaluate(()=>{window.transitions=[];const animate=Element.prototype.animate;Element.prototype.animate=function(frames,options){window.transitions.push({main:this.matches('main'),drawer:this.matches('.drawer-content'),frames,duration:options.duration});return animate.call(this,frames,options)}})
 const count=selector=>page.evaluate(selector=>window.transitions.filter(t=>t[selector]&&t.duration===230&&t.frames[0].opacity<1&&t.frames[1].opacity===1).length,selector)
 await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click();expect(await count('main')).toBe(1)
 await page.locator('.mobile-dock button').filter({hasText:'Kedim'}).click();await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 await page.getByRole('button',{name:'Yüzeyler',exact:true}).click();expect(await count('drawer')).toBe(1)
 const before={main:await count('main'),drawer:await count('drawer')}
 await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'Katalog',exact:true}).click();expect(await count('drawer')).toBe(before.drawer)
 await page.getByRole('button',{name:'Düzenlemeyi iptal et',exact:true}).click();await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click();expect(await count('main')).toBe(before.main)

})
test('katalog hareketinde Godot sahnesi ve WebGL bağlamı korunur',async({page})=>{
 await createAccount(page,'Kesintisiz');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await expect(page.locator('.illustrated-scene')).toHaveAttribute('data-renderer','godot-3d',{timeout:45000});await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 const frame=page.frameLocator('.illustrated-scene iframe'),canvas=frame.locator('canvas');await canvas.waitFor();const instance=await canvas.getAttribute('id')
 const grip=page.locator('.drawer-grip');await grip.click();await expect(grip).toHaveAttribute('aria-expanded','true');await page.waitForTimeout(400);await grip.click();await expect(grip).toHaveAttribute('aria-expanded','false');await page.waitForTimeout(400)
 await expect(canvas).toHaveAttribute('id',instance);expect(await canvas.evaluate(c=>c.width>0&&c.height>0&&!c.getContext('webgl2').isContextLost())).toBe(true)
 await page.screenshot({path:'test-results/editor-continuous-paint.png'})
})
test('yön tuşunu basılı tutmak hareketi tekrarlar, bırakmak durdurur ve tek geri al yeterlidir',async({page})=>{
 await createAccount(page,'Basili');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await addCactus(page)
 const scene=page.locator('.illustrated-scene');await expect(scene).toHaveAttribute('data-selection-screen',/^-?[\d.]+,-?[\d.]+$/);const before=await scene.getAttribute('data-selection-screen'),button=page.getByRole('button',{name:'Sağa taşı',exact:true}),rect=await button.boundingBox()
 await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.waitForTimeout(650);await page.mouse.up();await page.waitForTimeout(100)
 const after=await scene.getAttribute('data-selection-screen');expect(after).not.toBe(before);await page.waitForTimeout(300);expect(await scene.getAttribute('data-selection-screen')).toBe(after)
 await page.getByRole('button',{name:'Geri al',exact:true}).click();await expect(scene).toHaveAttribute('data-selection-screen',before)
})
test('güncelleme ev düzenlemesini kesmez ve oyun ekranını yenilemez',async({page})=>{
 await createAccount(page,'Guncelleme');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 const current=page.url()
 await page.evaluate(()=>{window.currentGame=true})
 await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'APP_UPDATE_READY',entry:'/app-update-fixture.html'}})))
 await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Düzenlemeyi iptal et',exact:true}).click()
 await page.waitForTimeout(750)
 await expect(page.locator('#app-update-screen')).toHaveCount(0)
 await expect(page).toHaveURL(current)
 expect(await page.evaluate(()=>window.currentGame)).toBe(true)
})
test('telefon geri tuşu önceki sayfa ve alt menüye döner, ana ekranda uygulamadan çıkmaz',async({page})=>{
 await createAccount(page,'Geri');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();const back=async()=>{await page.evaluate(()=>history.back());await page.waitForTimeout(100)}
 await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click();await expect(page.locator('main')).toHaveClass(/page-oyunlar/)
 await page.getByRole('button',{name:'Gelişim',exact:true}).click();await back();await expect(page.locator('.playroom .section-nav').getByRole('button',{name:'Oyunlar',exact:true})).toHaveAttribute('aria-current','page')
 await page.locator('.mobile-dock button').filter({hasText:'Notlar'}).click();await back();await expect(page.locator('main')).toHaveClass(/page-oyunlar/);await back();await expect(page.locator('main')).toHaveClass(/page-ev/)
 await back();await back();await expect(page.getByRole('button',{name:'Evi düzenle',exact:true})).toBeVisible()
 await page.locator('.mobile-dock button').filter({hasText:'Diğer'}).click();await page.getByRole('button',{name:/Hesabım Hesap güvenliği/}).click();await back();await expect(page.locator('.more-menu')).toBeVisible()
})
test('telefon geri tuşu oyunu kapatır; kaydedilmemiş düzenlemeyi onaysız silmez',async({page})=>{
 await createAccount(page,'GeriOyun');await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click();await page.locator('.game-tile-stack').getByRole('button',{name:'Oyna',exact:true}).click();await expect(page.getByRole('dialog',{name:'Tam ekran oyun'})).toBeVisible();await page.evaluate(()=>history.back());await expect(page.getByRole('dialog',{name:'Tam ekran oyun'})).toHaveCount(0);await expect(page.locator('main')).toHaveClass(/page-oyunlar/)
 await page.evaluate(()=>history.back());await expect(page.locator('main')).toHaveClass(/page-ev/);await addCactus(page);await page.evaluate(()=>history.back());await expect(page.getByRole('button',{name:'Katalog',exact:true})).toHaveAttribute('aria-current','page')
 page.once('dialog',d=>d.dismiss());await page.evaluate(()=>history.back());await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Düzeni kaydet',exact:true})).toBeEnabled()
 page.once('dialog',d=>d.accept());await page.evaluate(()=>history.back());await expect(page.getByRole('dialog',{name:'Oda düzenleme',exact:true})).toHaveCount(0)
})

test('ön ve sağ duvarda yeni tablo ve eşyalar yerleştirilir, kaydedilir ve tekrar görünür',async({page})=>{
 test.setTimeout(100000)
 await createAccount(page,'DortDuvar')
 await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click()
 await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 const stage=page.locator('.wall-editor-stage')
 await page.getByRole('button',{name:'Kemerli Konsol ekle',exact:true}).click()
 await page.getByRole('button',{name:'Başka eşya ekle',exact:true}).click()
 await chooseWall(page,'Ön duvar')
 await expect(page.getByRole('button',{name:'Keten Kanepe ekle',exact:true})).toHaveCount(0)
 await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Tablolar',exact:true}).click()
 await page.getByRole('button',{name:'Evden Manzaralar',exact:true}).click()
 await page.getByRole('button',{name:'Akşam Terası tablosunu ekle',exact:true}).click()
 await expect(stage.getByRole('button',{name:'Çerçeveli Tablo',exact:true})).toBeVisible()
 const changes=page.getByRole('group',{name:'Düzenleme işlemleri'})
 await page.locator('.designer-selection').getByRole('button',{name:'Sağ duvar',exact:true}).click()
 await expect(page.locator('.editor-walls summary')).toHaveText('Sağ duvar')
 await expect(stage.getByRole('button',{name:'Çerçeveli Tablo',exact:true}).getByRole('img')).toHaveAttribute('alt','Akşam Terası')
 await changes.getByRole('button',{name:'Düzeni kaydet',exact:true}).click()
 await expect.poll(()=>cachedLayout(page).then(v=>v?.revision)).toBe(1)
 const values=Object.values((await cachedLayout(page)).items)
 expect(values).toEqual(expect.arrayContaining([expect.objectContaining({product:'sideboard'}),expect.objectContaining({art:'home-terrace',wall:'right',x:5.72})]))
 await page.reload()
 await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 await chooseWall(page,'Sağ duvar')
 await expect(stage.getByRole('img',{name:'Akşam Terası',exact:true})).toBeVisible()
})

test('Poly Pizza mobilyası çizgisel odada yüklenir ve yeni tabloyla birlikte kaydedilir',async({page})=>{
 test.setTimeout(90000)
 await page.addInitScript(()=>{
  const getContext=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return type.startsWith('webgl')?null:getContext.call(this,type,...args)
  }
 })
 await createAccount(page,'PolyPizza')
 await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click()
 await page.getByRole('button',{name:'Çizgisel görünümü aç'}).click({timeout:65000})
 await expect(page.locator('.illustrated-scene')).toHaveAttribute('data-renderer','canvas-2d')
 await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
 const chair=page.getByRole('button',{name:'Ahşap Sallanan Koltuk ekle',exact:true})
 await expect.poll(()=>chair.locator('img').evaluate(img=>img.naturalWidth)).toBe(192)
 const sprite=page.waitForResponse(r=>r.ok()&&r.url().endsWith('/catalog-sprites/rockingChair.webp'))
 await chair.click()
 await sprite
 await page.getByRole('button',{name:'Eşya #ed9ba4',exact:true}).click()
 await page.getByRole('button',{name:'Başka eşya ekle',exact:true}).click()
 await page.getByRole('group',{name:'Eşya kategorisi'}).getByRole('button',{name:'Tablolar',exact:true}).click()
 await page.getByRole('button',{name:'Poly Pizza',exact:true}).click()
 await page.getByRole('button',{name:'Mavi Siluet tablosunu ekle',exact:true}).click()
 await page.getByRole('button',{name:'Düzeni kaydet',exact:true}).click()
 await expect.poll(()=>cachedLayout(page).then(v=>v?.revision)).toBe(1)
 expect(Object.values((await cachedLayout(page)).items)).toEqual(expect.arrayContaining([
  expect.objectContaining({product:'rockingChair',color:'#ed9ba4'}),
  expect.objectContaining({product:'painting',art:'poly-silhouette'})
 ]))
})

test.describe('Dokunmatik oda düzenleme',()=>{
 test.use({hasTouch:true,isMobile:true})
 test('göz hizasında katalog, duvara dokunarak yerleştirme ve yüzey düzenleme birlikte çalışır',async({page},testInfo)=>{
  test.setTimeout(95000)
  await createAccount(page,'GozHizasi')
  await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click()
  const scene=page.locator('.illustrated-scene')
  await expect(scene).toHaveAttribute('data-renderer','godot-3d',{timeout:45000})
  await page.getByRole('button',{name:'Evi düzenle',exact:true}).click()
  const editor=page.getByRole('dialog',{name:'Oda düzenleme'})
  const modes=page.getByRole('group',{name:'Düzenleme görünümü'})
  await modes.getByRole('button',{name:'Göz hizası',exact:true}).click()
  await expect(scene).toHaveAttribute('data-camera-view','edit-eye')
  await expect(editor).toHaveAttribute('data-editor-view','eye')
  await expect(page.locator('.wall-editor-stage')).toHaveCount(0)
  await page.screenshot({path:testInfo.outputPath('eye-catalog.png')})

  const cdp=await page.context().newCDPSession(page)
  const frame=scene.locator('iframe')
  const view=await frame.boundingBox()
  const start={x:view.x+view.width*.4,y:view.y+view.height*.46,id:0}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
  for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...start,x:start.x+i*12}]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(scene).toHaveAttribute('data-look-moved','true')

  await chooseWall(page,'Sağ duvar')
  const search=page.getByRole('searchbox',{name:'Katalogda ara'})
  await search.fill('koltuk')
  await expect(page.getByText('Aramana uygun eşya bulunamadı.')).toBeVisible()
  await search.fill('mavi siluet')
  await page.getByRole('button',{name:'Mavi Siluet tablosunu ekle',exact:true}).click()
  await expect(scene).toHaveAttribute('data-selection-screen',/^[\d.]+,[\d.]+$/)
  const point=await scene.getAttribute('data-selection-screen')
  const canvas=await frame.boundingBox()
  await page.touchscreen.tap(canvas.x+canvas.width*.72,canvas.y+canvas.height*.56)
  await expect(scene).not.toHaveAttribute('data-selection-screen',point)
  await page.getByRole('navigation',{name:'Düzenleme bölümleri'}).getByRole('button',{name:'Yüzeyler',exact:true}).click()
  await page.getByRole('button',{name:'Duvar #a9c8db',exact:true}).click()
  await page.getByRole('button',{name:'Puantiyeler',exact:true}).click()
  await expect(scene).toHaveAttribute('data-camera-view','edit-eye')
  await page.screenshot({path:testInfo.outputPath('eye-wall.png')})
  await page.getByRole('button',{name:'Düzeni kaydet',exact:true}).click()
  await expect.poll(()=>cachedLayout(page).then(v=>v?.revision)).toBe(1)
  const saved=await cachedLayout(page)
  expect(saved.look).toMatchObject({wall:'#a9c8db',wallpaper:'dots'})
  expect(Object.values(saved.items)).toEqual(expect.arrayContaining([
   expect.objectContaining({product:'painting',art:'poly-silhouette',wall:'right',x:5.72})
  ]))
 })
})
