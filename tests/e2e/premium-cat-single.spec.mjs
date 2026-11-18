import {test,expect} from '@playwright/test'
import {mkdirSync} from 'node:fs'
// Two phones on the emulator: one Ottoman cat bought on its own (test mode), selected, seen by the partner;
// its siblings stay locked and the rest of the Ottoman pack then costs the table price for 12 cats (₺138,99).
async function account(page,name,url='/'){await page.goto(url);await page.waitForURL(/app-/);await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click();await page.getByLabel('E-posta adresin').fill(`single-${name}-${Date.now()}@example.com`);await page.getByLabel('Şifren').fill('Test12345!');await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue('Test12345!');await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click();await page.getByLabel('Sana nasıl seslenelim?').fill(name)}
const dbHost=()=>process.env.FIREBASE_DATABASE_EMULATOR_HOST||'127.0.0.1:9000'
async function readDb(path){const r=await fetch(`http://${dbHost()}/${path}.json?ns=bizim-kedimiz-default-rtdb`,{headers:{Authorization:'Bearer owner'}});return r.json()}
const dock=(p,name)=>p.locator('.mobile-dock').getByRole('button',{name,exact:true}).click()
async function premiumCats(p){await dock(p,'Mağaza');await p.getByRole('button',{name:'🐱 Premium Kediler',exact:true}).click();await expect(p.getByRole('region',{name:'Osmanlı Tarihi Koleksiyonu'})).toBeVisible()}
async function myCats(p){await dock(p,'Diğer');await p.getByRole('button',{name:/Kedilerim/}).click();await expect(p.getByRole('region',{name:'Kedilerim'})).toBeVisible()}
const showHead=r=>r.locator('.cat-collection-head').evaluate(e=>e.scrollIntoView({block:'center'}))
const noSideScroll=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)
// Optional 412px screenshots for manual review: CAT_SHOT_DIR=/some/dir
async function shot(p,name){const dir=process.env.CAT_SHOT_DIR;if(!dir)return;mkdirSync(dir,{recursive:true});await p.screenshot({path:`${dir}/${name}.png`,fullPage:false})}
async function theme(p,id){await p.evaluate(t=>localStorage.setItem('bizim-theme',t),id);await p.reload();await p.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();await expect(p.locator('html')).toHaveAttribute('data-theme',id)}

test('single cat: buy one Ottoman cat, select it, partner sees it, siblings locked, pack discounted',async({browser})=>{
 test.setTimeout(240000)
 const ca=await browser.newContext({viewport:{width:412,height:915}}),cb=await browser.newContext({viewport:{width:412,height:915}}),a=await ca.newPage(),b=await cb.newPage()
 const errors=[];a.on('pageerror',e=>errors.push(e.message));b.on('pageerror',e=>errors.push(e.message))
 try{
  await account(a,'Ahmet');await a.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await a.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();const url=a.url(),room=new URL(url).searchParams.get('room')
  await account(b,'Eda',url);await b.getByRole('button',{name:`Odaya katıl · ${room}`,exact:true}).click();await a.getByRole('button',{name:'Onayla',exact:true}).click();await b.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor()

  await premiumCats(a)
  const ottoman=a.getByRole('region',{name:'Osmanlı Tarihi Koleksiyonu'}),captain=ottoman.getByRole('article',{name:'Kaptan Kedisi',exact:true})
  await expect(ottoman).toContainText('Tek tek: ₺194,87 · Paketle tasarruf ₺44,88')
  await expect(ottoman.getByRole('button',{name:'Satın al · ₺149,99',exact:true})).toBeEnabled()
  await showHead(ottoman);await shot(a,'00-pamuk-pack-header');await captain.scrollIntoViewIfNeeded();await shot(a,'01-pamuk-before')
  // Cancel first: nothing is written.
  await captain.getByRole('button',{name:'Kaptan Kedisi · Satın al · ₺14,99'}).click()
  const dialog=a.getByRole('dialog',{name:'Test satın alma onayı'})
  await expect(dialog).toContainText('Test satın alma — gerçek para çekilmez');await expect(dialog).toContainText('Kaptan Kedisi');await expect(dialog).toContainText('₺14,99');await expect(dialog).toContainText('tek kedi')
  await shot(a,'02-pamuk-confirm')
  await dialog.getByRole('button',{name:'Vazgeç',exact:true}).click();await expect(dialog).toBeHidden()
  expect(await readDb(`rooms/${room}/elmas`)).toBeNull()
  await captain.getByRole('button',{name:'Kaptan Kedisi · Satın al · ₺14,99'}).click()
  await dialog.getByRole('button',{name:'Test satın almasını onayla'}).click();await expect(dialog).toBeHidden()
  await expect(captain).toContainText('Sahip Olundu');await expect(captain).toContainText('tek alındı')
  await expect(captain.getByRole('button',{name:/Satın al/})).toHaveCount(0)
  const saved=await readDb(`rooms/${room}/elmas`)
  expect(saved.ledger[0]).toMatchObject({kind:'cat',product:'cat_ottoman_captain',price:1499,source:'test',diamonds:0,coins:0})
  expect(saved.cats.cat_ottoman_captain.n).toBe(0);expect(saved.collections).toBeUndefined()

  // The pack now costs the table price for the 12 cats left.
  const packButton=ottoman.getByRole('button',{name:'Kalan 12 kediyi al · ₺138,99',exact:true})
  await expect(packButton).toBeEnabled();await expect(ottoman).toContainText('Kalan 12 kedi · ₺138,99 (tek tek ₺179,88)')
  await captain.getByRole('button',{name:'Kaptan Kedisi kedisini seç'}).click()
  await expect(captain.getByRole('button',{name:'Kaptan Kedisi seçili'})).toBeDisabled()
  await showHead(ottoman);await shot(a,'03-pamuk-after-single');expect(await noSideScroll(a)).toBe(true)

  // Partner: sees the switch live, the cat is owned for both, siblings stay locked.
  await expect(b.getByRole('status').filter({hasText:'Ahmet kediyi Kaptan Kedisi yaptı'})).toBeVisible({timeout:15000})
  await expect(b.locator('.house-webgl')).toHaveAttribute('data-character','cat_ottoman_captain',{timeout:60000})
  await premiumCats(b)
  const bOttoman=b.getByRole('region',{name:'Osmanlı Tarihi Koleksiyonu'})
  await expect(bOttoman.getByRole('article',{name:'Kaptan Kedisi',exact:true})).toContainText('Evde')
  for(const name of ['Padişah Kedisi','Mimar Kedisi','Lonca Ustası']){const card=bOttoman.getByRole('article',{name,exact:true});await expect(card).toContainText('Kilitli');await expect(card.getByRole('button',{name:`${name} · Satın al · ₺14,99`})).toBeEnabled()}
  await expect(bOttoman.getByRole('button',{name:'Kalan 12 kediyi al · ₺138,99',exact:true})).toBeEnabled()
  await myCats(b);await expect(b.getByRole('article',{name:'Kaptan Kedisi'})).toBeVisible();await expect(b.getByRole('article',{name:'Kaptan Kedisi'})).toContainText('tek alındı')
  await expect(b.getByRole('article',{name:'Padişah Kedisi'})).toHaveCount(0)
  await theme(b,'gece');await myCats(b);await shot(b,'04-gece-kedilerim');expect(await noSideScroll(b)).toBe(true)

  // Partner buys the rest at the discounted price; every Ottoman cat opens, nothing is charged twice.
  await premiumCats(b);await showHead(b.getByRole('region',{name:'Özel Kedi Koleksiyonu'}));await shot(b,'05a-gece-special-header');await showHead(bOttoman);await shot(b,'05-gece-pack-discounted');expect(await noSideScroll(b)).toBe(true)
  await bOttoman.getByRole('button',{name:'Kalan 12 kediyi al · ₺138,99',exact:true}).click()
  const bDialog=b.getByRole('dialog',{name:'Test satın alma onayı'});await expect(bDialog).toContainText('₺138,99');await expect(bDialog).toContainText('Osmanlı Tarihi Koleksiyonu')
  await shot(b,'06-gece-pack-confirm')
  await bDialog.getByRole('button',{name:'Test satın almasını onayla'}).click();await expect(bDialog).toBeHidden()
  await expect(bOttoman.getByText('✓ Sahip Olundu')).toBeVisible();await expect(bOttoman.getByRole('button',{name:/Satın al|kediyi al/})).toHaveCount(0)
  const after=await readDb(`rooms/${room}/elmas`)
  expect(after.ledger[1]).toMatchObject({kind:'collection',product:'premium_ottoman_collection',price:13899,source:'test'})
  await expect(bOttoman.getByRole('article',{name:'Padişah Kedisi',exact:true})).toContainText('Sahip Olundu')
  await expect(bOttoman.getByRole('article',{name:'Kaptan Kedisi',exact:true})).toContainText('tek alındı')
  await shot(b,'07-gece-pack-owned');expect(await noSideScroll(b)).toBe(true)
  await myCats(a);await expect(a.locator('.my-cat')).toHaveCount(14)
  await shot(a,'08-pamuk-kedilerim')
  expect(errors).toEqual([])
 }finally{await ca.close();await cb.close()}
})
