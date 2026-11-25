import {chromiumArgs} from './chromium-options.mjs'
import {test,expect} from '@playwright/test'
// Regression: the hidden Godot warm-up iframe boots while the login form is on screen and Godot's web
// shell focuses its canvas (focusCanvas). On a slow phone that happened mid-typing: focus jumped into
// the invisible frame and the rest of the e-mail went there, so the field looked emptied. Typing
// slowly on a throttled CPU across the engine boot must keep every character and the focus.
test.use({launchOptions:{args:chromiumArgs('--enable-unsafe-swiftshader')}})
test('login e-mail keeps every typed character while Godot boots in the background',async({browser,baseURL})=>{
 test.setTimeout(120000)
 const context=await browser.newContext({viewport:{width:412,height:915}}),page=await context.newPage()
 try{
  let booted=false;page.on('console',m=>{if(m.text().startsWith('Godot Engine'))booted=true})
  const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  const entry=(await fetch(baseURL+'/sw.js').then(r=>r.text())).match(/const APP_ENTRY = "([^"]+)"/)[1]
  await page.goto(entry+'?room=ABCDEF')
  await page.getByRole('tab',{name:'Hesap oluştur',exact:true}).click()
  const email=page.getByLabel('E-posta adresin'),value=`yavas-telefon-${Date.now()}@example.com`
  await email.click()
  await email.pressSequentially(value,{delay:120})
  // The hidden warm-up engine must really have booted (it focuses its canvas when it does).
  await expect.poll(()=>booted,{timeout:60000}).toBe(true)
  await expect(email).toHaveValue(value)
  await expect(email).toBeFocused()
  await page.getByLabel('Şifren').fill('Test12345!')
  await expect(email).toHaveValue(value)
 }finally{await context.close()}
})
