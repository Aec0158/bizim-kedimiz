import { expect, test } from '@playwright/test'
import {openToday} from './house-helpers.mjs'

test.use({launchOptions:{args:['--enable-unsafe-swiftshader']}})
const dock=async(page,label)=>{await page.bringToFront();await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:90000});await page.locator('.mobile-dock button').filter({hasText:label}).click()}
const password = 'Test12345!'
let sequence = 0
const uniqueEmail = label => `${label}-${Date.now()}-${sequence++}@example.com`

async function register(page, { email, name, url = '/' }) {
  await page.addInitScript(()=>{if(!localStorage.getItem('bizim-experience'))localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',lamps:'off',quality:'economy'}))})
  await page.goto(url)
  await page.waitForURL(/app-/)
  await page.getByRole('tab', { name: 'Hesap oluştur' }).click()
  await page.getByLabel('E-posta adresin').fill(email)
  await page.getByLabel('Şifren').fill(password);await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue(password)
  await page.getByRole('button', { name: 'Ücretsiz hesap oluştur' }).click()
  await expect(page.getByText(`Hesabınla giriş yaptın · ${email}`)).toBeVisible()
  await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}

test('Google düğmesi Firebase Auth sağlayıcı akışını başlatır', async ({ page }) => {
  await page.goto('/')
  await page.waitForURL(/app-/)
  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Google ile devam et' }).click()
  const popup = await popupPromise
  await popup.waitForLoadState('domcontentloaded')
  expect(popup.url()).toContain(process.env.FIREBASE_AUTH_EMULATOR_HOST||'127.0.0.1:9099')
  await expect(popup.getByText('Sign-in with Google.com')).toBeVisible()
  await expect(popup.getByText('Add new account')).toBeVisible()
  await popup.close()
})

test('davet ile açılan ikinci hesap, 3D ev hazır olmadan onaylanabilir', async ({page,browser}) => {
  test.setTimeout(75000)
  await page.route('**/godot/**', route => route.abort())
  await register(page, {email: uniqueEmail('invite-owner'), name: 'Ahmet'})
  await page.getByRole('button', {name:'Ortak oda oluştur'}).click()
  await expect(page).toHaveURL(/room=[A-Z0-9]{10}$/)
  const code = new URL(page.url()).searchParams.get('room')
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  try {
    const guest = await context.newPage()
    await guest.route('**/godot/**', route => route.abort())
    await register(guest, {email: uniqueEmail('invite-guest'), name:'Eda', url:`/?room=${code}`})
    await guest.getByRole('button', {name:`Odaya katıl · ${code}`}).click()
    await expect(guest.getByText('İsteğin gönderildi. Oda sahibi onayladığında ev otomatik açılacak.')).toBeVisible()
    await page.bringToFront()
    await page.getByRole('button',{name:'Onayla',exact:true}).click({timeout:18000})
    await expect(guest.getByRole('button',{name:'Evi düzenle',exact:true})).toBeVisible({timeout:15000})
  } finally { await context.close() }
})

test('iki hesap oda kurar, eşleşir, mesajlaşır ve üçüncü hesap reddedilir', async ({ browser }) => {
  test.setTimeout(150000)
  const phone = {viewport:{width:390,height:844},isMobile:true,hasTouch:true}
  const ownerContext = await browser.newContext(phone)
  const partnerContext = await browser.newContext({...phone,serviceWorkers:'block'})
  const outsiderContext = await browser.newContext()
  const owner = await ownerContext.newPage()
  const partner = await partnerContext.newPage()
  const outsider = await outsiderContext.newPage()
  for(const page of [owner,partner,outsider])page.setDefaultTimeout(15000)
  // Only the owner navigates the 3D house in this flow. The partner verifies the shared state.
  await partner.route('**/godot/**',route=>route.abort())

  try {
    await register(owner, { email: uniqueEmail('owner'), name: 'Ahmet' })
    await owner.getByRole('button', { name: 'Ortak oda oluştur' }).click()
    await expect(owner).toHaveURL(/\?room=[A-Z0-9]{10}$/)
    const inviteUrl = owner.url()
    const roomCode = new URL(inviteUrl).searchParams.get('room')
    await expect(owner.locator('.room-code')).toHaveText(roomCode)

    await register(partner, { email: uniqueEmail('partner'), name: 'Eda', url: inviteUrl })
    await partner.getByRole('button', { name: `Odaya katıl · ${roomCode}` }).click()
    await owner.bringToFront()
    await expect(owner.locator('.startup-loader')).toHaveCount(0,{timeout:90000})
    await owner.getByRole('button', { name: 'Onayla', exact: true }).click({noWaitAfter:true})
    await expect(partner.getByRole('button',{name:'Evi düzenle',exact:true})).toBeVisible()
    await expect(owner.getByText('İkiniz de buradasınız')).toHaveCount(1)

    await dock(partner,'Notlar')
    await partner.getByPlaceholder('Ona küçük bir not bırak…').fill('Eşzamanlı sohbet testi 💛')
    await partner.getByRole('button', { name: 'Gönder' }).click()
    await dock(owner,'Notlar')
    await expect(owner.getByText('Eşzamanlı sohbet testi 💛')).toBeVisible()
    await expect(owner.locator('.chat-head')).toContainText('Şu an aktif')
    await expect.poll(()=>owner.locator('.messages').evaluate(element=>element.scrollHeight-element.scrollTop-element.clientHeight)).toBeLessThan(4)

    await dock(owner,'Kedim')
    await dock(partner,'Kedim')
    await owner.bringToFront()
    await owner.locator('.house-compass button').filter({hasText:'Mutfak'}).click()
    await expect(owner.locator('.house-webgl')).toHaveAttribute('data-room','feed',{timeout:20000})
    await expect(owner.locator('.house-webgl')).toHaveAttribute('data-journey','idle',{timeout:15000})
    await (await openToday(owner)).getByRole('button',{name:'Besle',exact:true}).click()
    await expect(partner.locator('.need-row').filter({hasText:'Yemek'}).locator('.need-title span')).toHaveText('%100')

    await dock(owner,'Oyunlar')
    await owner.getByRole('button',{name:'Zor',exact:true}).click()
    await owner.locator('.game-card').filter({hasText:'Pati sıralaması'}).getByRole('button',{name:'Oyna',exact:true}).click()
    await expect(owner.locator('.round-result')).toContainText('En iyi skorun kaydedildi.',{timeout:40000})
    await owner.getByRole('button',{name:'✕ Çık',exact:true}).click()
    await dock(owner,'Diğer')
    await owner.getByRole('button',{name:/Anı albümü/}).click()
    await owner.getByRole('button',{name:'Anı ekle',exact:true}).click()
    await owner.locator('.album-panel input[type=file]').setInputFiles({name:'ani.png',mimeType:'image/png',buffer:Buffer.from(await owner.evaluate(() => { const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const context=canvas.getContext('2d');context.fillStyle='#e0a088';context.fillRect(0,0,32,32);return canvas.toDataURL('image/png').split(',')[1] }),'base64')})
    await owner.getByLabel('Anı açıklaması').fill('İlk fotoğrafımız')
    await owner.getByRole('button',{name:'Anıyı kaydet'}).click()
    await expect(owner.getByText('Anınız albüme eklendi.')).toBeVisible()
    await dock(partner,'Diğer')
    await partner.getByRole('button',{name:/Anı albümü/}).click()
    await expect(partner.getByAltText('İlk fotoğrafımız')).toBeVisible()

    await dock(owner,'Biz')
    await dock(partner,'Biz')
    await owner.getByLabel('Günün sorusuna cevabın').fill('Gizli ilk cevap')
    await owner.getByRole('button', { name: /Cevabımı kilitle/ }).click()
    await expect(owner.getByText('Cevabın hazır')).toBeVisible()
    await expect(partner.getByText('Gizli ilk cevap')).toHaveCount(0)
    await partner.getByLabel('Günün sorusuna cevabın').fill('İkinci cevap')
    await partner.getByRole('button', { name: /Cevabımı kilitle/ }).click()
    await expect(partner.getByText('Gizli ilk cevap')).toBeVisible()
    await expect(owner.getByText('İkinci cevap')).toBeVisible()

    await register(outsider, { email: uniqueEmail('outsider'), name: 'Yabancı', url: inviteUrl })
    await outsider.getByRole('button', { name: `Odaya katıl · ${roomCode}` }).click()
    await expect(outsider.getByText('Odaya katılınamadı. Kod yanlış olabilir veya oda iki kişiyle doludur.')).toBeVisible()
    await expect(outsider.getByRole('button', { name: `Odaya katıl · ${roomCode}` })).toBeVisible()
    await dock(partner,'Diğer')
    await partner.locator('.menu-row').filter({hasText:'Oda yönetimi'}).click()
    partner.once('dialog',dialog=>dialog.accept())
    await partner.getByRole('button',{name:'Odadan ayrıl',exact:true}).click()
    await expect(partner.getByRole('button',{name:'Ortak oda oluştur',exact:true})).toBeVisible()
    await dock(owner,'Diğer')
    await owner.locator('.menu-row').filter({hasText:'Hesabım'}).click()
    await owner.getByText('Hesabımı sil',{exact:true}).click()
    await owner.getByLabel('Hesap silme onayı').fill('SİL')
    await owner.getByRole('button',{name:'Hesabımı kalıcı olarak sil',exact:true}).click()
    await expect(owner.getByRole('tab',{name:'Giriş yap',exact:true})).toBeVisible()

  } finally {
    await Promise.all([ownerContext.close(), partnerContext.close(), outsiderContext.close()])
  }
})

test('telefon görünümünde kurulum ve oda yatay taşma olmadan çalışır', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  try {
    await register(page, { email: uniqueEmail('mobile'), name: 'Mobil' })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.getByRole('button', { name: 'Ortak oda oluştur' }).click()
    await expect(page.getByRole('button',{name:'Evi düzenle',exact:true})).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  } finally {
    await context.close()
  }
})
