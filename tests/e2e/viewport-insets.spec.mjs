import {test,expect} from '@playwright/test'

test.use({viewport:{width:393,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:2,launchOptions:{args:['--enable-unsafe-swiftshader']}})

for(const native of [true,false])test.describe(native?'Expo safe area':'Browser safe area',()=>{
 test.use({userAgent:`Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36${native?' BizimKedimizExpo':''}`})
 test('system insets are applied once and controls do not overlap',async({page,context})=>{
  test.setTimeout(100000)
  const cdp=await context.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:34,bottom:47,left:0,right:0}})
  await page.addInitScript(()=>{
   localStorage.setItem('bizim-person','Ahmet');localStorage.setItem('bizim-room','INSETTEST')
   localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'night',lamps:'on',quality:'economy'}))
  })
  await page.goto('/')
  await expect(page.locator('.house-webgl')).toHaveAttribute('data-renderer','godot-3d',{timeout:80000})
  if(native)await expect(page.locator('html')).toHaveAttribute('data-native-insets','true')
  const bounds=()=>page.evaluate(()=>{
   const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}}
   return {header:box('.topbar'),dock:box('.mobile-dock'),today:box('.today-chip'),rooms:box('.room-switcher'),scene:box('.house-view'),height:innerHeight,scroll:document.documentElement.scrollHeight,width:innerWidth,scrollWidth:document.documentElement.scrollWidth}
  })
  const layout=await bounds()
  expect(layout.header.height).toBe(native?56:90)
  expect(layout.dock.height).toBe(native?68:115)
  expect(layout.dock.bottom).toBe(layout.height)
  // No care buttons any more: the room switcher sits right above the dock and the Bugün chip inside the scene.
  expect(layout.rooms.bottom).toBeLessThanOrEqual(layout.dock.top+1)
  expect(layout.scene.bottom).toBeLessThanOrEqual(layout.rooms.top+1)
  expect(layout.today.bottom).toBeLessThanOrEqual(layout.scene.bottom)
  expect(layout.today.top).toBeGreaterThanOrEqual(layout.scene.top)
  expect(layout.scene.height).toBeGreaterThan(180)
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width)
  expect(layout.scroll).toBeLessThanOrEqual(layout.height+1)
  if(native){
   await page.screenshot({path:'/tmp/eda-insets-expo.png'})
   await page.setViewportSize({width:360,height:640})
   const compact=await bounds();expect(compact.rooms.bottom).toBeLessThanOrEqual(compact.dock.top+1);expect(compact.today.bottom).toBeLessThanOrEqual(compact.rooms.top);expect(compact.scene.height).toBeGreaterThan(120)
  }else await page.screenshot({path:'/tmp/eda-insets-browser.png'})
  await page.locator('.mobile-dock').getByRole('button',{name:'Notlar',exact:true}).click()
  await page.setViewportSize({width:360,height:500})
  await expect(page.getByRole('textbox',{name:'Mesaj',exact:true})).toBeInViewport()
  const chat=await page.evaluate(()=>({composer:document.querySelector('.dm-composer').getBoundingClientRect().bottom,dock:document.querySelector('.mobile-dock').getBoundingClientRect().top}))
  expect(chat.composer).toBeLessThanOrEqual(chat.dock+1)
 })
})
