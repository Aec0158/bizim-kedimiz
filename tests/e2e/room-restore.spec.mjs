import {chromiumArgs} from './chromium-options.mjs'
import { expect, test } from '@playwright/test'

test.use({ launchOptions: { args: chromiumArgs('--enable-unsafe-swiftshader') } })
const password = 'Test12345!'
let sequence = 0
const uniqueEmail = label => `restore-${label}-${Date.now()}-${sequence++}@example.com`

async function register(page, { email, name, url = '/' }) {
  await page.addInitScript(() => { if (!localStorage.getItem('bizim-experience')) localStorage.setItem('bizim-experience', JSON.stringify({ motion: false, lighting: 'day', lamps: 'off', quality: 'economy' })) })
  await page.goto(url)
  await page.waitForURL(/app-/)
  await page.getByRole('tab', { name: 'Hesap oluştur' }).click()
  await page.getByLabel('E-posta adresin').fill(email)
  await page.getByLabel('Şifren').fill(password);await expect(page.getByLabel('E-posta adresin')).not.toHaveValue('');await expect(page.getByLabel('Şifren')).toHaveValue(password)
  await page.getByRole('button', { name: 'Ücretsiz hesap oluştur' }).click()
  await expect(page.getByText(`Hesabınla giriş yaptın · ${email}`)).toBeVisible()
  await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}

async function clearSiteStorageAndReload(page, roomCode, person) {
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.locator('.room-code')).toHaveText(roomCode)
  await expect(page.getByLabel('Sana nasıl seslenelim?')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ortak oda oluştur', exact: true })).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => [localStorage.getItem('bizim-room'), localStorage.getItem('bizim-person')])).toEqual([roomCode, person])
}

test('owner and partner rooms return automatically after local storage is cleared', async ({ browser }) => {
  test.setTimeout(150000)
  const ownerContext = await browser.newContext()
  const partnerContext = await browser.newContext()
  const owner = await ownerContext.newPage()
  const partner = await partnerContext.newPage()
  for (const page of [owner, partner]) page.setDefaultTimeout(15000)

  try {
    await register(owner, { email: uniqueEmail('owner'), name: 'Ahmet' })
    await owner.getByRole('button', { name: 'Ortak oda oluştur', exact: true }).click()
    await expect(owner).toHaveURL(/\?room=[A-Z0-9]{10}$/)
    const roomCode = new URL(owner.url()).searchParams.get('room')
    await expect(owner.locator('.room-code')).toHaveText(roomCode)

    await clearSiteStorageAndReload(owner, roomCode, 'Ahmet')

    await register(partner, { email: uniqueEmail('partner'), name: 'Eda', url: owner.url() })
    await partner.getByRole('button', { name: `Odaya katıl · ${roomCode}` }).click()
    await owner.getByRole('button', { name: 'Onayla', exact: true }).click()
    await expect(partner.locator('.room-code')).toHaveText(roomCode)
    await expect.poll(() => partner.evaluate(() => localStorage.getItem('bizim-room'))).toBe(roomCode)

    await clearSiteStorageAndReload(partner, roomCode, 'Eda')
  } finally {
    await Promise.all([ownerContext.close(), partnerContext.close()])
  }
})
