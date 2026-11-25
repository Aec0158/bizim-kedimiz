import {test,expect} from '@playwright/test'
import {mkdirSync} from 'node:fs'
import {openToday} from './house-helpers.mjs'
const closeBugun=async p=>{const chip=p.locator('.today-chip');if(await chip.getAttribute('aria-expanded')==='true')await chip.click();await expect(chip).toHaveAttribute('aria-expanded','false')}
// Two phones on the emulator: the shared Kiler (pantry). Starter kit, feed / water / litter consume
// stock, buying a 3 kg Somonlu bag with Pati Parası, live partner updates, empty stock blocks
// feeding with a shortcut, treats during the feed cooldown with a partner toast.
test.use({launchOptions:{args:['--enable-unsafe-swiftshader']}})
async function account(page,name,url='/'){await page.addInitScript(()=>{if(!localStorage.getItem('bizim-experience'))localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',lamps:'off',quality:'economy'}))});await page.goto(url);await page.waitForURL(/app-/);await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click();await page.getByLabel('E-posta adresin').fill(`kiler-${name}-${Date.now()}@example.com`);await page.getByLabel('Şifren').fill('Test12345!');await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue('Test12345!');await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click();await page.getByLabel('Sana nasıl seslenelim?').fill(name)}
const dbHost=()=>process.env.FIREBASE_DATABASE_EMULATOR_HOST||'127.0.0.1:9000'
const admin=(method,path,body)=>fetch(`http://${dbHost()}/${path}.json?ns=bizim-kedimiz-default-rtdb`,{method,headers:{Authorization:'Bearer owner'},body:body===undefined?undefined:JSON.stringify(body)}).then(r=>r.json())
const dock=async(p,name)=>{await p.bringToFront();await p.locator('.mobile-dock').getByRole('button',{name,exact:true}).click()}
const count=(p,slot)=>p.locator(`.pantry-strip [data-pantry-count=${slot}]`)
const section=(p,name)=>p.getByRole('navigation',{name:'Kedim bölümleri'}).getByRole('button',{name,exact:true}).click()
const noSideScroll=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)
async function shot(p,name){const dir=process.env.KILER_SHOT_DIR;if(!dir)return;mkdirSync(dir,{recursive:true});await p.screenshot({path:`${dir}/${name}.png`})}
async function theme(p,id){await p.evaluate(t=>localStorage.setItem('bizim-theme',t),id);await p.reload();await p.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();await expect(p.locator('html')).toHaveAttribute('data-theme',id)}

test('kiler: shared stock, buying with coins, care consumes portions, treats any time',async({browser})=>{
 test.setTimeout(300000)
 const ca=await browser.newContext({viewport:{width:412,height:915}}),cb=await browser.newContext({viewport:{width:412,height:915}}),a=await ca.newPage(),b=await cb.newPage()
 for(const p of [a,b])p.setDefaultTimeout(20000)
 const errors=[];a.on('pageerror',e=>errors.push(e.message));b.on('pageerror',e=>errors.push(e.message))
 try{
  await account(a,'Ahmet');await a.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await a.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();const url=a.url(),room=new URL(url).searchParams.get('room')
  await account(b,'Eda',url);await b.getByRole('button',{name:`Odaya katıl · ${room}`,exact:true}).click();await a.getByRole('button',{name:'Onayla',exact:true}).click();await b.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor()

  // Starter kit: 1,5 kg Tavuklu (25) + 6 Tavuklu Pate (6) = 31 meals, 20 water and 4 litter changes, 5 treats.
  await expect((await openToday(a)).locator('.care-feed [data-pantry-count=food]')).toHaveText('Mama · 31 öğün');await closeBugun(a)
  for(const p of [a,b])await section(p,'Bakım')
  for(const p of [a,b]){await expect(count(p,'food')).toHaveText('Mama · 31 öğün');await expect(count(p,'water')).toHaveText('Su · 20 değişim');await expect(count(p,'litter')).toHaveText('Kum · 4 değişim');await expect(count(p,'treat')).toHaveText('Ödül · 5 adet')}
  expect((await admin('GET',`rooms/${room}/pantry/starterGranted`)).by).toBeTruthy()
  await a.locator('.pantry-strip').scrollIntoViewIfNeeded();await shot(a,'01-pamuk-care-strip');expect(await noSideScroll(a)).toBe(true)
  await section(a,'Evimiz')

  // Feed in the kitchen: one 60 g portion of the in-use dry food; the partner's count drops live.
  await a.locator('.house').scrollIntoViewIfNeeded();await a.locator('.house-compass button').filter({hasText:'Mutfak'}).click()
  await expect(a.locator('.house-webgl')).toHaveAttribute('data-room','feed',{timeout:30000});await expect(a.locator('.house-webgl')).toHaveAttribute('data-journey','idle',{timeout:20000})
  // Kiler storage in the kitchen: a tap on the fridge or the pantry cabinet (Godot posts
  // {action:'storage'}) opens its door and a card with what it holds; a second tap closes it.
  const house=a.locator('.house-webgl'),godot=a.frames().find(f=>f.url().includes('/godot/launcher-'))
  const tap=kind=>godot.evaluate(k=>parent.postMessage({type:'bizim-3d',action:'storage',storage:k,id:k},location.origin),kind)
  await tap('fridge')
  const fridge=a.getByRole('dialog',{name:'Buzdolabı',exact:true});await expect(fridge).toBeVisible();await expect(house).toHaveAttribute('data-storage','fridge')
  await expect(fridge.getByRole('listitem',{name:'Buzdolabı: Tavuklu Pate'})).toContainText('510 g · 6 öğün')
  await expect(fridge.getByRole('listitem')).toHaveCount(1)
  await a.waitForTimeout(700);await shot(a,'09-fridge-open');expect(await noSideScroll(a)).toBe(true)
  await tap('fridge');await expect(fridge).toHaveCount(0);await expect(house).toHaveAttribute('data-storage','')
  await tap('pantry')
  const cabinet=a.getByRole('dialog',{name:'Kiler Dolabı',exact:true});await expect(cabinet).toBeVisible();await expect(house).toHaveAttribute('data-storage','pantry')
  await expect(cabinet.getByRole('listitem',{name:'Kiler Dolabı: Tavuklu'})).toContainText('1,5 kg · 25 öğün')
  await expect(cabinet.getByRole('listitem',{name:'Kiler Dolabı: Ödül Çubuğu'}).getByRole('button',{name:'Ödül Çubuğu ver'})).toBeVisible()
  await expect(cabinet.getByRole('listitem')).toHaveCount(4)
  await a.waitForTimeout(700);await shot(a,'10-pantry-open')
  // The card leads into the Kiler sheet on the matching tab; the door closes behind it.
  await cabinet.getByRole('button',{name:'🥫 Kileri aç · Satın al',exact:true}).click()
  const storeSheet=a.getByRole('dialog',{name:'Kiler',exact:true});await expect(storeSheet.getByRole('button',{name:/Kuru Mama/})).toHaveAttribute('aria-current','page')
  await expect(house).toHaveAttribute('data-storage','');await storeSheet.getByRole('button',{name:'Kileri kapat',exact:true}).click();await expect(storeSheet).toHaveCount(0)
  // Wet food chosen from the fridge card becomes the next meal.
  await tap('fridge');await fridge.getByRole('button',{name:'Tavuklu Pate kullan',exact:true}).click()
  await expect.poll(()=>admin('GET',`rooms/${room}/pantry/inUse/food`)).toBe('wetTavukPate')
  await expect(fridge.getByRole('listitem',{name:'Buzdolabı: Tavuklu Pate'})).toContainText('Kullanımda')
  await a.getByRole('button',{name:'Buzdolabı kapağını kapat',exact:true}).click();await expect(fridge).toHaveCount(0)
  await admin('PUT',`rooms/${room}/pantry/inUse/food`,'dryTavuk')
  await (await openToday(a)).getByRole('button',{name:'Besle',exact:true}).click()
  await expect(count(b,'food')).toHaveText('Mama · 30 öğün');await section(a,'Bakım');await expect(count(a,'food')).toHaveText('Mama · 30 öğün')
  expect((await admin('GET',`rooms/${room}/pantry/stock/dryTavuk`))).toBe(1440)

  // Water and litter changes take 0,5 L and 2,5 L; litter is now low (3 left).
  await a.locator('.pantry-strip').getByRole('button',{name:'Suyu değiştir',exact:true}).click()
  await expect(count(a,'water')).toHaveText('Su · 19 değişim');await expect(count(b,'water')).toHaveText('Su · 19 değişim')
  await a.locator('.pantry-strip').getByRole('button',{name:'Kumu değiştir',exact:true}).click()
  await expect(count(b,'litter')).toContainText('Kum · 3 değişim');await expect(count(b,'litter').getByLabel('Az kaldı')).toBeVisible()
  expect(await admin('GET',`rooms/${room}/pantry/stock`)).toMatchObject({waterKaynak:9500,litterBentonit:7500})
  expect(await admin('GET',`rooms/${room}/houseCare/litter/uid`)).toBeTruthy()

  // A treat during the feed cooldown works; the partner gets a toast and the stock drops by one.
  await section(a,'Evimiz');await expect((await openToday(a)).locator('.care-feed')).toBeDisabled();await closeBugun(a);await section(a,'Bakım')
  await b.locator('.pantry-strip').getByRole('button',{name:'Ödül ver · Ödül Çubuğu',exact:true}).click()
  await expect(a.locator('.app-toast')).toContainText("Eda Misket'e Ödül Çubuğu verdi 💕")
  await expect(count(a,'treat')).toHaveText('Ödül · 4 adet')

  // Buy a 3 kg Somonlu bag with coins (100 seeded care rows earn 300 Pati Parası).
  await admin('PATCH',`rooms/${room}/careLog`,Object.fromEntries(Array.from({length:100},(_,i)=>[String(1000+i),{id:String(1000+i),actor:'Ahmet',actorUid:'seed',action:'pet',at:Date.now()-60000-i}])))
  await dock(a,'Mağaza');await a.getByRole('button',{name:'🥫 Kiler',exact:true}).click()
  const balance=a.getByLabel('Pati Parası bakiyesi');await expect.poll(async()=>Number(await balance.textContent())).toBeGreaterThanOrEqual(300);const before=Number(await balance.textContent())
  await expect(a.getByRole('listitem',{name:'Kilerde Tavuklu',exact:true})).toContainText('1,44 kg · 24 öğün')
  await shot(a,'02-pamuk-kiler-stock')
  const somon=a.getByRole('article',{name:'Somonlu',exact:true});await somon.scrollIntoViewIfNeeded()
  await somon.getByRole('radio',{name:'3 kg · 135 Pati Parası'}).click();await expect(somon).toContainText('45 🐾/kg')
  await shot(a,'03-pamuk-kiler-catalog')
  await somon.getByRole('button',{name:'Satın al · 135 🐾',exact:true}).click();await a.getByRole('button',{name:'Satın almayı onayla',exact:true}).click()
  await expect(balance).toHaveText(String(before-135))
  await expect(a.getByRole('listitem',{name:'Kilerde Somonlu',exact:true})).toContainText('3 kg · 50 öğün')
  expect(await admin('GET',`rooms/${room}/pantry/stock/drySomon`)).toBe(3000)
  const ledger=await admin('GET',`rooms/${room}/shop`);expect(ledger.meta).toEqual({count:1,spent:135});expect(ledger.purchases[0]).toMatchObject({item:'drySomon_3000',price:135,amount:3000,source:'coins'})
  // Partner: live toast and stock.
  await expect(b.locator('.app-toast')).toContainText('Ahmet kilere Somonlu · 3 kg ekledi 🛒')
  await expect(count(b,'food')).toHaveText('Mama · 80 öğün')
  await expect(b.locator('.pantry-strip select[aria-label="Sıradaki mama"] option',{hasText:'Somonlu · 50'})).toHaveCount(1)
  expect(await noSideScroll(a)).toBe(true)
  // Partner chooses Somonlu for the next meal from the care area.
  await b.locator('.pantry-strip select[aria-label="Sıradaki mama"]').selectOption('drySomon')
  await expect.poll(()=>admin('GET',`rooms/${room}/pantry/inUse/food`)).toBe('drySomon')

  // Night theme screenshots of the Kiler.
  await theme(a,'gece');await dock(a,'Mağaza');await a.getByRole('button',{name:'🥫 Kiler',exact:true}).click();await expect(a.getByRole('listitem',{name:'Kilerde Somonlu',exact:true})).toBeVisible()
  expect(await noSideScroll(a)).toBe(true);await shot(a,'04-gece-kiler-stock');await a.getByRole('article',{name:'Somonlu',exact:true}).scrollIntoViewIfNeeded();await shot(a,'05-gece-kiler-catalog')

  // Empty food stock: feeding is blocked with a friendly message and a one-tap way to the Kiler.
  await admin('PATCH',`rooms/${room}/pantry/stock`,{dryTavuk:0,wetTavukPate:0,drySomon:0})
  await admin('PATCH',`rooms/${room}/pet/actions`,{feed:0})
  await dock(a,'Kedim');await section(a,'Bakım');await expect(count(a,'food')).toContainText('Mama · 0 öğün');await section(a,'Evimiz')
  await a.locator('.house').scrollIntoViewIfNeeded();await a.locator('.house-compass button').filter({hasText:'Mutfak'}).click()
  await expect(a.locator('.house-webgl')).toHaveAttribute('data-room','feed',{timeout:30000});await expect(a.locator('.house-webgl')).toHaveAttribute('data-journey','idle',{timeout:20000})
  const careCount=await admin('GET',`rooms/${room}/pet/careCount`)
  await (await openToday(a)).getByRole('button',{name:'Besle',exact:true}).click()
  const prompt=a.getByRole('alertdialog',{name:'Kilerde stok yok'});await expect(prompt).toContainText('Mama bitti!')
  await shot(a,'06-gece-empty-prompt')
  expect(await admin('GET',`rooms/${room}/pet/careCount`)).toBe(careCount)
  await prompt.getByRole('button',{name:'Kilere git / Satın al',exact:true}).click()
  const sheet=a.getByRole('dialog',{name:'Kiler'});await expect(sheet.getByRole('button',{name:/Kuru Mama/})).toHaveAttribute('aria-current','page')
  expect(await noSideScroll(a)).toBe(true);await shot(a,'07-gece-kiler-sheet')
  await sheet.getByRole('button',{name:'Kileri kapat',exact:true}).click();await expect(sheet).toHaveCount(0)
  await theme(a,'pamuk');await section(a,'Bakım');await a.locator('.pantry-strip').scrollIntoViewIfNeeded();await shot(a,'08-pamuk-strip-empty')
  expect(errors).toEqual([])
 }finally{await ca.close();await cb.close()}
})
