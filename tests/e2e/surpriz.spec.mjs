import {test,expect} from '@playwright/test'
import {themes} from '../../src/themes.js'
test.use({viewport:{width:390,height:844},reducedMotion:'reduce'})
const room='SURPRIZ123'
const seed={pet:{name:'Misket',hunger:84,joy:91,energy:76,careCount:2,updatedAt:Date.now()},members:{ownerUid:'Ahmet',partnerUid:'Eda'},profiles:{Ahmet:{name:'Ahmet'},Eda:{name:'Eda'}},careLog:[null,{actorUid:'Ahmet',action:'pet',at:Date.now()-1000},{actorUid:'Eda',action:'feed',at:Date.now()}],gameScores:{catch:{normal:{Ahmet:{score:20},Eda:{score:40},old:null}},legacy:{easy:{old:{score:100}}}},messages:[]}
async function setup(page,person='Eda',theme='lavanta'){
 await page.addInitScript(({room,person,seed,theme})=>{localStorage.setItem('bizim-room',room);localStorage.setItem('bizim-person',person);localStorage.setItem('bizim-theme',theme);if(!localStorage.getItem(`bizim-data-${room}`))localStorage.setItem(`bizim-data-${room}`,JSON.stringify(seed))},{room,person,seed,theme})
 await page.goto('/')
 await expect(page.locator('.mobile-dock')).toBeVisible()
}
const dock=(page,label)=>page.locator('.mobile-dock button').filter({hasText:label}).click()
for(const theme of [...themes.map(t=>t.id),'rose','sage','blue','unknown'])test(`RTDB numeric bakım ve eski skorlar: ${theme}`,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await setup(page,'Eda',theme);await dock(page,'Oyunlar');await expect(page.getByRole('heading',{name:'Oyun alanı'})).toBeVisible();await expect(page.locator('.game-card')).toHaveCount(4)
 for(const name of ['Gelişim','Görünüm','Oyunlar']){await page.getByRole('navigation',{name:'Oyun menüsü'}).getByRole('button',{name,exact:true}).click();await expect(page.locator('.topbar')).toBeVisible()}
 await page.screenshot({path:`test-results/surpriz-oyunlar-${theme}.png`});expect(errors).toEqual([])
})
test('iki kullanıcı: gönder, Sonra, yeniden aç, okundu ve sarılma',async({context,page})=>{
 await setup(page,'Eda');const sender=await context.newPage();await setup(sender,'Ahmet')
 // Identity is captured by each mounted tab; demo storage events share the room.
 await dock(sender,'Diğer');await sender.getByRole('button',{name:/Misket ile yaşam Kişilik/}).click();await sender.getByRole('button',{name:'Sürprizler',exact:true}).click();await sender.getByLabel('Hediye notu').fill('İlk satır\nİkinci satır');await sender.getByRole('button',{name:'Sürpriz gönder',exact:true}).click()
 const card=page.getByLabel('Sana bir sürpriz var');await expect(card).toContainText('Ahmet');await expect(card.locator('.surprise-preview')).toHaveText('İlk satır');await expect(sender.getByLabel('Sana bir sürpriz var')).toHaveCount(0)
 await page.screenshot({path:'test-results/surpriz-gelen.png'});await card.getByRole('button',{name:'Sonra',exact:true}).click();await expect(page.getByRole('button',{name:/1 okunmamış sürpriz/})).toBeVisible();await page.reload();await expect(card).toBeVisible();await card.getByRole('button',{name:'Aç',exact:true}).click();await expect(page.locator('.gift-reveal')).toContainText('İkinci satır');await expect(card).toHaveCount(0);await page.screenshot({path:'test-results/surpriz-acildi.png'});await page.reload();await expect(card).toHaveCount(0)
 // Tomorrow's empty slot allows a fresh daily hug without waiting a day.
 await sender.evaluate(room=>{const key=`bizim-data-${room}`,data=JSON.parse(localStorage.getItem(key));data.gifts={};localStorage.setItem(key,JSON.stringify(data));dispatchEvent(new StorageEvent('storage',{key}))},room)
 await dock(sender,'Kedim');await expect(sender.getByLabel('Sana bir sürpriz var')).toHaveCount(0);await sender.getByRole('button',{name:'Sarıl gönder',exact:true}).click();await expect(card).toContainText('Kocaman bir sarılma');await page.screenshot({path:'test-results/surpriz-sarilma.png'})
})
test('bölüm hatası menüleri korur ve güvenli hata kaydı gösterir',async({page})=>{
 await setup(page)
 await page.evaluate(room=>{const key=`bizim-data-${room}`,data=JSON.parse(localStorage.getItem(key));data.messages=[{sender:'Eda',text:{private:'GİZLİ NOT'},at:Date.now()}];localStorage.setItem(key,JSON.stringify(data));dispatchEvent(new StorageEvent('storage',{key}))},room)
 await dock(page,'Notlar');await expect(page.getByRole('heading',{name:'Bir şey ters gitti'})).toBeVisible();await expect(page.locator('.topbar')).toBeVisible();await expect(page.getByRole('button',{name:'Yeniden dene',exact:true})).toBeVisible();await page.screenshot({path:'test-results/surpriz-hata-karti.png'})
 await dock(page,'Diğer');await page.getByRole('button',{name:/Hesabım Hesap güvenliği/}).click();await page.getByText('Destek için teknik kayıtlar',{exact:true}).click();await expect(page.locator('.error-records')).toContainText('Render error');expect(await page.evaluate(()=>localStorage.getItem('bizim-error-log'))).not.toContain('GİZLİ');await dock(page,'Oyunlar');await expect(page.getByRole('heading',{name:'Oyun alanı'})).toBeVisible()
})

test('birden çok okunmamış sürpriz sırayla açılır',async({page})=>{
 await setup(page)
 await page.evaluate(room=>{const key=`bizim-data-${room}`,data=JSON.parse(localStorage.getItem(key)),day=Math.floor((Date.now()+10800000)/86400000),gift={sender:'Ahmet',recipient:'Eda',kind:'tea',note:'İlki',day,at:Date.now()};data.gifts={owner:{[day%14]:gift,[(day-1)%14]:{...gift,kind:'star',note:'İkincisi',day:day-1,at:gift.at-86400000}}};localStorage.setItem(key,JSON.stringify(data));dispatchEvent(new StorageEvent('storage',{key}))},room)
 const card=page.getByLabel('Sana bir sürpriz var');await expect(card).toContainText('2 okunmamış');await card.getByRole('button',{name:'Aç',exact:true}).click();await expect(card).toContainText('1 okunmamış');await expect(card).toContainText('İkincisi');await page.screenshot({path:'test-results/surpriz-coklu.png'})
})
