import {test,expect} from '@playwright/test'
import {defaultRoomLayout,defaultLook,dimensions,bounds,PRODUCTS,item} from '../../src/roomCatalog.js'
function snapshot(room='home'){
 const items=defaultRoomLayout(room)
 return {room,layout:{items:Object.fromEntries(Object.entries(items).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}])),look:defaultLook(room)},cat:{x:0,z:2.4,route:[],mode:'idle',elapsed:0,thought:'',emotion:'happy'},lighting:{mode:'day',sunColor:'#fff1d6',lampsOn:true,background:'#fff3dd'},pet:{name:'Misket'},motion:false,selected:null,editing:false}
}
test('Godot WebAssembly dört odanın gerçek 3D sahnesini ve katalog ürünlerini çizer',async({page})=>{
 test.setTimeout(120000)
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto('/godot/index.html');await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 for(const room of ['home','sleep','feed','bath']){
  await page.evaluate(data=>window.bizimReceive(JSON.stringify(data)),snapshot(room));await page.waitForTimeout(500)
  await page.screenshot({path:`test-results/godot-${room}.png`})
 }
 for(const product of PRODUCTS){const data=snapshot();const v=item(product.id,0,0);data.layout.items={test:{...v,dimensions:dimensions(v),bounds:bounds(v)}};await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data);await page.waitForTimeout(70)}
 for(const wallpaper of ['plain','panels','dots','stars','bricks']){const data=snapshot();data.layout.look.wallpaper=wallpaper;data.layout.look.floor=wallpaper==='bricks'?'stone':'walnut';await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),data);await page.waitForTimeout(200)}
 for(const [width,height] of [[360,800],[390,844],[412,915],[1280,900]]){await page.setViewportSize({width,height});await page.evaluate(value=>window.bizimReceive(JSON.stringify(value)),snapshot());await page.waitForTimeout(250);await page.screenshot({path:`test-results/godot-framing-${width}.png`})}
 expect(errors).toEqual([])
})
