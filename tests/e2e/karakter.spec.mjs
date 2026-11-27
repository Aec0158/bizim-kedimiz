import {expect,test} from '@playwright/test'
import {openToday} from './house-helpers.mjs'

// Karakterim in the normal (non-shared) app: no Cloud Functions, looks live in
// rooms/{room}/avatars. Two accounts create characters, each sees the other's character
// standing in the 3D house after saving, and edits survive a reload.
test.use({launchOptions:{args:['--enable-unsafe-swiftshader']}})
const mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}
const password='Karakter831!'
const shots=process.env.KARAKTER_SHOTS||''
let sequence=0

async function snap(page,name){if(shots)await page.screenshot({path:`${shots}/${name}.png`})}
async function register(page,name,{url='/',theme='pamuk'}={}){
 const email=`karakter-${name.toLowerCase()}-${Date.now()}-${sequence++}@example.com`
 await page.addInitScript(theme=>{
  if(!localStorage.getItem('bizim-experience'))localStorage.setItem('bizim-experience',JSON.stringify({motion:true,lighting:'day',lamps:'off',quality:'economy',cameraMode:'inside'}))
  if(!localStorage.getItem('bizim-theme'))localStorage.setItem('bizim-theme',theme)
 },theme)
 await page.goto(url)
 await page.getByRole('tab',{name:'Hesap oluştur'}).click()
 await page.getByLabel('E-posta adresin').fill(email)
 await page.getByLabel('Şifren').fill(password)
 await expect(page.getByLabel('Şifren')).toHaveValue(password)
 await page.getByRole('button',{name:'Ücretsiz hesap oluştur'}).click()
 await expect(page.getByText(`Hesabınla giriş yaptın · ${email}`)).toBeVisible()
 await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}
const sheet=page=>page.locator('.character-sheet[open]')
async function houseReady(page){
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room',/.+/,{timeout:90000})
 await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:30000})
}

test('two accounts create characters, see each other in the house and keep edits after reload',async({browser})=>{
 test.setTimeout(600000)
 const ownerContext=await browser.newContext(mobile),guestContext=await browser.newContext(mobile)
 const owner=await ownerContext.newPage(),guest=await guestContext.newPage()
 const first=owner.locator('.godot-scene'),second=guest.locator('.godot-scene')
 const engineErrors=[]
 for(const page of [owner,guest]){
  page.setDefaultTimeout(20000)
  page.on('console',message=>{if(message.type()==='error'&&/SCRIPT ERROR|Error compiling/i.test(message.text()))engineErrors.push(message.text())})
  page.on('pageerror',error=>engineErrors.push(error.message))
 }
 try{
  // Onboarding: the "Karakterini oluştur" step sits next to the name and theme choices.
  await register(owner,'Deniz')
  const card=owner.locator('.character-card')
  await expect(card.getByText('Karakterini oluştur')).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await snap(owner,'1-onboarding-karakter-adimi')
  await card.getByRole('button',{name:'Tasarla'}).click()
  await expect(sheet(owner)).toBeVisible()
  await expect(sheet(owner).getByRole('heading',{name:'Karakterini oluştur'})).toBeVisible()
  await sheet(owner).getByRole('button',{name:'Erkek',exact:true}).click()
  await expect(sheet(owner).getByRole('button',{name:'Topuz',exact:true})).toHaveCount(0)
  await sheet(owner).getByRole('button',{name:'Hacimli kısa saç',exact:true}).click()
  await sheet(owner).getByRole('tab',{name:'Sakal'}).click()
  await sheet(owner).getByRole('button',{name:'Tam sakal',exact:true}).click()
  await sheet(owner).getByRole('group',{name:/Sakal rengi/}).getByRole('button',{name:'Bakır',exact:true}).click()
  await sheet(owner).getByRole('button',{name:'3B önizleme',exact:true}).click()
  await expect(sheet(owner).getByTitle('Karakterin 3B önizlemesi')).toHaveAttribute('data-painted','true',{timeout:60000})
  await sheet(owner).getByRole('button',{name:'Karakteri sağa döndür'}).click()
  await snap(owner,'0-erkek-karakter-3b')
  await sheet(owner).getByRole('tab',{name:'Kıyafet'}).click()
  await expect(sheet(owner).getByRole('button',{name:'Ceket',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(sheet(owner).getByRole('button',{name:'Pileli etek',exact:true})).toHaveCount(0)
  await sheet(owner).getByRole('tab',{name:'Saç'}).click()
  await sheet(owner).getByRole('button',{name:'Lavanta',exact:true}).click()
  await sheet(owner).getByRole('tab',{name:'Aksesuar'}).click()
  await sheet(owner).getByRole('button',{name:'Yuvarlak',exact:true}).click()
  await snap(owner,'2-onboarding-editor-pamuk')
  await sheet(owner).getByRole('button',{name:'Karakterimi kaydet'}).click()
  await expect(sheet(owner)).toHaveCount(0)
  await expect(card.getByText('Karakterin hazır')).toBeVisible()
  await owner.getByRole('button',{name:'Ortak oda oluştur'}).click()
  await expect(owner).toHaveURL(/room=[A-Z0-9]{10}$/)
  const invite=new URL(owner.url()).searchParams.get('room')
  await houseReady(owner)
  // The onboarding look is saved to the room once it exists and Godot dresses it.
  await expect(first).toHaveAttribute('data-avatars',/^[^,]+:1:quiff$/,{timeout:30000})
  await expect(first).toHaveAttribute('data-avatars-dressed',/^[^,]+:1:quiff$/,{timeout:30000})
  const ownerId=(await first.getAttribute('data-avatars')).split(':')[0]
  await expect(owner.locator('.character-prompt')).toHaveCount(0)

  // The partner joins without a character: a gentle prompt card, not a modal.
  await register(guest,'Ada',{url:'/?room='+invite,theme:'gece'})
  await guest.getByRole('button',{name:'Odaya katıl · '+invite}).click()
  await owner.bringToFront()
  await owner.getByRole('button',{name:'Onayla',exact:true}).click()
  await guest.bringToFront()
  await houseReady(guest)
  await expect(second).toHaveAttribute('data-avatars-dressed',new RegExp(`^${ownerId}:1:quiff$`),{timeout:30000})
  const prompt=guest.locator('.character-prompt')
  await expect(prompt).toBeVisible()
  await expect(guest.locator('dialog[open]')).toHaveCount(0)
  await prompt.getByRole('button',{name:'Oluştur'}).click()
  await expect(sheet(guest)).toBeVisible()
  // Live 3D preview: the house camera frames the guest's own character above the sheet.
  await expect(second).toHaveAttribute('data-avatar-focus','framed')
  await expect(second).toHaveAttribute('data-avatars-dressed',/:0:sweep/)
  await expect(sheet(guest).getByRole('button',{name:'Kadın',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(sheet(guest).getByRole('button',{name:'Tam sakal',exact:true})).toHaveCount(0)
  await sheet(guest).getByRole('button',{name:'Topuz',exact:true}).click()
  await expect(second).toHaveAttribute('data-avatars-dressed',/:0:bun/)
  await sheet(guest).getByRole('tab',{name:'Makyaj'}).click()
  await expect(sheet(guest).getByRole('button',{name:'Tam sakal',exact:true})).toHaveCount(0)
  await sheet(guest).getByRole('group',{name:/Dudak rengi/}).getByRole('button',{name:'Gül',exact:true}).click()
  // Hazır stiller: one tap dresses hair, outfit and accessories; the live preview follows.
  await sheet(guest).getByRole('tab',{name:'Hazır'}).click()
  await sheet(guest).getByRole('button',{name:'Kedi annesi',exact:true}).click()
  await expect(sheet(guest).getByRole('button',{name:'Kedi annesi',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(second).toHaveAttribute('data-avatars-dressed',/:0:pigtails/)
  await guest.waitForTimeout(1200)
  await snap(guest,'3b-hazir-stil-gece')
  await sheet(guest).getByRole('tab',{name:'Saç'}).click()
  await sheet(guest).getByRole('button',{name:'Topuz',exact:true}).click()
  await sheet(guest).getByRole('tab',{name:'Vücut'}).click()
  await sheet(guest).getByRole('button',{name:'Uzun',exact:true}).click()
  await sheet(guest).getByRole('tab',{name:'Aksesuar'}).click()
  await expect(sheet(guest).getByRole('button',{name:'Kedi kulağı taç',exact:true})).toHaveAttribute('aria-pressed','true')
  await sheet(guest).getByRole('button',{name:'Fransız beresi',exact:true}).click()
  await expect(sheet(guest).getByRole('button',{name:'Kedi kulağı taç',exact:true})).toHaveAttribute('aria-pressed','false')
  await expect(sheet(guest).getByRole('button',{name:'Taçsız',exact:true})).toHaveAttribute('aria-pressed','true')
  await sheet(guest).getByRole('tab',{name:'Kıyafet'}).click()
  await sheet(guest).getByRole('button',{name:'Yaprak pijaması',exact:true}).click()
  await guest.waitForTimeout(1200)
  await snap(guest,'3-editor-3d-onizleme-gece')
  await sheet(guest).getByRole('button',{name:'Karakterimi kaydet'}).click()
  await expect(sheet(guest)).toHaveCount(0)
  await expect(second).toHaveAttribute('data-avatar-focus','')
  await expect(prompt).toHaveCount(0)
  const guestId=(await second.getAttribute('data-avatars-dressed')).split(',').find(part=>!part.startsWith(ownerId)).split(':')[0]
  await expect(second).toHaveAttribute('data-avatars-dressed',[`${ownerId}:1:quiff`,`${guestId}:1:bun`].sort().join(','))

  // The owner sees the partner's character appear live, without reloading.
  await owner.bringToFront()
  await expect(first).toHaveAttribute('data-avatars-dressed',[`${ownerId}:1:quiff`,`${guestId}:1:bun`].sort().join(','),{timeout:20000})
  await owner.waitForTimeout(3200)
  await snap(owner,'4-iki-karakter-evde')

  // Position and action travel with the online player, independently of the observer's room.
  await owner.locator('.house-compass').getByRole('button',{name:'Yatak Odası',exact:true}).click()
  await guest.locator('.house-compass').getByRole('button',{name:'Mutfak',exact:true}).click()
  await expect(first).toHaveAttribute('data-life-player-room','sleep',{timeout:25000})
  await expect(second).toHaveAttribute('data-life-player-room','feed',{timeout:25000})
  await expect(first).toHaveAttribute('data-partner-room','feed')
  await expect(second).toHaveAttribute('data-partner-room','sleep')
  await expect(second).toHaveAttribute('data-life-player-state','idle',{timeout:12000})
  const godot=guest.frameLocator('.godot-scene iframe')
  await godot.locator('canvas').evaluate(()=>parent.postMessage({type:'bizim-3d',action:'walk',point:{x:.75,z:1.25}},location.origin))
  await expect(second).toHaveAttribute('data-life-player-position','0.75,1.25',{timeout:12000})
  await expect(first).toHaveAttribute('data-partner-position','0.75,1.25')
  for(const [label,pose] of [['Ritim tut','dance'],['Yan adım dansı','dance_step'],['Dönerek dans et','dance_spin']]){
   await guest.getByRole('button',{name:'Karakter hareketleri'}).click()
   await guest.getByRole('button',{name:label,exact:true}).click()
   await expect(second).toHaveAttribute('data-life-player-state',pose,{timeout:6000})
   await expect(first).toHaveAttribute('data-partner-action',pose,{timeout:6000})
  }
  await expect(first).toHaveAttribute('data-life-player-room','sleep')

  // Editing from the profile menu; the partner's house updates live.
  await owner.getByRole('button',{name:'Profil menüsünü aç'}).click()
  await owner.locator('#profile-popover').getByRole('button',{name:'Karakterim',exact:true}).click()
  await expect(sheet(owner)).toBeVisible()
  await expect(sheet(owner).getByRole('heading',{name:'Karakterim'})).toBeVisible()
  await sheet(owner).getByRole('button',{name:'Rastgele karakter'}).click()
  await sheet(owner).getByRole('tab',{name:'Saç'}).click()
  await sheet(owner).getByRole('button',{name:'Kısa tıraş',exact:true}).click()
  await owner.waitForTimeout(1000)
  await snap(owner,'5-editor-3d-onizleme-pamuk')
  await sheet(owner).getByRole('button',{name:'Görünümü kaydet'}).click()
  await expect(first).toHaveAttribute('data-avatars-dressed',new RegExp(`${ownerId}:2:buzz`))
  await guest.bringToFront()
  await expect(second).toHaveAttribute('data-avatars-dressed',new RegExp(`${ownerId}:2:buzz`),{timeout:20000})

  // Edits persist across a reload, and the Diğer menu also opens the editor.
  await guest.reload()
  await houseReady(guest)
  await expect(second).toHaveAttribute('data-avatars-dressed',[`${ownerId}:2:buzz`,`${guestId}:1:bun`].sort().join(','),{timeout:30000})
  await expect(guest.locator('.character-prompt')).toHaveCount(0)
  await guest.locator('.mobile-dock button').filter({hasText:'Diğer'}).click()
  await guest.locator('.menu-row').filter({hasText:'Karakterim'}).click()
  await expect(sheet(guest)).toBeVisible()
  await expect(sheet(guest).getByRole('button',{name:'Topuz',exact:true})).toHaveAttribute('aria-pressed','true')
  await sheet(guest).getByRole('button',{name:'Vazgeç'}).click()
  await expect(sheet(guest)).toHaveCount(0)
  await expect(second).toHaveAttribute('data-avatars-dressed',[`${ownerId}:2:buzz`,`${guestId}:1:bun`].sort().join(','))
  // One renderer at a time keeps the software-GL run within time.
  await guestContext.close()
  await owner.bringToFront()
  await expect(first).toHaveAttribute('data-avatars-dressed',`${ownerId}:2:buzz`,{timeout:20000})
  await owner.reload()
  await houseReady(owner)
  await expect(first).toHaveAttribute('data-avatars-dressed',`${ownerId}:2:buzz`,{timeout:30000})
  await owner.getByRole('button',{name:'Profil menüsünü aç'}).click()
  await owner.locator('#profile-popover').getByRole('button',{name:'Karakterim',exact:true}).click()
  await expect(sheet(owner).getByRole('button',{name:'Erkek',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(sheet(owner).getByRole('button',{name:'Kısa tıraş',exact:true})).toHaveAttribute('aria-pressed','true')
  expect(engineErrors).toEqual([])
 }finally{
  await Promise.allSettled([ownerContext.close(),guestContext.close()])
 }
})

test('a default character can be edited offline and synced after closing the tab',async({browser})=>{
 test.setTimeout(90000)
 const context=await browser.newContext(mobile)
 await context.route('**/godot/**',route=>route.abort())
 const page=await context.newPage()
 const profile=page=>page.locator('#profile-popover').getByRole('button',{name:'Karakterim',exact:true})
 const openEditor=async page=>{await page.getByRole('button',{name:'Profil menüsünü aç'}).click();await profile(page).click()}
 const queuedLook=(page,room)=>page.evaluate(room=>{
  const avatars=JSON.parse(localStorage.getItem(`bizim-avatars-${room}`)||'{}')
  return Object.values(avatars)[0]?.hair||null
 },room)
 try{
  await register(page,'Duru')
  const card=page.locator('.character-card')
  await card.getByRole('button',{name:'Tasarla'}).click()
  await sheet(page).getByRole('button',{name:'Şimdilik atla'}).click()
  await expect(card.getByText('Karakterin hazır')).toBeVisible()
  await page.getByRole('button',{name:'Ortak oda oluştur'}).click()
  await expect(page).toHaveURL(/room=[A-Z0-9]{10}$/)
  const home=page.url(),room=new URL(home).searchParams.get('room')
  await expect(page.locator('.profile-chip svg.character-portrait')).toBeVisible({timeout:30000})
  await expect.poll(()=>queuedLook(page,room)).toBeNull()

  await context.setOffline(true)
  await openEditor(page)
  await expect(sheet(page).getByRole('button',{name:'Yana taralı',exact:true})).toHaveAttribute('aria-pressed','true')
  await sheet(page).getByRole('button',{name:'Topuz',exact:true}).click()
  await sheet(page).getByRole('button',{name:'Görünümü kaydet'}).click()
  await expect(sheet(page)).toHaveCount(0)
  await expect.poll(()=>queuedLook(page,room)).toBe('bun')
  await page.close()

  await context.setOffline(false)
  const restored=await context.newPage()
  await restored.goto(home)
  await expect(restored.locator('.profile-chip svg.character-portrait')).toBeVisible({timeout:30000})
  await expect.poll(()=>queuedLook(restored,room),{timeout:20000}).toBeNull()
  await openEditor(restored)
  await expect(sheet(restored).getByRole('button',{name:'Topuz',exact:true})).toHaveAttribute('aria-pressed','true')
 }finally{await context.close()}
})

test('touch walks the avatar, autonomous Misket remains separate and care still saves',async({browser})=>{
 test.setTimeout(175000)
 const context=await browser.newContext({...mobile,reducedMotion:'reduce'})
 try{
  const page=await context.newPage()
  await register(page,'Arda')
  await page.getByRole('button',{name:'Rastgele bir karakter seç'}).click()
  await page.getByRole('button',{name:'Ortak oda oluştur'}).click()
  await houseReady(page)
  const scene=page.locator('.godot-scene')
  await expect(scene).toHaveAttribute('data-life-player-room','home')
  await expect(scene).toHaveAttribute('data-cat-id','shared-misket')
  await page.getByRole('button',{name:'Ev planı',exact:true}).click()
  await expect(scene).toHaveAttribute('data-camera-mode','plan')
  const start=await scene.getAttribute('data-life-player-position')
  const box=await scene.boundingBox()
  for(const [x,y] of [[.62,.66],[.63,.56],[.49,.70],[.58,.59],[.42,.62]]){
   await page.touchscreen.tap(box.x+box.width*x,box.y+box.height*y)
   if(await expect(scene).not.toHaveAttribute('data-life-player-position',start,{timeout:1500}).then(()=>true,()=>false))break
  }
  await expect(scene).not.toHaveAttribute('data-life-player-position',start)
  await expect(scene).toHaveAttribute('data-life-player-room','home')
  await page.locator('.house-compass').getByRole('button',{name:'Mutfak',exact:true}).click()
  await expect(scene).toHaveAttribute('data-life-player-room','feed',{timeout:20000})
  await expect(scene).toHaveAttribute('data-life-player-state','idle',{timeout:12000})
  const maintenance=page.locator('.house-maintenance')
  const water=maintenance.getByRole('button',{name:'Suyu değiştir'})
  // A walk candidate near the bowl can already have selected this interaction.
  if(await water.isVisible())await water.click()
  await expect(maintenance).toContainText('Su bugün tazelendi',{timeout:18000})
  const feed=(await openToday(page)).getByRole('button',{name:'Besle',exact:true})
  if(await feed.isEnabled())await feed.click()
  await expect(page.locator('.care-overview')).toContainText('%100',{timeout:15000})
  await page.locator('.house-compass').getByRole('button',{name:'Banyo',exact:true}).click()
  await expect(scene).toHaveAttribute('data-life-player-room','bath',{timeout:25000})
  await expect(scene).toHaveAttribute('data-life-player-state','idle',{timeout:15000})
  await maintenance.getByRole('button',{name:'Kumu temizle'}).click()
  await expect(maintenance).toContainText('Kum kabı temiz',{timeout:18000})
 }finally{await context.close()}
})

// Every theme at phone width, in dark mode with reduced motion: all seven sections are reachable,
// long sections scroll inside the sheet, touch targets stay large and nothing overflows sideways.
test('the editor fits a phone in all five themes, dark mode and reduced motion',async({browser})=>{
 test.setTimeout(150000)
 const context=await browser.newContext({...mobile,colorScheme:'dark',reducedMotion:'reduce'})
 await context.route('**/godot/**',route=>route.abort())
 const page=await context.newPage()
 try{
  await register(page,'Tema')
  const {themes}=await import('../../src/themes.js')
  for(const theme of themes){
   await page.getByRole('button',{name:theme.name,exact:true}).click()
   await expect(page.locator('html')).toHaveAttribute('data-theme',theme.id)
   await page.locator('.character-card').getByRole('button',{name:/Tasarla|Düzenle/}).click()
   const editor=sheet(page)
   await expect(editor).toBeVisible()
   await expect(editor).toHaveCSS('animation-name','none')
   await expect(editor.getByRole('tab')).toHaveCount(7)
   for(const name of ['Saç','Yüz','Vücut','Makyaj','Kıyafet','Aksesuar','Hazır']){
    await editor.getByRole('tab',{name}).click()
    await expect(editor.getByRole('tab',{name})).toHaveAttribute('aria-selected','true')
    await expect(editor.getByRole('tab',{name})).toBeInViewport()
   }
   const layout=await editor.evaluate(node=>{
    const panel=node.querySelector('.character-options'),box=node.getBoundingClientRect()
    const targets=[...node.querySelectorAll('.character-options button,.character-tabs button,.character-gender button')].map(b=>b.getBoundingClientRect())
    return {sheet:node.scrollWidth<=node.clientWidth+1&&box.right<=innerWidth&&box.left>=0,page:document.documentElement.scrollWidth<=innerWidth,
     small:targets.filter(r=>r.height<40||r.width<40).length,panelScrolls:getComputedStyle(panel).overflowY}
   })
   expect(layout,theme.id).toEqual({sheet:true,page:true,small:0,panelScrolls:'auto'})
   await editor.getByRole('tab',{name:'Yüz'}).click()
   const panel=editor.locator('.character-options')
   expect(await panel.evaluate(node=>node.scrollHeight>node.clientHeight)).toBe(true)
   await panel.evaluate(node=>node.scrollTo({top:node.scrollHeight}))
   await expect(editor.getByRole('button',{name:'Göz altı ben',exact:true})).toBeInViewport()
   await editor.getByRole('tab',{name:'Kıyafet'}).click()
   await snap(page,`6-editor-${theme.id}-koyu`)
   await editor.getByRole('button',{name:'Kapat'}).click()
   await expect(editor).toHaveCount(0)
  }
 }finally{await context.close()}
})
