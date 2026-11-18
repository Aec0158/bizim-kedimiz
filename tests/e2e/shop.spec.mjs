import {test,expect} from '@playwright/test'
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
 await dock('Oyunlar');await page.getByRole('button',{name:'Görünüm',exact:true}).click();await page.getByRole('button',{name:'💜 Lavanta Tüy',exact:true}).click();expect(await page.evaluate(room=>JSON.parse(localStorage.getItem(`bizim-data-${room}`)).pet.coat,room)).toBe('lavender')
 await dock('Mağaza');await page.getByRole('button',{name:'Partnere hediye',exact:true}).click();const rose=page.getByRole('article',{name:'Kırmızı Gül',exact:true});await rose.getByRole('button',{name:'Satın al',exact:true}).click();await page.getByRole('button',{name:'Satın almayı onayla',exact:true}).click();await expect(rose).toContainText('Stok: 1')
 await dock('Diğer');await page.getByRole('button',{name:/Misket ile yaşam Kişilik/}).click();await page.getByRole('button',{name:'Sürprizler',exact:true}).click();await page.getByLabel('Hediye',{exact:true}).selectOption('giftRose');await page.getByLabel('Hediye notu').fill('Bir gül sana');await page.getByRole('button',{name:'Sürpriz gönder',exact:true}).click();await expect(page.getByRole('button',{name:'Bugünün sürprizi gönderildi',exact:true})).toBeDisabled();expect(await page.evaluate(room=>JSON.parse(localStorage.getItem(`bizim-data-${room}`)).shop.stock.giftRose,room)).toBe(0)
})
