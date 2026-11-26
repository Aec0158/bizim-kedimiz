import {test,expect} from '@playwright/test'
import {defaultAvatar} from '../../functions/world/appearance.js'
// Run with playwright.games.config.mjs: real React app + Godot, local demo data. "Göz hizası" is the
// inside view at your own character's eyes: offered only with a character, remembered on the device,
// tap still walks, a drag looks around, and the plan view is one tap away.
test.use({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true})

async function open(page,{character,experience={}}){
 await page.addInitScript(({look,experience})=>{
  if(window!==parent)return
  localStorage.setItem('bizim-person','Goz');localStorage.setItem('bizim-room','EYETEST001')
  if(look&&!localStorage.getItem('bizim-avatars-EYETEST001'))localStorage.setItem('bizim-avatars-EYETEST001',JSON.stringify({Goz:{...look,version:1,updatedAt:1}}))
  if(!localStorage.getItem('bizim-experience'))localStorage.setItem('bizim-experience',JSON.stringify({motion:true,lighting:'day',lamps:'off',quality:'economy',cameraMode:'inside',autoQuality:false,...experience}))
 },{look:character?defaultAvatar():null,experience})
 await page.goto('/')
 const scene=page.locator('.godot-scene')
 await scene.scrollIntoViewIfNeeded({timeout:30000})
 await expect(scene).toHaveAttribute('data-rendered-room',/.+/,{timeout:90000})
 await expect(page.locator('.startup-loader')).toHaveCount(0,{timeout:30000})
 return scene
}

test('without a character the inside view stays as it is and offers no first person',async({page})=>{
 test.setTimeout(150000)
 const scene=await open(page,{character:false,experience:{firstPerson:true}})
 await expect(scene).toHaveAttribute('data-camera-mode','inside',{timeout:20000})
 await expect(scene).toHaveAttribute('data-camera-view','room')
 await expect(page.locator('.house-eye-toggle')).toHaveCount(0)
})

test('Göz hizası: first person at your character, remembered, tap walks and drag looks',async({page})=>{
 test.setTimeout(240000)
 const errors=[];page.on('console',m=>{if(m.type()==='error'&&/SCRIPT ERROR|Error compiling/i.test(m.text()))errors.push(m.text())})
 const scene=await open(page,{character:true})
 await expect(scene).toHaveAttribute('data-life-player-state',/.+/,{timeout:60000})
 await expect(scene).toHaveAttribute('data-camera-view','follow',{timeout:20000})
 const toggle=page.getByRole('button',{name:'Birinci şahıs: göz hizası'})
 await expect(toggle).toHaveAttribute('aria-pressed','false')
 await toggle.click()
 await expect(toggle).toHaveAttribute('aria-pressed','true')
 await expect(scene).toHaveAttribute('data-camera-view','eye',{timeout:15000})
 await expect(page.locator('.house-look-hint')).toContainText('bakmak için sürükle')
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('bizim-experience')).firstPerson)).toBe(true)

 // A tap on the floor walks (raycast from the eye camera); the camera follows.
 const box=await scene.boundingBox(),start=await scene.getAttribute('data-life-player-position')
 await expect(scene).toHaveAttribute('data-life-player-state','idle',{timeout:20000})
 for(const [x,y] of [[.72,.8],[.3,.78],[.5,.7],[.62,.74]]){
  await page.touchscreen.tap(box.x+box.width*x,box.y+box.height*y)
  await page.waitForTimeout(900)
  if(await scene.getAttribute('data-life-player-position')!==start)break
 }
 await expect(scene).not.toHaveAttribute('data-life-player-position',start,{timeout:10000})
 await expect(scene).toHaveAttribute('data-camera-view','eye')

 // A drag turns the view without walking.
 await expect(scene).toHaveAttribute('data-life-player-state','idle',{timeout:20000})
 const before=await scene.getAttribute('data-life-player-position')
 const cdp=await page.context().newCDPSession(page),x=box.x+box.width*.5,y=box.y+box.height*.45
 const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y])=>({x,y,id:0}))})
 await touch('touchStart',[[x,y]]);for(let i=1;i<=6;i++)await touch('touchMove',[[x+i*12,y]]);await touch('touchEnd',[])
 await expect(scene).toHaveAttribute('data-look-moved','true',{timeout:8000})
 await page.waitForTimeout(600)
 await expect(scene).toHaveAttribute('data-life-player-position',before)

 // Remembered after a reload; the plan view is one tap away and comes back to the eye view.
 await page.reload()
 await expect(scene).toHaveAttribute('data-rendered-room',/.+/,{timeout:90000})
 await expect(scene).toHaveAttribute('data-camera-view','eye',{timeout:30000})
 await page.getByRole('button',{name:'Ev planı',exact:true}).click()
 await expect(scene).toHaveAttribute('data-camera-mode','plan')
 await expect(page.locator('.house-eye-toggle')).toHaveCount(0)
 await page.getByRole('button',{name:'Odaya gir',exact:true}).click()
 await expect(scene).toHaveAttribute('data-camera-view','eye',{timeout:15000})
 await page.getByRole('button',{name:'Birinci şahıs: göz hizası'}).click()
 await expect(scene).toHaveAttribute('data-camera-view','follow',{timeout:15000})
 expect(errors).toEqual([])
})
