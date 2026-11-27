import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
const GODOT_ENTRY='/godot/'+JSON.parse(readFileSync('src/godotBundle.json','utf8')).entry
import {defaultRoomLayout,defaultLook,dimensions,bounds,PRODUCTS,item} from '../../src/roomCatalog.js'
import {avatarPalette,defaultAvatar} from '../../functions/world/appearance.js'
function snapshot(room='home'){
 const items=defaultRoomLayout(room)
 return {room,layout:{items:Object.fromEntries(Object.entries(items).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}])),look:defaultLook(room)},cat:{x:0,z:2.4,route:[],mode:'idle',elapsed:0,thought:'',emotion:'happy'},lighting:{mode:'day',sunColor:'#fff1d6',lampsOn:true,background:'#fff3dd'},pet:{name:'Misket'},motion:false,selected:null,editing:false}
}

test('the exported 3D model visibly walks and performs each dance with motion effects off',async({page})=>{
 test.setTimeout(180000)
 await page.setViewportSize({width:390,height:540})
 await page.addInitScript(()=>{
  window.auditFrames={}
  window.addEventListener('message',event=>{
   if(event.data?.action==='preview')window.auditFrames[event.data.captureId]=event.data.image
  })
 })
 await page.goto(GODOT_ENTRY)
 await page.waitForFunction(()=>typeof window.bizimReceive==='function')
 const frame={...snapshot(),cameraMode:'plan',quality:'economy',sceneRevision:1}
 frame.layout.items={}
 frame.cat.room='bath'
 frame.rooms={sleep:snapshot('sleep').layout,feed:snapshot('feed').layout,bath:snapshot('bath').layout}
 const actor={room:'home',x:1,z:0,y:0,rotation:-Math.PI/2,state:'idle',moving:false,poseTime:0,appearanceVersion:1,
  look:{...avatarPalette(defaultAvatar()),top:'hoodie',topColorPaint:'#e92dc5',shoesPaint:'#2ff64b'}}
 frame.life={uid:'test',players:{test:actor},doors:[]}
 const send=()=>page.evaluate(data=>window.bizimReceive(JSON.stringify(data)),frame)
 await send()
 await page.waitForTimeout(650)
 let next=0
 async function paintedPose(color){
  const id=String(++next)
  await page.evaluate(id=>window.bizimCapture(id),id)
  await page.waitForFunction(id=>window.auditFrames[id],id)
  return page.evaluate(async({id,color})=>{
   const bitmap=await createImageBitmap(await (await fetch(window.auditFrames[id])).blob())
   const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),context=canvas.getContext('2d')
   context.drawImage(bitmap,0,0)
   const {data}=context.getImageData(0,0,bitmap.width,bitmap.height),pixels=[]
   for(let i=0;i<data.length;i+=4){
    const red=data[i],green=data[i+1],blue=data[i+2]
    const match=color==='shoes'?green>red+40&&green>blue+22:red>green+45&&blue>green+30
    if(match)pixels.push([i/4%bitmap.width,Math.floor(i/4/bitmap.width)])
   }
   bitmap.close()
   if(pixels.length<6)return []
   const x=Math.min(...pixels.map(([x])=>x)),y=Math.min(...pixels.map(([,y])=>y))
   return pixels.map(([px,py])=>`${px-x},${py-y}`)
  },{id,color})
 }
 const strides=[]
 for(let i=0;i<8;i++){
  Object.assign(actor,{moving:true,state:'walking',x:1-i*.25,poseTime:i*.10})
  await send()
  await page.waitForTimeout(90)
  strides.push((await paintedPose('shoes')).join('|'))
 }
 expect(strides.every(Boolean)).toBe(true)
 expect(new Set(strides).size).toBeGreaterThan(4)
 const styles=[]
 for(const pose of ['dance','dance_step','dance_spin']){
  Object.assign(actor,{moving:false,state:pose})
  const poses=[]
  for(const t of [.18,.55,1.1]){
   actor.poseTime=t
   await send()
   await page.waitForTimeout(175)
   poses.push((await paintedPose('top')).join('|'))
  }
  expect(poses.every(Boolean)).toBe(true)
  expect(new Set(poses).size).toBeGreaterThan(2)
  styles.push(poses.join(';'))
 }
 expect(new Set(styles).size).toBe(3)
})

test('the 2D fallback animates each dance and follows the player across the same doorway',async({browser})=>{
 test.setTimeout(120000)
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'})
 const page=await context.newPage()
 try{
  await page.addInitScript(look=>{
   const getContext=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    return type.startsWith('webgl')?null:getContext.call(this,type,...args)
   }
   localStorage.setItem('bizim-room','FALLBACK01')
   localStorage.setItem('bizim-person','Deneme')
   localStorage.setItem('bizim-avatars-FALLBACK01',JSON.stringify({Deneme:{...look,version:1}}))
   localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',lamps:'off',quality:'economy',cameraMode:'plan'}))
  },defaultAvatar())
  await page.goto('/')
  const scene=page.locator('.illustrated-scene'),canvas=scene.locator('canvas')
  await page.getByRole('button',{name:'Çizgisel görünümü aç'}).click({timeout:65000})
  await expect(scene).toHaveAttribute('data-renderer','canvas-2d',{timeout:65000})
  await expect(scene).toHaveAttribute('data-life-player-state','idle')
  // Compare the actual canvas around the centered avatar while it dances in place.
  const sample=()=>canvas.evaluate(c=>Array.from(c.getContext('2d').getImageData(c.width/2-17,c.height*.6-40,34,42).data))
  const styles=[]
  for(const [label,pose] of [['Ritim tut','dance'],['Yan adım dansı','dance_step'],['Dönerek dans et','dance_spin']]){
   await page.getByRole('button',{name:'Karakter hareketleri'}).click()
   await page.getByRole('button',{name:label,exact:true}).click()
   await expect(scene).toHaveAttribute('data-life-player-state',pose)
   const first=await sample()
   await expect.poll(async()=>{const next=await sample();return next.filter((channel,i)=>Math.abs(channel-first[i])>25).length}).toBeGreaterThan(25)
   styles.push(first.join(','))
  }
  expect(new Set(styles).size).toBe(3)

  await scene.evaluate(el=>{
   window.cameraSamples=[]
   window.cameraProbe=setInterval(()=>window.cameraSamples.push({
    room:el.dataset.lifePlayerRoom,
    floor:el.dataset.cameraFloor.split(',').map(Number),
    player:el.dataset.lifePlayerState,
   }),30)
  })
  await page.locator('.house-compass').getByRole('button',{name:'Yatak Odası',exact:true}).click()
  await expect(scene).toHaveAttribute('data-life-player-room','sleep',{timeout:20000})
  await expect(scene).toHaveAttribute('data-life-player-state','idle')
  const samples=await page.evaluate(()=>{clearInterval(window.cameraProbe);return window.cameraSamples})
  const edge=samples.findIndex(item=>item.room==='sleep')
  expect(edge).toBeGreaterThan(4)
  const [x,z]=samples[0].floor
  expect(Math.hypot(samples[edge-1].floor[0]-x,samples[edge-1].floor[1]-z)).toBeGreaterThan(1)
  expect(Math.hypot(samples[edge].floor[0]-samples[edge-1].floor[0],samples[edge].floor[1]-samples[edge-1].floor[1])).toBeLessThan(.5)
  expect(samples.some(item=>['walking','room_transition'].includes(item.player))).toBe(true)
 }finally{await context.close()}
})

test('the indoor view separates looking from tapping and keeps the room editor available',async({browser})=>{
 test.setTimeout(120000)
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'})
 const page=await context.newPage()
 try{
  await page.addInitScript(()=>{
   window.roomInteractions=[]
   addEventListener('message',event=>{
    if(event.data?.type==='bizim-3d'&&['walk','cat','item','door','room'].includes(event.data.action))window.roomInteractions.push(event.data.action)
   })
   localStorage.setItem('bizim-room','INDOORVIEW')
   localStorage.setItem('bizim-person','Deniz')
   localStorage.setItem('bizim-experience',JSON.stringify({motion:false,lighting:'day',quality:'economy'}))
  })
  await page.goto('/')
  const scene=page.locator('.godot-scene'),controls=page.getByRole('group',{name:'Bakış açısı'})
  await expect(scene).toHaveAttribute('data-rendered-room','home',{timeout:65000})
  await expect(scene).toHaveAttribute('data-camera-mode','inside')
  await expect(page.locator('.startup-loader')).toBeHidden({timeout:30000})
  const box=await scene.boundingBox()
  const cdp=await context.newCDPSession(page),x=box.x+box.width*.39,y=box.y+box.height*.53
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y])=>({x,y,id:0}))})
  await touch('touchStart',[[x,y]])
  for(let i=1;i<=6;i++)await touch('touchMove',[[x+i*15,y]])
  await touch('touchEnd',[])
  await expect(scene).not.toHaveAttribute('data-camera-yaw','0')
  await expect(page.getByText('Etrafa bakmak için sürükle')).toBeHidden()
  expect(await page.evaluate(()=>window.roomInteractions)).toEqual([])
  const draggedYaw=await scene.getAttribute('data-camera-yaw')
  await controls.getByRole('button',{name:'Kediye bak'}).click()
  await expect(scene).not.toHaveAttribute('data-camera-yaw',draggedYaw)
  await page.touchscreen.tap(box.x+box.width*.5,box.y+box.height*.5)
  await expect.poll(()=>page.evaluate(()=>window.roomInteractions)).toContain('cat')

  await page.locator('.experience-settings > summary').click()
  await page.getByRole('button',{name:'Bakışı sıfırla'}).click()
  await page.getByRole('button',{name:'Oda ayarlarını kapat'}).click()
  await expect(scene).toHaveAttribute('data-camera-yaw','0')
  // The kitchen door is visible from the default indoor viewpoint.
  await page.touchscreen.tap(box.x+box.width*.53,box.y+box.height*.32)
  await expect.poll(()=>page.evaluate(()=>window.roomInteractions)).toContain('door')
  await expect(scene).toHaveAttribute('data-rendered-room','feed',{timeout:30000})
  await expect(scene).toHaveAttribute('data-camera-mode','inside')
  await expect(scene).toHaveAttribute('data-journey','idle',{timeout:12000})
  await page.getByRole('button',{name:'Evi düzenle'}).click()
  await expect(scene).toHaveAttribute('data-camera-mode','plan')
  await page.getByRole('button',{name:'Düzenlemeyi iptal et'}).click()
  await expect(scene).toHaveAttribute('data-camera-mode','inside')

  await controls.getByRole('button',{name:'Ev planı'}).click()
  await expect(scene).toHaveAttribute('data-camera-mode','plan')
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('bizim-experience')).cameraMode)).toBe('plan')
  await controls.getByRole('button',{name:'Odaya gir'}).click()
  await expect(scene).toHaveAttribute('data-camera-mode','inside')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 }finally{await context.close()}
})

test('high DPI render budget is bounded and outside-floor taps do not request walking',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true})
 const page=await context.newPage()
 try{
  await page.addInitScript(()=>{window.walkEvents=[];window.addEventListener('message',e=>{if(e.data?.action==='walk')window.walkEvents.push(e.data)})})
  await page.goto(GODOT_ENTRY);await page.waitForFunction(()=>typeof window.bizimReceive==='function')
  const send=quality=>page.evaluate(payload=>postMessage({type:'bizim-state',payload},location.origin),{...snapshot(),quality})
  const dimensions=()=>page.locator('canvas').evaluate(c=>({
   width:c.width,height:c.height,cssWidth:c.clientWidth,cssHeight:c.clientHeight,
   mobile:matchMedia('(pointer: coarse)').matches,
  }))
  const longest=async()=>{const {width,height}=await dimensions();return Math.max(width,height)}
  await send('balanced')
  const size=await dimensions()
  const balancedLimit=size.mobile?840:1080
  const highLimit=size.mobile?1024:1280
  const cssLongest=Math.max(size.cssWidth,size.cssHeight)
  expect(Math.max(size.width,size.height)).toBe(Math.min(balancedLimit,cssLongest*2))
  await send('high')
  await expect.poll(longest).toBe(Math.min(highLimit,Math.round(cssLongest*2.5)))
  await send('balanced')
  await expect.poll(longest).toBe(Math.min(balancedLimit,cssLongest*2))
  await page.touchscreen.tap(195,820);await page.touchscreen.tap(5,820)
  await page.waitForTimeout(150)
  expect(await page.evaluate(()=>window.walkEvents)).toEqual([])
 }finally{await context.close()}
})
test('editing updates only affected items and preserves the room root during repeated moves',async({page})=>{
 test.setTimeout(150000)
 await page.setViewportSize({width:420,height:420})
 const errors=[];page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addInitScript(()=>{window.updates=[];window.addEventListener('message',e=>{if(e.data?.action==='sceneReady')window.updates.push(e.data)})})
 await page.goto(GODOT_ENTRY);await page.waitForFunction(()=>typeof window.bizimReceive==='function')
 const data={...snapshot(),editing:true,quality:'economy'}
 async function send(){const count=await page.evaluate(()=>window.updates.length);await page.evaluate(v=>window.bizimReceive(JSON.stringify(v)),data);await page.waitForFunction(n=>window.updates.length>n,count);return page.evaluate(()=>window.updates.at(-1))}
 const id=Object.keys(data.layout.items).find(id=>data.layout.items[id].product==='sofa');data.selected=id
 const initial=await send(),durations=[]
 expect(initial.selectedInstance).toBeGreaterThan(0)
 for(let i=0;i<20;i++){
  data.layout.items[id].x+=.02
  data.layout.items[id].rotation=i%2?90:0;data.layout.items[id].bounds=bounds(data.layout.items[id])
  const update=await send();expect(update.rootId).toBe(initial.rootId);expect(update.selectedInstance).toBe(initial.selectedInstance);expect(update.incremental).toBe(true);expect(update.changedItems).toBe(1);durations.push(update.buildMs)
 }
 // Material/scale replacement, deletion, undo and light removal share this path.
 data.layout.items[id].color='#aabbcc';expect((await send()).rootId).toBe(initial.rootId)
 const lamp=Object.keys(data.layout.items).find(id=>data.layout.items[id].product==='lamp'),saved=data.layout.items[lamp]
 delete data.layout.items[lamp];expect((await send()).changedItems).toBe(1)
 data.layout.items[lamp]=saved;expect((await send()).changedItems).toBe(1)
 data.layout.look.wallpaper='stars';expect((await send()).incremental).toBe(false)
 await page.evaluate(()=>window.bizimPause(true))
 console.log('Incremental editing build milliseconds:',JSON.stringify({initial:initial.buildMs,maxMove:Math.max(...durations),averageMove:durations.reduce((a,b)=>a+b,0)/durations.length}))
 expect(errors).toEqual([])
})
test('web boot waits for saved data and returning rooms reuse their prepared scene',async({page})=>{
 test.setTimeout(90000)
 await page.addInitScript(()=>{window.preparedScenes=[];window.addEventListener('message',e=>{if(e.data?.type==='bizim-3d'&&e.data.action==='sceneReady')window.preparedScenes.push(e.data)})})
 const started=Date.now()
 await page.goto(GODOT_ENTRY)
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 const engineMs=Date.now()-started
 await page.waitForTimeout(300)
 expect(await page.evaluate(()=>window.preparedScenes.length)).toBe(0)
 for(const [index,room] of ['home','feed','home'].entries()){
  await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),{...snapshot(room),sceneRevision:index+1})
  await page.waitForFunction(count=>window.preparedScenes.length===count,index+1)
 }
 const scenes=await page.evaluate(()=>window.preparedScenes)
 console.log('Godot startup/scene metrics:',JSON.stringify({engineMs,scenes}))
 expect(scenes.map(s=>s.cacheHit)).toEqual([false,false,true])
 expect(scenes[2].buildMs).toBeLessThan(scenes[0].buildMs)
 // A new protocol revision containing identical geometry must not rebuild it.
 await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),{...snapshot(),sceneRevision:99})
 await page.waitForTimeout(300)
 expect(await page.evaluate(()=>window.preparedScenes.length)).toBe(3)
 // Confirmed feeding must update the bowl without invalidating prepared rooms.
 const fed={...snapshot('feed'),care:{food:true},sceneRevision:100}
 await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),fed)
 await page.waitForFunction(()=>window.preparedScenes.length===4)
 const restored=await page.evaluate(()=>window.preparedScenes.at(-1))
 expect(restored.cacheHit).toBe(true);expect(restored.rootId).toBe(scenes[1].rootId)
 await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),{...fed,care:{food:false},sceneRevision:101})
 await page.waitForFunction(()=>window.preparedScenes.length===5)
 const bowl=await page.evaluate(()=>window.preparedScenes.at(-1))
 expect(bowl.incremental).toBe(true);expect(bowl.changedItems).toBe(1);expect(bowl.rootId).toBe(restored.rootId)
 await test.info().attach('startup-and-scene-metrics',{body:JSON.stringify({engineMs,scenes}),contentType:'application/json'})
})
test('Godot WebAssembly dört odanın gerçek 3D sahnesini ve katalog ürünlerini çizer',async({page})=>{
 test.setTimeout(120000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto(GODOT_ENTRY);await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 for(const room of ['home','sleep','feed','bath']){
  await page.evaluate(data=>window.bizimReceive(JSON.stringify(data)),snapshot(room));await page.waitForTimeout(500)
  await page.screenshot({path:`test-results/godot-${room}.png`})
 }
 for(const product of PRODUCTS){const data=snapshot();const v=item(product.id,product.mount==='wall'?-3.3:0,product.mount==='wall'?-5.72:0);data.layout.items={test:{...v,dimensions:dimensions(v),bounds:bounds(v)}};await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data);await page.waitForTimeout(120);await page.screenshot({path:`test-results/catalog-${product.id}.png`})}
 for(const wallpaper of ['plain','panels','dots','stars','bricks']){const data=snapshot();data.layout.look.wallpaper=wallpaper;data.layout.look.floor=wallpaper==='bricks'?'stone':'walnut';await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data);await page.waitForTimeout(200)}
 for(const [width,height] of [[360,800],[390,844],[412,915],[1280,900]]){await page.setViewportSize({width,height});await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),snapshot());await page.waitForTimeout(250);await page.screenshot({path:`test-results/godot-framing-${width}.png`})}
 expect(errors).toEqual([])
})

test('CC0 cat authored postures, coats and head accessories render in the furnished room',async({page})=>{
 test.setTimeout(120000)
 const {mkdir}=await import('node:fs/promises')
 const {homedir}=await import('node:os')
 const output=process.env.CAT_POSE_OUTPUT || `${homedir()}/Masaüstü/assets/itch/cute-pets/oyunda`
 await mkdir(output,{recursive:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.setViewportSize({width:1280,height:900})
 await page.goto(GODOT_ENTRY)
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 for(const mode of ['walk','eat','sleep','sit','drink','pet','groom']){
  const data=snapshot()
  data.cat.mode=mode==='walk'?'idle':mode
  // Walk uses a real route; a fixed position holds it still for gait inspection.
  data.cat.route=mode==='walk'?[{x:1,z:2.4}]:[]
  data.motion=true
  await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data)
  await page.waitForTimeout(1100)
  await page.screenshot({path:`${output}/${mode}.png`})
  await page.screenshot({path:`test-results/cat-${mode}.png`})
 }
 for(const coat of ['peach','beyaz','kara','kiremit','sari','lavender','galaxy','golden']){
  const data=snapshot();data.pet.coat=coat
  await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data)
  await page.waitForTimeout(350)
  await page.screenshot({path:`${output}/coat-${coat}.png`})
 }
 for(const accessory of ['bow','crown','scarf','glasses','flowerCrown','goldBell']){
  const data=snapshot();data.pet.accessory=accessory;data.cat.mode='sit'
  await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data)
  await page.waitForTimeout(350)
  await page.screenshot({path:`${output}/${accessory}.png`})
 }
 for(const toy of ['feather','laser']){
  const data=snapshot();data.pet.toy=toy
  await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data)
  await page.waitForTimeout(350)
  await page.screenshot({path:`${output}/toy-${toy}.png`})
 }
 expect(errors).toEqual([])
})

test('premium characters rebuild only the cat; effects and signatureAt are live fields',async({page})=>{
 test.setTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addInitScript(()=>{window.updates=[];window.addEventListener('message',e=>{if(e.data?.action==='sceneReady')window.updates.push(e.data)})})
 await page.setViewportSize({width:1280,height:900})
 await page.goto(GODOT_ENTRY)
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 const data=snapshot();data.motion=true
 const send=value=>page.evaluate(v=>window.bizimReceive(JSON.stringify(v)),value)
 await send(data);await page.waitForFunction(()=>window.updates.length===1)
 const first=await page.evaluate(()=>window.updates[0])
 for(const [index,character] of ['cat_ottoman_mevlevi','cat_ottoman_sultan','cat_galaxy','unknown_future_cat'].entries()){
  data.pet={...data.pet,character,effects:true,signatureAt:0}
  await send(data);await page.waitForFunction(n=>window.updates.length===n,index+2)
  const update=await page.evaluate(()=>window.updates.at(-1))
  // A character switch keeps the prepared room and swaps the cat in place.
  expect(update.rootId).toBe(first.rootId);expect(update.incremental).toBe(true)
  await page.waitForTimeout(400)
  await page.screenshot({path:`test-results/premium-${character}.png`})
 }
 data.pet={...data.pet,character:'cat_ottoman_mevlevi'}
 await send(data);await page.waitForFunction(()=>window.updates.length===6)
 const count=await page.evaluate(()=>window.updates.length)
 data.pet={...data.pet,signatureAt:Date.now(),effects:false}
 await send(data)
 await page.waitForTimeout(2500)
 await page.screenshot({path:'test-results/premium-signature.png'})
 // Live fields never rebuild or re-announce the scene.
 expect(await page.evaluate(()=>window.updates.length)).toBe(count)
 expect(errors).toEqual([])
})

// Regression: a keyed ErrorBoundary remounted the home on every tab change, rebooting
// the engine on the shared main thread (multi-second long tasks -> 3.3 s input delay).
test('switching tabs keeps the running Godot house instead of rebooting the engine',async({page})=>{
 test.setTimeout(150000)
 await page.addInitScript(()=>{if(window!==parent)return;localStorage.setItem('bizim-person','Ölçüm');localStorage.setItem('bizim-room','PERFTEST01');window.godotBoots=0;window.addEventListener('message',e=>{if(e.data?.type==='bizim-3d'&&e.data.action==='boot')window.godotBoots++})})
 await page.goto('/')
 const scene=page.locator('.godot-scene')
 await expect(scene).toHaveAttribute('data-rendered-room','home',{timeout:120000})
 const boots=await page.evaluate(()=>window.godotBoots)
 const frame=await page.locator('.godot-scene iframe').elementHandle()
 const nav=page.getByRole('navigation',{name:'Ana menü'})
 for(const name of ['Oyunlar','Notlar','Biz','Kedim'])await nav.getByRole('button',{name,exact:true}).click()
 await expect(scene).toHaveAttribute('data-rendered-room','home')
 await page.waitForTimeout(500)
 expect(await page.evaluate(()=>window.godotBoots)).toBe(boots)
 expect(await frame.evaluate(el=>el.isConnected)).toBe(true)
})

// Supply corner: `pantry` is a live field. Stock changes update the props in
// place and never re-announce/rebuild the room; a payload without it is unchanged.
test('pantry supplies render beside the bowls and update without rebuilding the room',async({page})=>{
 test.setTimeout(90000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addInitScript(()=>{window.updates=[];window.addEventListener('message',e=>{if(e.data?.action==='sceneReady')window.updates.push(e.data)})})
 await page.setViewportSize({width:390,height:844})
 await page.goto(GODOT_ENTRY);await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 const send=value=>page.evaluate(v=>window.bizimReceive(JSON.stringify(v)),value)
 const base={...snapshot('feed'),sceneRevision:1}
 await send(base);await page.waitForFunction(()=>window.updates.length===1)
 const first=await page.evaluate(()=>window.updates[0])
 await page.waitForTimeout(300)
 const bare=await page.screenshot()
 const full={food:{fill:1,color:'#e07b5a',kind:'dry',variety:'somon'},water:{fill:1,variety:'kaynak'},litter:{fill:1,color:'#8fb3c9',variety:'bentonit'},treats:3}
 const samples={full,low:{...full,food:{...full.food,fill:.08},water:{fill:.1,variety:'kaynak'}},empty:{food:null,water:null,litter:null,treats:0},wet:{...full,food:{fill:.6,color:'#7c9fd6',kind:'wet',variety:'ton'}},nullPantry:null}
 const shots={}
 for(const [name,pantry] of Object.entries(samples)){
  // Bought/used bounces run with motion on; screenshots use reduced motion for stable frames.
  await send({...base,pantry,motion:true});await page.waitForTimeout(150)
  await send({...base,pantry});await page.waitForTimeout(600)
  shots[name]=await page.screenshot({path:`test-results/pantry-${name}.png`})
 }
 // Dropping the field again (old web build) must not rebuild either.
 await send(base);await page.waitForTimeout(300)
 // No pantry update produced a new scene build.
 expect(await page.evaluate(()=>window.updates.length)).toBe(1)
 expect(first.rootId).toBeGreaterThan(0)
 expect(shots.full.equals(bare)).toBe(false)
 expect(shots.wet.equals(shots.full)).toBe(false)
 expect(shots.low.equals(shots.full)).toBe(false)
 expect(errors).toEqual([])
})

// Regression: Misket had no Godot signature, and a premium signature only played if the cat
// was rebuilt within 4 s of the tap (wall clock). The request is now a token the house sends
// once painted and visible, until Godot acknowledges it (data-signature).
test('selected cats animate at home; three named performances and Evde dene work',async({page})=>{
 test.setTimeout(150000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.setViewportSize({width:412,height:915})
 await page.addInitScript(()=>{if(window!==parent)return;localStorage.setItem('bizim-person','Ölçüm');localStorage.setItem('bizim-room','PERFTEST01')})
 await page.goto('/')
 const scene=page.locator('.godot-scene'),nav=page.getByRole('navigation',{name:'Ana menü'})
 await expect(scene).toHaveAttribute('data-rendered-room','home',{timeout:120000})
 await expect(scene).toHaveAttribute('data-performance','misket_stretch',{timeout:15000})
 await expect(scene).toHaveAttribute('data-performance','misket_stretch_delight',{timeout:60000})
 // Slow phone: the engine works 6x slower, so the tab switch and cat rebuild take seconds.
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6})
 await nav.getByRole('button',{name:'Diğer',exact:true}).click();await page.getByRole('button',{name:/Kedilerim/}).click()
 await page.getByRole('region',{name:'Kedilerim'}).getByRole('button',{name:/imza hareketini oynat/}).first().click()
 await expect(scene).toHaveAttribute('data-signature','misket_stretch:played',{timeout:30000})
 await nav.getByRole('button',{name:'Mağaza',exact:true}).click();await page.getByRole('button',{name:'🐱 Premium Kediler',exact:true}).click()
 await page.getByRole('button',{name:'Sakura kedisini evde dene'}).click()
 await expect(scene).toHaveAttribute('data-character','cat_sakura',{timeout:30000})
 await expect(scene).toHaveAttribute('data-performance','joy_hop',{timeout:30000})
 await expect(scene).toHaveAttribute('data-signature-count','1')
 // The try-on banner replays it; the cat holds still while it plays.
 await page.locator('.cat-try-on').getByRole('button',{name:'İmza',exact:true}).click()
 await expect(scene).toHaveAttribute('data-signature-count','2',{timeout:30000})
 await expect(scene).toHaveAttribute('data-behavior','signature')
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:1})
 // Manual request tokens are acknowledged once; autonomous performances have separate tokens.
 await page.waitForTimeout(1500);await expect(scene).toHaveAttribute('data-signature-count','2')
 expect(errors).toEqual([])
})

// Two-finger pinch zooms the room (CDP touch events, as Android Chrome sends them); a pinch
// never taps/walks, and one-finger taps still do.
test('two-finger pinch zooms the 3D house in and out without tapping',async({browser})=>{
 test.setTimeout(90000)
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true})
 const page=await context.newPage()
 try{
  await page.addInitScript(()=>{window.godotEvents=[];window.addEventListener('message',e=>{if(['walk','camera','cat','item','door','room'].includes(e.data?.action))window.godotEvents.push(e.data)})})
  await page.goto(GODOT_ENTRY);await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
  await page.evaluate(data=>window.bizimReceive(JSON.stringify(data)),{...snapshot(),motion:true})
  await page.waitForTimeout(500)
  const cdp=await context.newCDPSession(page)
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  async function pinch(from,to){
   await touch('touchStart',[[195-from,420],[195+from,420]])
   for(let i=1;i<=8;i++){const d=from+(to-from)*i/8;await touch('touchMove',[[195-d,420],[195+d,420]]);await page.waitForTimeout(30)}
   await touch('touchEnd',[]);await page.waitForTimeout(200)
  }
  const zoom=async()=>(await page.evaluate(()=>window.godotEvents.filter(e=>e.action==='camera').at(-1)?.zoom))??1
  await pinch(40,120)
  const zoomedIn=await zoom();expect(zoomedIn).toBeGreaterThan(2)
  await pinch(120,70)
  const zoomedOut=await zoom();expect(zoomedOut).toBeLessThan(zoomedIn);expect(zoomedOut).toBeGreaterThan(1)
  // Pinching out past the room shows the whole house.
  await pinch(120,10)
  const house=await zoom();expect(house).toBeLessThan(1);expect(house).toBeGreaterThan(.2)
  expect(await page.evaluate(()=>window.godotEvents.filter(e=>e.action==='camera').at(-1).overview)).toBe(true)
  expect(await page.evaluate(()=>window.godotEvents.filter(e=>e.action!=='camera'))).toEqual([])
  // The room button (overview command) frames the room again.
  await page.evaluate(data=>window.bizimReceive(JSON.stringify(data)),{...snapshot(),motion:true,command:{id:1,type:'overview'}})
  await page.waitForTimeout(400)
  expect(await zoom()).toBe(1)
  // The page itself is not browser-zoomed by the pinch.
  expect(await page.evaluate(()=>visualViewport.scale)).toBe(1)
  // A single-finger tap on the floor still walks the cat.
  await page.touchscreen.tap(150,500);await page.waitForTimeout(300)
  expect(await page.evaluate(()=>window.godotEvents.filter(e=>e.action==='walk').length)).toBe(1)
 }finally{await context.close()}
})

// The whole house is built once: every room is in the scene from the start, a room switch only
// moves the camera (same room roots, cacheHit, no rebuild) and a tap on another room asks to focus it.
test('switching rooms never rebuilds the house; all rooms are built once',async({page})=>{
 test.setTimeout(90000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.setViewportSize({width:412,height:915})
 await page.addInitScript(()=>{window.events=[];window.addEventListener('message',e=>{if(e.data?.type==='bizim-3d')window.events.push(e.data)})})
 await page.goto(GODOT_ENTRY);await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 const rooms=Object.fromEntries(['sleep','feed','bath'].map(room=>[room,snapshot(room).layout]))
 const send=value=>page.evaluate(v=>window.bizimReceive(JSON.stringify(v)),value)
 await send({...snapshot('home'),sceneRevision:1,rooms,motion:true})
 await page.waitForFunction(()=>window.events.some(e=>e.action==='prewarmReady'),null,{timeout:30000})
 const ready=await page.evaluate(()=>window.events.find(e=>e.action==='prewarmReady'))
 expect(ready.rooms).toBe(4)
 const first=await page.evaluate(()=>window.events.find(e=>e.action==='sceneReady'))
 const roots={home:first.rootId}
 let revision=2
 for(const room of ['feed','home','sleep','home','bath','feed']){
  const count=await page.evaluate(()=>window.events.filter(e=>e.action==='sceneReady').length)
  const others=Object.fromEntries(['home','sleep','feed','bath'].filter(id=>id!==room).map(id=>[id,snapshot(id).layout]))
  await send({...snapshot(room),sceneRevision:revision++,rooms:others,motion:true})
  await page.waitForFunction(n=>window.events.filter(e=>e.action==='sceneReady').length>n,count)
  const event=await page.evaluate(()=>window.events.filter(e=>e.action==='sceneReady').at(-1))
  expect(event.room).toBe(room);expect(event.cacheHit).toBe(true);expect(event.incremental).toBe(false);expect(event.changedItems).toBe(0)
  roots[room]??=event.rootId;expect(event.rootId).toBe(roots[room])
  await page.waitForTimeout(700)
  await page.screenshot({path:`test-results/house-${room}.png`})
 }
 expect(new Set(Object.values(roots)).size).toBe(4)
 // Zoomed out, a tap on another room asks the page to focus it.
 await send({...snapshot('feed'),sceneRevision:revision++,motion:true,command:{id:5,type:'house'}})
 await page.waitForTimeout(1200)
 await page.screenshot({path:'test-results/house-overview.png'})
 const box=await page.locator('canvas').boundingBox()
 for(const [x,y] of [[.25,.45],[.3,.5],[.2,.5],[.35,.42]]){await page.mouse.click(box.x+box.width*x,box.y+box.height*y);await page.waitForTimeout(150)}
 const asked=await page.evaluate(()=>window.events.filter(e=>e.action==='room').map(e=>e.id))
 expect(asked.length).toBeGreaterThan(0);expect(asked.every(id=>['home','sleep','bath'].includes(id))).toBe(true)
 expect(errors).toEqual([])
})
