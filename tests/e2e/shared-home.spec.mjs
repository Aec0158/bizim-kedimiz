import {expect,test} from '@playwright/test'

const mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'}
const password='WorldTest831!'

async function register(page,name,path='/') {
 const email='shared-world-'+name.toLowerCase()+'-'+Date.now()+'@example.com'
 await page.addInitScript(()=>localStorage.setItem('bizim-experience',JSON.stringify({
  motion:true,lighting:'day',lamps:'off',quality:'economy',cameraMode:'inside',
 })))
 await page.goto(path)
 await page.getByRole('tab',{name:'Hesap oluştur'}).click()
 await page.getByLabel('E-posta adresin').fill(email)
 await page.getByLabel('Şifren').fill(password)
 await page.getByRole('button',{name:'Ücretsiz hesap oluştur'}).click()
 await page.getByLabel('Sana nasıl seslenelim?').fill(name)
}

async function goTo(page,room,expected) {
 await page.bringToFront()
 const scene=page.locator('.godot-scene')
 await page.getByRole('button',{name:/^Oda seç ·/}).click()
 await page.getByRole('navigation',{name:'Oda seçimi'}).getByRole('button',{name:room,exact:true}).click()
 await expect(scene).toHaveAttribute('data-life-player-room',expected,{timeout:24000})
 await expect(scene).toHaveAttribute('data-life-player-state','idle',{timeout:15000})
}

async function tapPartner(page) {
 await page.bringToFront()
 const scene=page.locator('.godot-scene')
 if(await page.getByRole('button',{name:'Ev planı',exact:true}).count()){
  await page.getByRole('button',{name:'Ev planı',exact:true}).click()
 }
 await expect(scene).toHaveAttribute('data-camera-mode','plan')
 await expect(scene).toHaveAttribute('data-peer-projection-mode','plan')
 await expect(scene).toHaveAttribute('data-peer-screen',/^[-.\d]+,[-.\d]+$/,{timeout:13000})
 const [x,y]=(await scene.getAttribute('data-peer-screen')).split(',').map(Number)
 const box=await scene.boundingBox()
 await page.touchscreen.tap(box.x+x*box.width,box.y+y*box.height)
}

test('two real accounts walk in the same 3D home, change clothes and consent to a shared memory',async({browser},testInfo)=>{
 test.setTimeout(215000)
 const ownerContext=await browser.newContext(mobile),guestContext=await browser.newContext(mobile)
 const owner=await ownerContext.newPage(),guest=await guestContext.newPage()
 const first=owner.locator('.godot-scene'),second=guest.locator('.godot-scene')
 for(const page of [owner,guest])page.setDefaultTimeout(18000)
 const engineErrors=[]
 for(const page of [owner,guest]) page.on('console',message=>{
  if(message.type()==='error'&&/SCRIPT ERROR|Error compiling/i.test(message.text()))engineErrors.push(message.text())
 })
 try {
  await register(owner,'Deniz')
  await owner.getByRole('button',{name:'Ortak oda oluştur'}).click()
  await expect(owner).toHaveURL(/room=[A-Z0-9]{10}$/)
  const invite=new URL(owner.url()).searchParams.get('room')
  await expect(first).toHaveAttribute('data-life-player-room','sleep',{timeout:80000})
  await expect(first).toHaveAttribute('data-rendered-room','sleep',{timeout:30000})
  await expect(owner.locator('.startup-loader')).toHaveCount(0,{timeout:30000})
  const start=await first.getAttribute('data-life-player-position'),view=await first.boundingBox()
  const session=await ownerContext.newCDPSession(owner),x=view.x+view.width*.53,y=view.y+view.height*.42
  const touch=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y])=>({x,y,id:0}))})
  await touch('touchStart',[[x,y]])
  for(let i=1;i<=4;i++)await touch('touchMove',[[x+i*10,y]])
  await touch('touchEnd',[])
  await expect(first).not.toHaveAttribute('data-camera-yaw','0')
  await expect(first).toHaveAttribute('data-life-player-position',start)

  // Real touch events on the canvas, including an initially obstructed tile.
  await owner.getByRole('button',{name:'Ev planı',exact:true}).click()
  await expect(first).toHaveAttribute('data-camera-mode','plan')
  for(const [px,py] of [[.62,.66],[.63,.56],[.49,.70],[.58,.59],[.42,.62]]){
   await owner.touchscreen.tap(view.x+view.width*px,view.y+view.height*py)
   await owner.waitForTimeout(430)
   if(await first.getAttribute('data-life-player-position')!==start)break
  }
  await expect(first).not.toHaveAttribute('data-life-player-position',start)
  await goTo(owner,'Salon','home')
  await register(guest,'Ada','/?room='+invite)
  await guest.getByRole('button',{name:'Odaya katıl · '+invite}).click()
  await owner.bringToFront()
  await owner.getByRole('button',{name:'Onayla',exact:true}).click()
  await guest.bringToFront()
  await expect(second).toHaveAttribute('data-life-player-room','sleep',{timeout:80000})
  await expect(first).toHaveAttribute('data-life-player-room','home')
  await expect(guest.locator('.startup-loader')).toHaveCount(0,{timeout:30000})
  await goTo(guest,'Salon','home')
  await expect(second).toHaveAttribute('data-life-visible-players','2')
  await owner.bringToFront()
  await expect(first).toHaveAttribute('data-life-visible-players','2')

  await owner.getByRole('button',{name:'Karakterin',exact:true}).click()
  await owner.getByRole('button',{name:'Kıvırcık',exact:true}).click()
  await owner.getByRole('button',{name:'Görünümü kaydet'}).click()
  await expect(first).toHaveAttribute('data-life-appearance','2')

  await tapPartner(owner)
  await owner.getByRole('button',{name:'Sarıl',exact:true}).click()
  await guest.bringToFront()
  await guest.getByRole('button',{name:'Kabul et',exact:true}).click()
  await expect(second).toHaveAttribute('data-life-player-state','hug',{timeout:18000})
  await expect(second).toHaveAttribute('data-life-player-state','idle',{timeout:12000})

  await tapPartner(owner)
  await owner.getByRole('button',{name:'Birlikte fotoğraf çekil',exact:true}).click()
  await guest.bringToFront()
  await guest.getByRole('button',{name:'Kabul et',exact:true}).click()
  await owner.bringToFront()
  await owner.getByRole('button',{name:'Odaya gir',exact:true}).click()
  await owner.getByRole('button',{name:'Fotoğrafı kaydet',exact:true}).click({timeout:27000})
  await expect(owner.getByText('Anınız albüme eklendi.')).toBeVisible({timeout:12000})
  await owner.screenshot({path:testInfo.outputPath('ortak-ev.png')})

  await guestContext.close()
  await expect(first).toHaveAttribute('data-life-players','1',{timeout:16000})
  expect(engineErrors).toEqual([])
 } finally {
  await Promise.allSettled([ownerContext.close(),guestContext.close()])
 }
})
