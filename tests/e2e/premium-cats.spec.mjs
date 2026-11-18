import {test,expect} from '@playwright/test'
// Two phones on the emulator: test-mode collection purchase, shared selection, rename, try-on and switching back.
async function account(page,name,url='/'){await page.goto(url);await page.waitForURL(/app-/);await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click();await page.getByLabel('E-posta adresin').fill(`cats-${name}-${Date.now()}@example.com`);await page.getByLabel('Şifren').fill('Test12345!');await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue('Test12345!');await page.getByRole('button',{name:'Ücretsiz hesap oluştur',exact:true}).click();await page.getByLabel('Sana nasıl seslenelim?').fill(name)}
const dbHost=()=>process.env.FIREBASE_DATABASE_EMULATOR_HOST||'127.0.0.1:9000'
async function readDb(path){const r=await fetch(`http://${dbHost()}/${path}.json?ns=bizim-kedimiz-default-rtdb`,{headers:{Authorization:'Bearer owner'}});return r.json()}
const dock=(p,name)=>p.locator('.mobile-dock').getByRole('button',{name,exact:true}).click()
async function premiumCats(p){await dock(p,'Mağaza');await p.getByRole('button',{name:'🐱 Premium Kediler',exact:true}).click();await expect(p.getByRole('region',{name:'Özel Kedi Koleksiyonu'})).toBeVisible()}
async function myCats(p){await dock(p,'Diğer');await p.getByRole('button',{name:/Kedilerim/}).click();await expect(p.getByRole('region',{name:'Kedilerim'})).toBeVisible()}
const stats=pet=>({hunger:pet.hunger,joy:pet.joy,energy:pet.energy,careCount:pet.careCount,updatedAt:pet.updatedAt,actions:pet.actions,coat:pet.coat??null})

test('premium cats: buy in test mode, partner sees Sakura live, locked Ottoman cats, rename, back to Misket keeps stats',async({browser})=>{
 test.setTimeout(180000)
 const ca=await browser.newContext({viewport:{width:412,height:915}}),cb=await browser.newContext({viewport:{width:412,height:915}}),a=await ca.newPage(),b=await cb.newPage()
 const errors=[];a.on('pageerror',e=>errors.push(e.message));b.on('pageerror',e=>errors.push(e.message))
 try{
  await account(a,'Ahmet');await a.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click();await a.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();const url=a.url(),room=new URL(url).searchParams.get('room')
  await expect(a.locator('.house-webgl')).toHaveAttribute('data-renderer','godot-3d',{timeout:60000})
  await account(b,'Eda',url);await b.getByRole('button',{name:`Odaya katıl · ${room}`,exact:true}).click();await a.getByRole('button',{name:'Onayla',exact:true}).click();await b.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor()
  // Some care first, so there are stats to keep.
  await a.locator('.care-dock').getByRole('button',{name:'Sev',exact:true}).click();await expect.poll(async()=>(await readDb(`rooms/${room}/pet`))?.careCount,{timeout:15000}).toBe(1)
  const before=stats(await readDb(`rooms/${room}/pet`))

  await premiumCats(a)
  const special=a.getByRole('region',{name:'Özel Kedi Koleksiyonu'}),ottoman=a.getByRole('region',{name:'Osmanlı Tarihi Koleksiyonu'})
  await expect(special.getByRole('button',{name:'Sakura · Satın al · ₺19,99'})).toBeEnabled()
  await expect(special).toContainText('Tek tek: ₺119,94 · Paketle tasarruf ₺39,95')
  await special.getByRole('button',{name:'Satın al · ₺79,99'}).click()
  const dialog=a.getByRole('dialog',{name:'Test satın alma onayı'});await expect(dialog).toContainText('Test satın alma — gerçek para çekilmez');await expect(dialog).toContainText('Özel Kedi Koleksiyonu')
  await dialog.getByRole('button',{name:'Test satın almasını onayla'}).click();await expect(dialog).toBeHidden()
  await expect(special.getByText('✓ Sahip Olundu')).toBeVisible();await expect(special.getByRole('button',{name:/Satın al/})).toHaveCount(0)
  await expect(ottoman.getByRole('button',{name:'Satın al · ₺149,99'})).toBeEnabled()
  const saved=await readDb(`rooms/${room}/elmas`);expect(saved.collections.premium_special_collection.n).toBe(0);expect(saved.ledger[0]).toMatchObject({kind:'collection',product:'premium_special_collection',price:7999,source:'test'})

  // Try-on is local only: the house shows the cat, nothing is written.
  await ottoman.getByRole('button',{name:'Kaptan Kedisi kedisini evde dene'}).click()
  await expect(a.getByRole('status').filter({hasText:'Kaptan Kedisi evde deneniyor'})).toBeVisible()
  await expect(a.locator('.house-webgl')).toHaveAttribute('data-character','cat_ottoman_captain',{timeout:20000})
  expect((await readDb(`rooms/${room}/pet`)).character??'misket').toBe('misket')
  await a.getByRole('button',{name:'Bitir',exact:true}).click();await expect(a.locator('.house-webgl')).toHaveAttribute('data-character','misket')

  await premiumCats(a);await special.getByRole('button',{name:'Sakura kedisini seç'}).click()
  await expect(special.getByRole('button',{name:'Sakura seçili'})).toBeDisabled()
  // The partner sees the switch live, with a small notice.
  await expect(b.getByRole('status').filter({hasText:'Ahmet kediyi Sakura yaptı'})).toBeVisible({timeout:15000})
  await expect(b.locator('.welcome-line h1')).toContainText('Sakura')
  await b.reload();await b.getByRole('button',{name:'Evi düzenle',exact:true}).waitFor();await expect(b.locator('.welcome-line h1')).toContainText('Sakura')
  await expect(b.locator('.house-webgl')).toHaveAttribute('data-character','cat_sakura',{timeout:30000})

  // Ottoman cats stay visible but locked for the partner too.
  await premiumCats(b);const lockedCard=b.getByRole('region',{name:'Osmanlı Tarihi Koleksiyonu'}).getByRole('article',{name:'Padişah Kedisi',exact:true})
  await expect(lockedCard.getByRole('button',{name:'Padişah Kedisi · Satın al · ₺14,99'})).toBeEnabled();await expect(lockedCard).toContainText('Kilitli')
  await expect(b.getByRole('region',{name:'Özel Kedi Koleksiyonu'}).getByRole('button',{name:/Satın al/})).toHaveCount(0)

  // Rename (partner), visible on the other phone wherever the pet name is shown.
  await myCats(b);await b.getByRole('button',{name:'Sakura adını değiştir'}).click();await b.getByLabel('Sakura için yeni ad').fill('  Pembiş <3 ');await b.getByRole('button',{name:'Kaydet',exact:true}).click()
  await expect(b.getByRole('article',{name:'Pembiş 3'})).toBeVisible()
  await dock(a,'Kedim');await expect(a.locator('.welcome-line h1')).toContainText('Pembiş 3')
  expect(await readDb(`rooms/${room}/catNames`)).toEqual({cat_sakura:'Pembiş 3'})

  // Back to Misket: stats, progress and decor untouched; Sakura stays in the list.
  await myCats(a);await a.getByRole('button',{name:'Misket kedisini seç'}).click();await expect(a.getByRole('button',{name:'Misket seçili'})).toBeDisabled()
  await expect(a.getByRole('article',{name:'Pembiş 3'})).toBeVisible()
  await expect(b.getByRole('status').filter({hasText:'Ahmet kediyi Misket yaptı'})).toBeVisible({timeout:15000})
  const after=await readDb(`rooms/${room}/pet`);expect(after.character).toBe('misket');expect(stats(after)).toEqual(before)
  expect(errors).toEqual([])
 }finally{await ca.close();await cb.close()}
})
