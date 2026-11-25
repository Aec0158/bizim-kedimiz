import {test,expect} from '@playwright/test'
const gear=async(page,open=true)=>{const menu=page.locator('.room-scene-tools .experience-settings');if(await menu.evaluate(d=>d.open)!==open)await page.getByLabel('Oda ayarlarını aç').click();await expect(menu).toHaveJSProperty('open',open)}
test.use({viewport:{width:412,height:915},hasTouch:true,launchOptions:{args:['--enable-unsafe-swiftshader']}})

// Background music: nothing is fetched before the first gesture, the track follows the context,
// the home toggle stops it, a hidden page pauses it and chat media ducks it.
test('background music waits for a tap, follows context, toggles, pauses when hidden and ducks for media',async({page})=>{
 test.setTimeout(120000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const music=[];page.on('request',request=>{const path=new URL(request.url()).pathname;if(path.startsWith('/music/'))music.push(path)})
 await page.addInitScript(()=>{
  localStorage.setItem('bizim-room','ABCDEF');localStorage.setItem('bizim-person','Deneme')
  localStorage.setItem('bizim-experience',JSON.stringify({lighting:'day',motion:false,quality:'economy'}))
  window.musicElements=[];const play=HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play=function(){if(this.dataset.bizimMusic&&!window.musicElements.includes(this))window.musicElements.push(this);return play.call(this)}
 })
 const state=()=>page.evaluate(()=>({...(window.bizimMusicState?.()||{}),elements:window.musicElements.map(e=>({src:new URL(e.src||location.href).pathname,paused:e.paused}))}))
 const playing=()=>page.evaluate(()=>window.musicElements.filter(e=>!e.paused).map(e=>new URL(e.src).pathname))
 await page.goto('/')
 await expect(page.locator('.mobile-dock')).toBeVisible({timeout:30000})
 // The music toggle lives in the room gear menu; opening it would be a gesture, so only wait for the gear here.
 await expect(page.getByLabel('Oda ayarlarını aç')).toBeVisible({timeout:30000})
 await expect(page.getByRole('button',{name:'Müziği kapat',includeHidden:true})).toHaveCount(1)
 await page.waitForTimeout(2500)
 // No gesture yet: no music request, no player module, no element.
 expect(music).toEqual([])
 expect(await page.evaluate(()=>typeof window.bizimMusicState)).toBe('undefined')
 expect(await page.evaluate(()=>window.musicElements.length)).toBe(0)

 await page.locator('.topbar .brand').click()
 await expect.poll(playing,{timeout:15000}).toEqual(['/music/home-day.ogg'])
 expect(music.every(path=>path==='/music/home-day.ogg')).toBe(true)
 await expect.poll(async()=>(await state()).gain,{timeout:5000}).toBeGreaterThan(.29)
 expect((await state()).gain).toBeLessThanOrEqual(.301)

 // Oyunlar: crossfade to the games track; the home track stops after the fade.
 await page.locator('.mobile-dock button').filter({hasText:'Oyunlar'}).click()
 await expect.poll(playing,{timeout:10000}).toEqual(['/music/games.ogg'])
 expect(music).toContain('/music/games.ogg')
 expect(music.filter(path=>path.includes('night'))).toEqual([])

 // Back home and stop it with the home button.
 await page.locator('.mobile-dock button').filter({hasText:'Kedim'}).click()
 await expect.poll(playing,{timeout:10000}).toEqual(['/music/home-day.ogg'])
 await gear(page)
 await page.getByRole('button',{name:'Müziği kapat'}).click()
 await expect(page.getByRole('button',{name:'Müziği aç'})).toBeVisible()
 await expect.poll(playing,{timeout:5000}).toEqual([])
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('bizim-experience')).music)).toBe(false)
 await page.getByRole('button',{name:'Müziği aç'}).click()
 await expect.poll(playing,{timeout:5000}).toEqual(['/music/home-day.ogg'])
 await gear(page,false)

 // Hidden page pauses; visible again resumes.
 const visibility=hidden=>page.evaluate(hidden=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>hidden?'hidden':'visible'});document.dispatchEvent(new Event('visibilitychange'))},hidden)
 await visibility(true)
 await expect.poll(playing,{timeout:3000}).toEqual([])
 await visibility(false)
 await expect.poll(playing,{timeout:5000}).toEqual(['/music/home-day.ogg'])

 // A playing (unmuted) chat-style media element ducks the music to 20%; it comes back afterwards.
 await expect.poll(async()=>(await state()).gain,{timeout:5000}).toBeGreaterThan(.29)
 await page.evaluate(()=>{const a=document.createElement('audio');a.id='chat-media';a.loop=true;a.src='/music/games.ogg';document.body.append(a);return a.play()})
 await expect.poll(async()=>(await state()).ducked,{timeout:5000}).toBe(true)
 await expect.poll(async()=>(await state()).gain,{timeout:5000}).toBeLessThan(.07)
 await page.evaluate(()=>document.getElementById('chat-media').pause())
 await expect.poll(async()=>(await state()).gain,{timeout:5000}).toBeGreaterThan(.29)

 // Settings: separate toggle and volume slider; layout stays within 412 px.
 await gear(page)
 await expect(page.getByLabel('Arka plan müziği')).toBeChecked()
 await expect(page.getByLabel('Etkileşim sesleri')).not.toBeChecked()
 await page.getByLabel('Müzik seviyesi').fill('0.5')
 await expect.poll(async()=>(await state()).volume).toBe(.5)
 await page.getByLabel('Arka plan müziği').uncheck()
 await expect.poll(playing,{timeout:5000}).toEqual([])
 await expect(page.getByRole('button',{name:'Müziği aç'})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 expect(errors).toEqual([])
})
