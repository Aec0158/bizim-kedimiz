import {chromium} from '@playwright/test'
import {readFile,mkdir} from 'node:fs/promises'
import {defaultRoomLayout,defaultLook,dimensions,bounds} from '../src/roomCatalog.js'
const base=process.argv[2]||'https://bizim-kedimiz.onrender.com'
const local=JSON.parse(await readFile('public/godot/manifest.json','utf8'))
const remote=await fetch(base+'/godot/manifest.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Manifest HTTP '+r.status);return r.json()})
if(JSON.stringify(local)!==JSON.stringify(remote))throw Error('Canlı Godot sürümü doğrulanan paketle eşleşmiyor.')
const wasm=await fetch(base+'/godot/index.wasm',{method:'HEAD'})
if(!wasm.ok||!wasm.headers.get('content-type')?.includes('application/wasm'))throw Error('WASM sunum/MIME hatası')
const browser=await chromium.launch({headless:true})
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.goto(base+'/godot/index.html')
 await page.waitForFunction(()=>typeof window.bizimReceive==='function',null,{timeout:60000})
 const items=defaultRoomLayout('home')
 const snapshot={room:'home',layout:{items:Object.fromEntries(Object.entries(items).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}])),look:defaultLook('home')},cat:{x:0,z:2.4,route:[],mode:'idle',elapsed:1,thought:'',emotion:'happy'},lighting:{mode:'day',sunColor:'#fff1d6',lampsOn:true,background:'#fff3dd'},pet:{name:'Misket'},quality:'balanced',motion:false,selected:null,editing:false}
 await page.evaluate(data=>window.bizimReceive(JSON.stringify(data)),snapshot)
 await page.waitForTimeout(1000)
 await mkdir('test-results',{recursive:true})
 await page.screenshot({path:'test-results/godot-production.png'})
 if(errors.length)throw Error(errors.join('\n'))
 console.log('PASS: production manifest, WASM MIME and mobile Godot 3D render. No account or database mutation.')
}finally{await browser.close()}
