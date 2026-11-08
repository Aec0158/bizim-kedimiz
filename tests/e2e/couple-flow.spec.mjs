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
    await expect(partner.locator('.need-row').first().locator('.care-action')).toBeDisabled()

    await register(outsider, { email: uniqueEmail('outsider'), name: 'Yabancı', url: inviteUrl })
    await outsider.getByRole('button', { name: `Odaya katıl · ${roomCode}` }).click()
    await expect(outsider.getByText('Odaya katılınamadı. Kod yanlış olabilir veya oda iki kişiyle doludur.')).toBeVisible()
    await expect(outsider.getByRole('button', { name: `Odaya katıl · ${roomCode}` })).toBeVisible()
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
