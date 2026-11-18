import test from 'node:test'
import assert from 'node:assert/strict'
import {PANTRY_TYPES,PANTRY_VARIETIES,PANTRY_SKUS,PANTRY_SKU_INDEX,STARTER_KIT,PANTRY_LIMITS,largestPack,sizesFor} from '../src/pantryCatalog.js'
import {slotSummary,consumePatch,resolveVariety,pantryPurchasePatch,starterPatch,needsStarter,treatPatch,nextTreat,treatJoyNow,mealJoyNow,pantryJoyBonus,godotPantrySummary,formatAmount,varietyLine,unitPrice,partnerPantryNotice,pantrySeen} from '../src/pantryModel.js'
import {applyRoomPatch} from '../src/pantryActions.js'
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
test('Godot summary: fill against the largest pack, colours, null when empty, total treats',()=>{
 assert.deepEqual(godotPantrySummary(undefined),{food:null,water:null,litter:null,treats:0})
 const p=starter()
 assert.deepEqual(godotPantrySummary(p),{food:{fill:Math.round(1500/7000*1000)/1000,color:'#e8b04a',kind:'dry',variety:'dryTavuk'},water:{fill:Math.round(10000/19000*1000)/1000,variety:'waterKaynak'},litter:{fill:.5,color:'#cbbba0',variety:'litterBentonit'},treats:5})
 const wet=godotPantrySummary({stock:{wetSomon:2040,snackKek:2,snackCubuk:3},inUse:{food:'wetSomon'}})
 assert.deepEqual(wet.food,{fill:1,color:'#f3967a',kind:'wet',variety:'wetSomon'});assert.equal(wet.treats,5);assert.equal(largestPack('wet'),1020)
 assert.equal(godotPantrySummary({stock:{dryTavuk:59}}).food,null)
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
