import { expect, test } from '@playwright/test'

const password = 'Test12345!'
let sequence = 0
const uniqueEmail = label => `${label}-${Date.now()}-${sequence++}@example.com`

async function register(page, { email, name, url = '/' }) {
  await page.goto(url)
  await page.getByRole('tab', { name: 'Hesap oluştur' }).click()
  await page.getByLabel('E-posta adresin').fill(email)
  await page.getByLabel('Şifren').fill(password)
  await page.getByRole('button', { name: 'Ücretsiz hesap oluştur' }).click()
  await expect(page.getByText(`Hesabınla giriş yaptın · ${email}`)).toBeVisible()
  await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}

test('Google düğmesi Firebase Auth sağlayıcı akışını başlatır', async ({ page }) => {
  await page.goto('/')
  const popupPromise = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Google ile devam et' }).click()
  const popup = await popupPromise
  await popup.waitForLoadState('domcontentloaded')
  expect(popup.url()).toContain('127.0.0.1:9099')
  await expect(popup.getByText('Sign-in with Google.com')).toBeVisible()
  await expect(popup.getByText('Add new account')).toBeVisible()
  await popup.close()
})

test('iki hesap oda kurar, eşleşir, mesajlaşır ve üçüncü hesap reddedilir', async ({ browser }) => {
  const ownerContext = await browser.newContext()
  const partnerContext = await browser.newContext()
  const outsiderContext = await browser.newContext()
  const owner = await ownerContext.newPage()
  const partner = await partnerContext.newPage()
  const outsider = await outsiderContext.newPage()

  try {
    await register(owner, { email: uniqueEmail('owner'), name: 'Ahmet' })
    await owner.getByRole('button', { name: 'Ortak oda oluştur' }).click()
    await expect(owner).toHaveURL(/\?room=[A-Z0-9]{10}$/)
    const inviteUrl = owner.url()
    const roomCode = new URL(inviteUrl).searchParams.get('room')
    await expect(owner.getByText(roomCode, { exact: true })).toBeVisible()

    await register(partner, { email: uniqueEmail('partner'), name: 'Eda', url: inviteUrl })
    await partner.getByRole('button', { name: `Odaya katıl · ${roomCode}` }).click()
    await owner.getByRole('button', { name: 'Onayla', exact: true }).click()
    await partner.getByRole('button', { name: `Odaya katıl · ${roomCode}` }).click()
    await expect(partner.getByRole('heading', { name: /Merhaba, Eda/ })).toBeVisible()
    await expect(owner.getByText('İkiniz de buradasınız')).toBeVisible()

    await partner.getByRole('button', { name: /Notlarımız/ }).click()
    await partner.getByPlaceholder('Ona küçük bir not bırak…').fill('Eşzamanlı sohbet testi 💛')
    await partner.getByRole('button', { name: 'Gönder' }).click()
    await owner.getByRole('button', { name: /Notlarımız/ }).click()
    await expect(owner.getByText('Eşzamanlı sohbet testi 💛')).toBeVisible()

    await owner.getByRole('button', { name: 'Kedimiz' }).click()
    await partner.getByRole('button', { name: 'Kedimiz' }).click()
    await owner.getByRole('button', { name: 'Besle' }).click()
    await expect(partner.locator('.need-row').filter({ hasText: 'Yemek' }).locator('.care-action')).toBeDisabled()

    await owner.getByRole('button', { name: 'Oyuna başla', exact: true }).click()
    for (let i=0;i<8;i++) await owner.getByRole('button', { name: 'Oyuncağı yakala', exact:true }).click()
    await expect(owner.getByText('Harika! Oyun bakımı tamamlandı, +10 deneyim.')).toBeVisible()
    await owner.getByRole('button', {name:'Anı albümü',exact:true}).click()
    await owner.locator('input[type=file]').setInputFiles({name:'ani.png',mimeType:'image/png',buffer:Buffer.from(await owner.evaluate(() => { const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;const context=canvas.getContext('2d');context.fillStyle='#e0a088';context.fillRect(0,0,32,32);return canvas.toDataURL('image/png').split(',')[1] }),'base64')})
    await owner.getByLabel('Anı açıklaması').fill('İlk fotoğrafımız')
    await owner.getByRole('button',{name:'Anıyı kaydet'}).click()
    await expect(owner.getByText('Anınız albüme eklendi.')).toBeVisible()
    await partner.getByRole('button',{name:'Anı albümü',exact:true}).click()
    await expect(partner.getByAltText('İlk fotoğrafımız')).toBeVisible()

    await owner.getByRole('button', { name: 'Bizim hikâyemiz' }).click()
    await partner.getByRole('button', { name: 'Bizim hikâyemiz' }).click()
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
    await partner.getByRole('button',{name:'Ayarlar',exact:true}).click()
    partner.once('dialog',dialog=>dialog.accept())
    await partner.getByRole('button',{name:'Odadan ayrıl',exact:true}).click()
    await expect(partner.getByRole('button',{name:'Ortak oda oluştur',exact:true})).toBeVisible()
    await owner.getByRole('button',{name:'Ayarlar',exact:true}).click()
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
    await expect(page.getByRole('heading', { name: /Merhaba, Mobil/ })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  } finally {
    await context.close()
  }
})
