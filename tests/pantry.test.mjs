import test from 'node:test'
import assert from 'node:assert/strict'
import {PANTRY_TYPES,PANTRY_VARIETIES,PANTRY_SKUS,PANTRY_SKU_INDEX,STARTER_KIT,PANTRY_LIMITS,largestPack,sizesFor} from '../src/pantryCatalog.js'
import {slotSummary,consumePatch,resolveVariety,pantryPurchasePatch,starterPatch,needsStarter,treatPatch,nextTreat,treatJoyNow,mealJoyNow,pantryJoyBonus,godotPantrySummary,storeOf,storeVarieties,drawnPacks,storageContents,storageAlerts,STORES,formatAmount,varietyLine,unitPrice,partnerPantryNotice,pantrySeen} from '../src/pantryModel.js'
import {applyRoomPatch} from '../src/pantryActions.js'
import {storageSpots,STORAGE_SIZE} from '../src/pantryStorage.js'
import {defaultRoomLayout,bounds,item} from '../src/roomCatalog.js'
import {shopState,spentCoins,COIN_RATES} from '../src/shopModel.js'
const H=3600000,now=1_800_000_000_000
const room=(extra={})=>({members:{ownerUid:'a',partnerUid:'b'},careLog:Array.from({length:200},(_,i)=>({id:String(i+1),actorUid:'a',action:'pet',at:now-1000-i})),...extra})
const starter=()=>applyRoomPatch({},starterPatch(undefined,{uid:'a',at:now})).pantry

test('catalogue: required varieties and sizes, generic ids that match their type',()=>{
 const count=t=>PANTRY_VARIETIES.filter(v=>v.type===t).length
 assert.ok(count('dry')>=8);assert.ok(count('wet')>=5);assert.equal(count('water'),3);assert.equal(count('litter'),4);assert.ok(count('snack')>=6)
 for(const v of PANTRY_VARIETIES){assert.ok(v.id.startsWith(v.type));assert.ok(!v.id.includes('_'));assert.match(v.color,/^#[0-9a-f]{6}$/);assert.ok(v.icon&&v.detail&&v.title)}
 assert.deepEqual(sizesFor(PANTRY_VARIETIES.find(v=>v.id==='dryTavuk')).map(s=>s[0]),[400,1500,3000,7000])
 assert.deepEqual(sizesFor(PANTRY_VARIETIES.find(v=>v.id==='wetTavukPate')).map(s=>s[0]),[85,510,1020])
 assert.deepEqual(sizesFor(PANTRY_VARIETIES.find(v=>v.id==='waterKaynak')).map(s=>s[0]),[5000,10000,19000])
 assert.deepEqual(sizesFor(PANTRY_VARIETIES.find(v=>v.id==='litterBentonit')).map(s=>s[0]),[5000,10000,20000])
 assert.deepEqual(Object.fromEntries(PANTRY_TYPES.map(t=>[t.id,t.portion])),{dry:60,wet:85,snack:1,water:500,litter:2500})
 assert.equal(new Set(PANTRY_SKUS.map(s=>s.id)).size,PANTRY_SKUS.length)
 for(const id of Object.keys(STARTER_KIT))assert.ok(PANTRY_VARIETIES.some(v=>v.id===id))
 assert.deepEqual(STARTER_KIT,{dryTavuk:1500,wetTavukPate:510,waterKaynak:10000,litterBentonit:10000,snackCubuk:5})
})
test('pricing: bigger packs are cheaper per kg / L / piece; premium costs more; basics stay affordable',()=>{
 for(const v of PANTRY_VARIETIES){const skus=PANTRY_SKUS.filter(s=>s.variety===v.id);for(let i=1;i<skus.length;i++)assert.ok(skus[i].price/skus[i].amount<skus[i-1].price/skus[i-1].amount,`${skus[i].id} per unit`)}
 const per=id=>PANTRY_SKU_INDEX[id].price/PANTRY_SKU_INDEX[id].amount
 assert.ok(per('dryOrdek_3000')>per('dryTavuk_3000'));assert.ok(per('litterSilika_10000')>per('litterBentonit_10000'));assert.ok(per('waterMineral_10000')>per('waterKaynak_10000'))
 // A typical couple's day: 10 unique care actions + the shared daily quest = 45 Pati Parası.
 const daily=10*COIN_RATES.care+COIN_RATES.team
 const basic=3*60*per('dryTavuk_1500')+500*per('waterKaynak_10000')+2500*per('litterBentonit_10000')
 assert.ok(basic<=0.4*daily,`basic day ${basic.toFixed(1)} of ${daily}`)
 // Even with the smallest packs a basic day stays under 40 %.
 assert.ok(3*60*per('dryTavuk_400')+500*per('waterKaynak_5000')+2500*per('litterBentonit_5000')<=0.4*daily)
 // One basic dry meal costs less than the 3 coins a feed earns.
 assert.ok(60*per('dryTavuk_1500')<COIN_RATES.care)
 assert.equal(unitPrice(PANTRY_SKU_INDEX.dryTavuk_3000),'36 🐾/kg');assert.equal(unitPrice(PANTRY_SKU_INDEX.snackCubuk_5),'2,4 🐾/adet');assert.equal(unitPrice(PANTRY_SKU_INDEX.waterKaynak_19000),'0,9 🐾/L')
})
test('starter kit: once, exact amounts, never resets existing stock',()=>{
 assert.ok(needsStarter(undefined));const p=starter();assert.ok(!needsStarter(p))
 assert.equal(p.stock.dryTavuk,1500);assert.equal(p.stock.snackCubuk,5)
 assert.throws(()=>starterPatch(p,{uid:'a',at:now}),/zaten/)
 const patch=starterPatch({stock:{dryTavuk:60}},{uid:'b',at:now});assert.equal(patch['pantry/stock/dryTavuk'],1560)
})
test('consumption: one portion of the chosen, in-use or first in-stock variety',()=>{
 let p=starter()
 assert.deepEqual(slotSummary(p,'food'),{variety:'dryTavuk',portions:25+6,low:false,empty:false,name:'öğün'})
 assert.equal(slotSummary(p,'water').portions,20);assert.equal(slotSummary(p,'litter').portions,4);assert.equal(slotSummary(p,'treat').portions,5)
 const patch=consumePatch(p,'food',{at:now});assert.equal(patch['pantry/stock/dryTavuk'],1440);assert.deepEqual(patch['pantry/use/food'],{variety:'dryTavuk',at:now})
 p=applyRoomPatch({pantry:p},consumePatch(p,'food',{variety:'wetTavukPate',at:now})).pantry
 assert.equal(p.stock.wetTavukPate,425);assert.equal(p.inUse.food,'wetTavukPate');assert.equal(resolveVariety(p,'food'),'wetTavukPate')
 p=applyRoomPatch({pantry:p},consumePatch(p,'water',{at:now})).pantry;assert.equal(p.stock.waterKaynak,9500)
 p=applyRoomPatch({pantry:p},consumePatch(p,'litter',{at:now})).pantry;assert.equal(p.stock.litterBentonit,7500)
 // in-use runs out: the next one in stock is used.
 const q={stock:{wetTavukPate:50,drySomon:120},inUse:{food:'wetTavukPate'}};assert.equal(resolveVariety(q,'food'),'drySomon')
 assert.throws(()=>consumePatch({stock:{dryTavuk:59}},'food',{at:now}),e=>e.pantryEmpty&&e.slot==='food'&&/Mama bitti/.test(e.message))
 assert.throws(()=>consumePatch({},'litter',{at:now}),e=>e.pantryEmpty)
 const low=slotSummary({stock:{dryTavuk:180}},'food');assert.equal(low.portions,3);assert.ok(low.low)
 assert.equal(varietyLine({stock:{dryTavuk:1200}},'dryTavuk'),'1,2 kg · 20 öğün');assert.equal(varietyLine({stock:{snackKrema:4}},'snackKrema'),'4 adet');assert.equal(formatAmount('water',9500),'9,5 L');assert.equal(formatAmount('dry',1440),'1,44 kg');assert.equal(formatAmount('wet',425),'425 g')
})
test('buying: the shop ledger row and the stock rise together, balance never goes negative',()=>{
 const data=room(),p=starter(),before=shopState(data,{},now).balance
 const patch=pantryPurchasePatch(data,{},p,{skuId:'drySomon_3000',uid:'b',now})
 assert.deepEqual(patch['shop/purchases/0'],{item:'drySomon_3000',price:135,amount:3000,by:'b',at:now,source:'coins'})
 assert.equal(patch['pantry/stock/drySomon'],3000);assert.deepEqual(patch['shop/meta'],{count:1,spent:135})
 const next=applyRoomPatch({...data,pantry:p},patch);assert.equal(spentCoins(next.shop),135);assert.equal(shopState(next,next.shop,now).balance,before-135)
 assert.equal(shopState(next,next.shop,now).history[0].item,'drySomon_3000')
 const poor=room({careLog:[]});assert.throws(()=>pantryPurchasePatch(poor,{},p,{skuId:'dryTavuk_400',uid:'a',now}),/Pati Parası eksik/)
 assert.throws(()=>pantryPurchasePatch(data,{},p,{skuId:'dryTavuk_999',uid:'a',now}),/satılmıyor/)
})
test('treats: any time, diminishing returns inside the window, capped and fading; hunger untouched',()=>{
 let p={stock:{snackKrema:10}}
 const first=nextTreat(p,'snackKrema',now);assert.equal(first.chain,1);assert.equal(first.joy,8)
 p=applyRoomPatch({pantry:p},treatPatch(p,{variety:'snackKrema',uid:'a',at:now,now})).pantry
 assert.equal(p.stock.snackKrema,9);assert.deepEqual(p.treat,{variety:'snackKrema',by:'a',at:now,chain:1,joy:8})
 const gains=[8];for(let i=1;i<5;i++){const n=nextTreat(p,'snackKrema',now+i*60000);gains.push(n.gain);p=applyRoomPatch({pantry:p},treatPatch(p,{variety:'snackKrema',uid:'a',at:now+i*60000,now:now+i*60000})).pantry}
 assert.deepEqual(gains,[8,4,2,1,0.5]);assert.equal(p.treat.chain,5);assert.ok(p.treat.joy<=PANTRY_LIMITS.treatCap&&p.treat.joy>14)
 // capped: many strong treats never pass the cap.
 let c={stock:{snackKek:6}};for(let i=0;i<6;i++)c=applyRoomPatch({pantry:c},treatPatch(c,{variety:'snackKek',uid:'a',at:now+i,now:now+i})).pantry;assert.ok(c.treat.joy<=25)
 // after the window the chain restarts at full strength.
 assert.equal(nextTreat(p,'snackKrema',now+4*H).chain,1)
 assert.equal(treatJoyNow({treat:{at:now,joy:10}},now+3*H),5);assert.equal(treatJoyNow({treat:{at:now,joy:10}},now+6*H),0)
 assert.throws(()=>treatPatch({stock:{}},{variety:'snackKrema',uid:'a',at:now,now}),e=>e.pantryEmpty&&e.slot==='treat')
 assert.throws(()=>treatPatch({stock:{dryTavuk:500}},{variety:'dryTavuk',uid:'a',at:now,now}),/ödül değil/)
 assert.ok(!('pet' in treatPatch({stock:{snackKrema:1}},{variety:'snackKrema',uid:'a',at:now,now})))
})
test('meals: wet food adds a little more mood than basic dry, fading in three hours',()=>{
 assert.equal(mealJoyNow({use:{food:{variety:'dryTavuk',at:now}}},now),0)
 assert.equal(mealJoyNow({use:{food:{variety:'wetTavukPate',at:now}}},now),4)
 assert.equal(mealJoyNow({use:{food:{variety:'wetTavukPate',at:now}}},now+1.5*H),2)
 assert.equal(mealJoyNow({use:{food:{variety:'wetTavukPate',at:now}}},now+3*H),0)
 assert.equal(pantryJoyBonus({use:{food:{variety:'wetTonKarides',at:now}},treat:{at:now,joy:10}},now),16)
 assert.equal(pantryJoyBonus(undefined,now),0)
})
test('storage: cold products in the fridge, everything else in the pantry cabinet',()=>{
 assert.deepEqual(storeVarieties('fridge').map(v=>v.id),['wetTavukPate','wetHindiJole','wetSomon','wetKuzuSos','wetTonKarides','snackKrema','snackKediOtu','snackKek'])
 for(const v of PANTRY_VARIETIES)assert.ok(['fridge','pantry'].includes(storeOf(v.id)),v.id)
 for(const t of ['dry','water','litter'])assert.ok(PANTRY_VARIETIES.filter(v=>v.type===t).every(v=>storeOf(v.id)==='pantry'))
 assert.equal(storeOf('nope'),null);assert.equal(STORES.fridge.tab,'wet');assert.equal(STORES.pantry.tab,'dry')
})
test('Godot summary: every owned variety in its storage with pack count and fill, low-stock marks',()=>{
 assert.deepEqual(godotPantrySummary(undefined),{stores:{pantry:[],fridge:[]},alert:{pantry:true,fridge:false}})
 const p=starter()
 assert.deepEqual(godotPantrySummary(p),{stores:{
  pantry:[['dryTavuk','#e8b04a',1,.5],['snackCubuk','#d4955b',5,.17],['waterKaynak','#8cc8ea',2,1],['litterBentonit','#cbbba0',1,1]],
  fridge:[['wetTavukPate','#f2c79a',6,1]]},alert:{pantry:false,fridge:false}})
 // Packs: dry 3 kg bags (max 2), wet one can per 85 g (max 6), water 5 L bottles, litter 10 L sacks.
 assert.deepEqual(drawnPacks('dryTavuk',7000),{count:2,fill:1});assert.deepEqual(drawnPacks('dryTavuk',4500),{count:2,fill:.5});assert.deepEqual(drawnPacks('dryTavuk',30),{count:1,fill:.01})
 assert.deepEqual(drawnPacks('wetSomon',170),{count:2,fill:1});assert.deepEqual(drawnPacks('wetSomon',2040),{count:6,fill:1})
 assert.deepEqual(drawnPacks('waterMineral',19000),{count:2,fill:1});assert.deepEqual(drawnPacks('litterCam',2500),{count:1,fill:.25})
 assert.deepEqual(drawnPacks('snackTon',40),{count:6,fill:1});assert.deepEqual(drawnPacks('snackKek',2),{count:2,fill:1});assert.deepEqual(drawnPacks('snackKrema',6),{count:2,fill:1})
 assert.equal(drawnPacks('dryTavuk',0),null);assert.equal(drawnPacks('nope',5),null)
 // Every variety the room owns is listed (not only the one in use); none twice.
 const all=Object.fromEntries(PANTRY_VARIETIES.map(v=>[v.id,5000]))
 const c=storageContents({stock:all});assert.equal(c.pantry.length+c.fridge.length,PANTRY_VARIETIES.length)
 assert.ok(c.fridge.every(([id])=>storeOf(id)==='fridge')&&c.pantry.every(([id])=>storeOf(id)==='pantry'))
 // Low marks follow the storage of the product in use.
 assert.deepEqual(storageAlerts({stock:{wetSomon:170,waterKaynak:5000,litterBentonit:10000},inUse:{food:'wetSomon'}}),{pantry:false,fridge:true})
 assert.deepEqual(storageAlerts({stock:{dryTavuk:3000,waterKaynak:500,litterBentonit:10000}}),{pantry:true,fridge:false})
 // Small: the full catalogue in stock stays under 1,5 kB of JSON.
 assert.ok(JSON.stringify(godotPantrySummary({stock:all})).length<1500)
})
test('storage spots: kitchen only, against a wall beside the fridge, clear of furniture and doors',()=>{
 const feed=defaultRoomLayout('feed')
 assert.equal(storageSpots('home',defaultRoomLayout('home')),null);assert.equal(storageSpots('bath',defaultRoomLayout('bath')),null)
 const spots=storageSpots('feed',feed);assert.deepEqual(spots,{pantry:[1.4,-5.3,0],fridge:null})
 const rect=([x,z,r],s)=>r%180?{x,z,w:s.d,d:s.w}:{x,z,w:s.w,d:s.d}
 const clear=(spot,size,items)=>{const a=rect(spot,size);assert.ok(Math.abs(a.x)+a.w/2<=5.8001&&Math.abs(a.z)+a.d/2<=5.8001);for(const v of Object.values(items)){if(v.wall!=='floor'||v.product==='rug')continue;const b={x:v.x,z:v.z,...bounds(v)};assert.ok(!(Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.z-b.z)<(a.d+b.d)/2),`overlaps ${v.product}`)};assert.ok(!(Math.abs(a.x+5.4)<(a.w+1.6)/2&&Math.abs(a.z)<(a.d+3)/2),'door')}
 clear(spots.pantry,STORAGE_SIZE.pantry,feed)
 // No fridge item: a fridge is drawn too, and the cabinet stands beside it.
 const noFridge=Object.fromEntries(Object.entries(feed).filter(([,v])=>v.product!=='fridge'))
 const drawn=storageSpots('feed',noFridge);assert.ok(drawn.fridge&&drawn.pantry);clear(drawn.fridge,STORAGE_SIZE.fridge,noFridge);clear(drawn.pantry,STORAGE_SIZE.pantry,noFridge)
 assert.ok(Math.abs(drawn.pantry[0]-drawn.fridge[0])<=(STORAGE_SIZE.pantry.w+STORAGE_SIZE.fridge.w)/2+.5,'cabinet beside the drawn fridge')
 // Furniture moved onto the spot: the cabinet makes way instead of blocking the edit.
 const moved={...feed,99:item('sofa',1.4,-5,{})};const next=storageSpots('feed',moved);assert.notDeepEqual(next.pantry,spots.pantry);clear(next.pantry,STORAGE_SIZE.pantry,moved)
 // A low wall item over the back wall pushes it away from under it.
 const shelf={...feed,98:item('cabinet',1.4,-5.72,{y:2})};const under=storageSpots('feed',shelf);assert.ok(Math.abs(under.pantry[0]-1.4)>=(2.6+2.7)/2||under.pantry[2]===90)
 // A crowded kitchen: no spot rather than an overlap.
 const full=Object.fromEntries(Array.from({length:30},(_,i)=>[String(i),item('shelf',-5.15+(i%9)*1.3,-5.15+Math.floor(i/9)*3.4,{})]))
 const none=storageSpots('feed',full);if(none.pantry)clear(none.pantry,STORAGE_SIZE.pantry,full)
})
test('partner notices: treats and pantry purchases by the other member only',()=>{
 const profiles={a:{name:'Ahmet'},b:{name:'Eda'}}
 const before=pantrySeen({},{meta:{count:0}})
 assert.equal(partnerPantryNotice(before,{treat:{variety:'snackKrema',by:'b',at:now}},{me:'a',profiles,petName:'Misket',now}),"Eda Misket'e Krema Ödül verdi 💕")
 assert.equal(partnerPantryNotice(before,{treat:{variety:'snackKrema',by:'a',at:now}},{me:'a',profiles,now}),'')
 const shop={meta:{count:1},purchases:{0:{item:'drySomon_3000',by:'b',at:now}}}
 assert.equal(partnerPantryNotice(before,{},{me:'a',profiles,shop,now}),'Eda kilere Somonlu · 3 kg ekledi 🛒')
 assert.equal(partnerPantryNotice(pantrySeen({},shop),{},{me:'a',profiles,shop,now}),'')
 // An old treat seen on first load is not announced.
 assert.equal(partnerPantryNotice(before,{treat:{variety:'snackKrema',by:'b',at:now-10*60000}},{me:'a',profiles,now}),'')
})
