import {test,expect} from '@playwright/test'
// Regression: a hidden Godot warm-up iframe used to boot while the login form was on screen and Godot's
// web shell focused its canvas (focusCanvas), stealing focus mid-typing on slow phones. The warm-up no
// longer runs during onboarding (afb396b); if any engine does boot meanwhile it must not take focus.
// Typing slowly on a throttled CPU must keep every character and the focus either way.
test.use({launchOptions:{args:['--enable-unsafe-swiftshader']}})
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
  // Give a background engine (if one starts) time to boot and try to grab focus.
  await page.waitForTimeout(booted?500:4000)
  await expect(email).toHaveValue(value)
  await expect(email).toBeFocused()
  await page.getByLabel('Şifren').fill('Test12345!')
  await expect(email).toHaveValue(value)
 }finally{await context.close()}
})
