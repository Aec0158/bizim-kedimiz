import {test,expect} from '@playwright/test'
import {themes,themeVariables} from '../../src/themes.js'
test.use({viewport:{width:360,height:800},reducedMotion:'reduce'})
test('Pati Parası ile satın alma kalıcıdır; kiler ödülü ve çevrimdışı koruması',async({page,context})=>{
 const room='SHOPDEMO',now=Date.now(),seed={pet:{name:'Misket',hunger:80,joy:60,energy:80,updatedAt:now},members:{ownerUid:'Ahmet',partnerUid:'Eda'},profiles:{Ahmet:{name:'Ahmet'},Eda:{name:'Eda'}},messages:[],careLog:Array.from({length:100},(_,i)=>({id:String(i),actorUid:'Ahmet',action:'pet',at:now-1000-i*1000}))}
 await page.addInitScript(({room,seed})=>{localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person','Ahmet');if(!localStorage.getItem(`bizim-data-${room}`))localStorage.setItem(`bizim-data-${room}`,JSON.stringify(seed))},{room,seed})
 await page.goto('/');const dock=()=>page.locator('.mobile-dock').getByRole('button',{name:'Mağaza',exact:true}).click();await dock()
 const balance=page.getByLabel('Pati Parası bakiyesi');await expect(balance).toHaveText('300');await expect(page.locator('.mobile-dock button')).toHaveCount(6)
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 const sofa=page.getByRole('article',{name:'Kadife Kanepe',exact:true});await sofa.getByRole('button',{name:'Satın al',exact:true}).click();await page.getByRole('button',{name:'Satın almayı onayla',exact:true}).click();await expect(balance).toHaveText('140');await expect(sofa.getByRole('button',{name:'Sahipsin',exact:true})).toBeDisabled()
 await page.reload();await dock();await expect(balance).toHaveText('140');await expect(page.getByRole('article',{name:'Kadife Kanepe',exact:true})).toContainText('Sahipsin')
 // Treats now come from the Kiler: a pack is bought with coins and given any time.
 await page.getByRole('button',{name:'🥫 Kiler',exact:true}).click();await expect(page.getByRole('button',{name:'Eski ödüller',exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:/Özel Mamalar/}).click();const stick=page.getByRole('article',{name:'Ödül Çubuğu',exact:true});await stick.getByRole('radio',{name:'5 adet · 12 Pati Parası'}).click();await stick.getByRole('button',{name:'Satın al · 12 🐾',exact:true}).click();await page.getByRole('button',{name:'Satın almayı onayla',exact:true}).click();await expect(balance).toHaveText('128')
 const owned=page.getByRole('listitem',{name:'Kilerde Ödül Çubuğu',exact:true});await expect(owned).toContainText('10 adet');await owned.getByRole('button',{name:'Ver',exact:true}).click();await expect(owned).toContainText('9 adet')
 expect(await page.evaluate(room=>JSON.parse(localStorage.getItem(`bizim-data-${room}`)).pantry.treat.variety,room)).toBe('snackCubuk')
 await context.setOffline(true);await expect(stick.getByRole('button',{name:'Satın al · 12 🐾',exact:true})).toBeDisabled();await expect(page.getByText('Çevrimdışısın. Satın almak, ikram kullanmak ve hediye göndermek için bağlantı gerekiyor.')).toBeVisible();await context.setOffline(false)
})

test('satın alınan görünüm seçilir; stoklu hediye günlük sınırla gönderilir',async({page})=>{
 test.setTimeout(90000)
 const room='SHOPLOOK',now=Date.now()
 await page.addInitScript(({room,now})=>{localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person','Ahmet');if(!localStorage.getItem(`bizim-data-${room}`))localStorage.setItem(`bizim-data-${room}`,JSON.stringify({pet:{name:'Misket',hunger:80,joy:60,energy:80,updatedAt:now},members:{ownerUid:'Ahmet',partnerUid:'Eda'},messages:[],careLog:Array.from({length:100},(_,i)=>({id:String(i),actorUid:'Ahmet',action:'pet',at:now-1000-i*1000}))}))},{room,now})
 await page.goto('/');const dock=name=>page.locator('.mobile-dock').getByRole('button',{name,exact:true}).click();await dock('Mağaza')
 await page.getByRole('button',{name:'Kedi görünümü',exact:true}).click();await page.getByRole('article',{name:'Lavanta Tüy',exact:true}).getByRole('button',{name:'Satın al',exact:true}).click();await page.getByRole('button',{name:'Satın almayı onayla',exact:true}).click();await expect(page.getByLabel('Pati Parası bakiyesi')).toHaveText('150')
 await dock('Oyunlar');await page.getByRole('button',{name:'Görünüm',exact:true}).click();await page.getByRole('button',{name:'Tüyler',exact:true}).click();await page.getByRole('article',{name:'Lavanta Tüy',exact:true}).getByRole('button',{name:'Rengi seç'}).click();expect(await page.evaluate(room=>JSON.parse(localStorage.getItem(`bizim-data-${room}`)).pet.coat,room)).toBe('lavender')
 await dock('Mağaza');await page.getByRole('button',{name:'Partnere hediye',exact:true}).click();const rose=page.getByRole('article',{name:'Kırmızı Gül',exact:true});await rose.getByRole('button',{name:'Satın al',exact:true}).click();await page.getByRole('button',{name:'Satın almayı onayla',exact:true}).click();await expect(rose).toContainText('Stok: 1')
 await dock('Diğer');await page.getByRole('button',{name:/Misket ile yaşam Kişilik/}).click();await page.getByRole('button',{name:'Sürprizler',exact:true}).click();await page.getByLabel('Hediye',{exact:true}).selectOption('giftRose');await page.getByLabel('Hediye notu').fill('Bir gül sana');await page.getByRole('button',{name:'Sürpriz gönder',exact:true}).click();await expect(page.getByRole('button',{name:'Bugünün sürprizi gönderildi',exact:true})).toBeDisabled();expect(await page.evaluate(room=>JSON.parse(localStorage.getItem(`bizim-data-${room}`)).shop.stock.giftRose,room)).toBe(0)
})

test('dar ekranda kategoriler kayar; mesaj menüsü düzenleme ve silmeyi korur',async({page})=>{
 const now=Date.now(),room='COMPACTUI'
 await page.addInitScript(({room,now})=>{localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person','Ahmet');localStorage.setItem(`bizim-data-${room}`,JSON.stringify({pet:{name:'Misket',hunger:80,joy:60,energy:80,updatedAt:now},members:{ownerUid:'Ahmet',partnerUid:'Eda'},messages:[{id:'own',senderUid:'Ahmet',sender:'Ahmet',text:'Benim notum',at:now},{id:'partner',senderUid:'Eda',sender:'Eda',text:'Partner notu',at:now+1}],careLog:[]}))},{room,now})
 await page.goto('/');await page.locator('.mobile-dock').getByRole('button',{name:'Mağaza',exact:true}).click()
 const nav=page.getByRole('navigation',{name:'Mağaza kategorileri'})
 expect(await nav.evaluate(el=>getComputedStyle(el).flexWrap)).toBe('nowrap')
 await nav.getByRole('button',{name:'Partnere hediye',exact:true}).click()
 await expect(nav.getByRole('button',{name:'Partnere hediye',exact:true})).toBeInViewport()
 await expect(page.getByLabel('Pati Parası bakiyesi')).toHaveCount(1)
 await page.locator('.mobile-dock').getByRole('button',{name:'Notlar',exact:true}).click()
 const own=page.locator('[data-message="own"]'),partner=page.locator('[data-message="partner"]')
 await expect(own.getByRole('button',{name:'Düzenle',exact:true})).not.toBeVisible()
 await expect(partner.getByLabel('Mesaj işlemleri')).toHaveCount(0)
 await own.getByLabel('Mesaj işlemleri').click();await expect(own.getByRole('button',{name:'Düzenle',exact:true})).toBeVisible()
 await page.keyboard.press('Escape');await expect(own.getByRole('button',{name:'Düzenle',exact:true})).not.toBeVisible()
 await own.locator('.bubble').dispatchEvent('pointerdown',{button:0});await expect(own.locator('details')).toHaveAttribute('open','');await own.locator('.bubble').dispatchEvent('pointerup')
 page.once('dialog',d=>d.accept('Güncel not'));await own.getByRole('button',{name:'Düzenle',exact:true}).click();await expect(own).toContainText('Güncel not')
 await own.getByLabel('Mesaj işlemleri').click();page.once('dialog',d=>d.accept());await own.getByRole('button',{name:'Sil',exact:true}).click();await expect(own).toHaveCount(0);await expect(partner).toContainText('Partner notu')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})

test('DM sohbeti: sabit yazma alanı, çok satır, medya hatasında taslağı koruma',async({page})=>{
 const now=Date.now(),room='DMLAYOUT'
 await page.addInitScript(({room,now})=>{localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person','Ahmet');localStorage.setItem(`bizim-data-${room}`,JSON.stringify({pet:{name:'Misket',hunger:80,joy:60,energy:80,updatedAt:now},members:{ownerUid:'Ahmet',partnerUid:'Eda'},profiles:{Ahmet:{name:'Ahmet'},Eda:{name:'Eda'}},messages:[{id:'one',senderUid:'Eda',sender:'Eda',text:'Bugün nasılsın? ♡',at:now-3000},{id:'two',senderUid:'Eda',sender:'Eda',text:'Misket seni bekliyor 🐈',at:now-2000},{id:'three',senderUid:'Ahmet',sender:'Ahmet',text:'Birazdan geliyorum 💜',at:now-1000}],careLog:[]}))},{room,now})
 await page.goto('/');await page.locator('.mobile-dock').getByRole('button',{name:'Notlar',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Eda',exact:true})).toBeVisible()
 await expect(page.locator('.message-row.grouped')).toHaveCount(1)
 const input=page.getByRole('textbox',{name:'Mesaj',exact:true})
 await input.fill('İlk satır');await input.press('Shift+Enter');await input.press('a');await expect(input).toHaveValue('İlk satır\na')
 await input.press('Enter');await expect(page.locator('.bubble',{hasText:'İlk satır\na'})).toBeVisible();await expect(input).toHaveValue('')
 await page.getByRole('button',{name:'Sohbet bilgileri',exact:true}).click();await expect(page.getByRole('complementary',{name:'Sohbet bilgileri'})).toBeVisible();await page.getByRole('button',{name:'Sohbet bilgileri',exact:true}).click()
 const photo=await page.screenshot();await page.locator('input[aria-label="Galeriden medya"]').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:photo})
 await expect(page.locator('.attachment-preview')).toBeVisible();await input.fill('Fotoğraflı not');await page.getByRole('button',{name:'Gönder',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Medya için hesapla giriş yap.'})).toBeVisible();await expect(input).toHaveValue('Fotoğraflı not');await expect(page.locator('.attachment-preview')).toBeVisible()
 await page.getByRole('button',{name:'Eki kaldır',exact:true}).click();await input.fill('')
 for(const theme of ['pamuk','gece']){await page.evaluate(({theme,vars})=>{document.documentElement.dataset.theme=theme;for(const [key,value] of Object.entries(vars))document.documentElement.style.setProperty(key,value)},{theme,vars:themeVariables(themes.find(t=>t.id===theme))});await page.screenshot({path:`/tmp/eda-dm-${theme}.png`})}
 await page.setViewportSize({width:360,height:500});await expect(input).toBeInViewport();await expect(page.getByRole('heading',{name:'Eda',exact:true})).toBeInViewport();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.getByRole('button',{name:'Eve dön',exact:true}).click();await expect(page.locator('.mobile-dock button[aria-current=page]')).toHaveText('Kedim')
})
