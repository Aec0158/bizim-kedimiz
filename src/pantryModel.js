// Kiler (pantry): pure logic. Database access lives in pantryActions.js.
// rooms/{room}/pantry = {starterGranted:{by,at}, stock:{variety:amount}, inUse:{food,water,litter},
//  use:{food|water|litter:{variety,at}}, treat:{variety,by,at,chain,joy}}
// Patches returned here are relative to rooms/{room} so one multi-path update carries the care
// action and the stock change together (the rules require both).
import {PANTRY_TYPES,PANTRY_TYPE_INDEX,PANTRY_VARIETIES,PANTRY_INDEX,PANTRY_SKU_INDEX,STARTER_KIT,PANTRY_LIMITS,largestPack} from './pantryCatalog.js'
import {shopState,SHOP_LIMITS} from './shopModel.js'
export * from './pantryCatalog.js'
const nat=v=>Number.isInteger(v)&&v>=0?v:0
export const SLOTS={food:['dry','wet'],water:['water'],litter:['litter'],treat:['snack']}
export const typeOf=variety=>PANTRY_TYPE_INDEX[PANTRY_INDEX[variety]?.type]
export const portionOf=variety=>typeOf(variety)?.portion||0
export const varietiesFor=slot=>PANTRY_VARIETIES.filter(v=>SLOTS[slot]?.includes(v.type))
export function pantryStock(pantry){return Object.fromEntries(PANTRY_VARIETIES.map(v=>[v.id,nat(pantry?.stock?.[v.id])]))}
export const amountOf=(pantry,variety)=>nat(pantry?.stock?.[variety])
export const portionsOf=(pantry,variety)=>{const p=portionOf(variety);return p?Math.floor(amountOf(pantry,variety)/p):0}
// Variety a care action will use: the chosen one, else the one in use, else the first in stock.
export function resolveVariety(pantry,slot,preferred){
 const list=varietiesFor(slot),ok=id=>list.some(v=>v.id===id)&&portionsOf(pantry,id)>0
 if(ok(preferred))return preferred
 if(ok(pantry?.inUse?.[slot]))return pantry.inUse[slot]
 return list.find(v=>portionsOf(pantry,v.id)>0)?.id||null
}
export function slotSummary(pantry,slot){
 const variety=resolveVariety(pantry,slot),portions=varietiesFor(slot).reduce((s,v)=>s+portionsOf(pantry,v.id),0)
 return {variety,portions,low:portions<=PANTRY_LIMITS.lowPortions,empty:portions===0,name:PANTRY_TYPE_INDEX[SLOTS[slot][0]].portionName}
}
export const SLOT_TEXT={food:{label:'Mama',empty:'Mama bitti! Kilere uğrayıp mama alalım.'},water:{label:'Su',empty:'Su bitti! Kilerden su alalım.'},litter:{label:'Kum',empty:'Kum bitti! Kilerden kum alalım.'},treat:{label:'Ödül',empty:'Ödül kalmadı. Kilerden alabilirsin.'}}
export class PantryEmptyError extends Error{constructor(slot){super(SLOT_TEXT[slot]?.empty||'Kilerde bu üründen kalmadı.');this.slot=slot;this.pantryEmpty=true}}
// One portion out of the chosen variety, plus the consumption marker the rules pair with the care write.
export function consumePatch(pantry,slot,{variety,at}={}){
 const id=resolveVariety(pantry,slot,variety)
 if(!id)throw new PantryEmptyError(slot)
 return {[`pantry/stock/${id}`]:amountOf(pantry,id)-portionOf(id),[`pantry/use/${slot}`]:{variety:id,at},[`pantry/inUse/${slot}`]:id}
}
// Buying a pantry pack: the shop ledger row (exact catalogue price and amount) and the stock
// increase in one update. Uses the shop's balance so coins stay consistent and never go negative.
export function pantryPurchasePatch(data,shop,pantry,{skuId,uid,now,at=now}){
 const sku=PANTRY_SKU_INDEX[skuId]
 if(!sku)throw new Error('Bu ürün artık satılmıyor.')
 if(typeof uid!=='string'||!uid||uid.length>128)throw new Error('Oturum bilgisi eksik. Yeniden giriş yap.')
 const state=shopState(data,shop,now),left=amountOf(pantry,sku.variety)
 if(state.count>=SHOP_LIMITS.purchases)throw new Error('Satın alma sınırına ulaşıldı.')
 if(left+sku.amount>PANTRY_LIMITS.max)throw new Error('Kiler bu ürünle dolu. Önce biraz kullanın.')
 if(state.balance<sku.price)throw new Error(`${sku.price-state.balance} Pati Parası eksik.`)
 const n=state.count
 return {'shop/meta':{count:n+1,spent:nat(shop?.meta?.spent)+sku.price},[`shop/purchases/${n}`]:{item:sku.id,price:sku.price,amount:sku.amount,by:uid,at,source:'coins'},[`pantry/stock/${sku.variety}`]:left+sku.amount}
}
export const needsStarter=pantry=>!pantry?.starterGranted
export function starterPatch(pantry,{uid,at}){
 if(!needsStarter(pantry))throw new Error('Başlangıç paketi zaten alındı.')
 return {'pantry/starterGranted':{by:uid,at},...Object.fromEntries(Object.entries(STARTER_KIT).map(([v,a])=>[`pantry/stock/${v}`,amountOf(pantry,v)+a]))}
}
// Treats: any time, outside the meal cooldown. Each treat within the window is worth half the
// previous one; the joy bonus is capped and fades out linearly. Hunger is never touched.
export function treatJoyNow(pantry,now){
 const t=pantry?.treat
 if(!Number.isFinite(t?.at)||!Number.isFinite(t?.joy)||t.at>now+60000)return 0
 const left=1-Math.max(0,now-t.at)/PANTRY_LIMITS.treatBoostMs
 return left>0?Math.min(PANTRY_LIMITS.treatCap,t.joy)*left:0
}
export function nextTreat(pantry,variety,now){
 const prev=pantry?.treat,recent=Number.isFinite(prev?.at)&&now-prev.at<PANTRY_LIMITS.treatWindowMs
 const chain=recent?nat(prev.chain)+1:1,boost=(PANTRY_INDEX[variety]?.boost||0)*0.5**(chain-1)
 return {chain,gain:boost,joy:Math.min(PANTRY_LIMITS.treatCap,Math.round((treatJoyNow(pantry,now)+boost)*10)/10)}
}
export function treatPatch(pantry,{variety,uid,at,now}){
 if(PANTRY_INDEX[variety]?.type!=='snack')throw new Error('Bu ürün ödül değil.')
 const left=amountOf(pantry,variety)
 if(left<1)throw new PantryEmptyError('treat')
 const {chain,joy}=nextTreat(pantry,variety,now)
 return {[`pantry/stock/${variety}`]:left-1,'pantry/treat':{variety,by:uid,at,chain,joy}}
}
// Small cosmetic mood bonus of the last meal (wet food a bit more), fading over three hours.
export function mealJoyNow(pantry,now){
 const u=pantry?.use?.food,joy=PANTRY_INDEX[u?.variety]?.joy||0
 if(!joy||!Number.isFinite(u.at)||u.at>now+60000)return 0
 const left=1-Math.max(0,now-u.at)/PANTRY_LIMITS.mealBoostMs
 return left>0?joy*left:0
}
export const pantryJoyBonus=(pantry,now)=>Math.round(treatJoyNow(pantry,now)+mealJoyNow(pantry,now))
// Data posted to Godot (GodotHouse adds the storage spot and the open door). Godot draws every
// owned variety in its storage: stores = {pantry,fridge} contents (storageContents), alert = a
// low-stock mark per storage. The earlier per-slot fields are gone: only pantry.gd read them.
export function godotPantrySummary(pantry){
 return {stores:storageContents(pantry),alert:storageAlerts(pantry)}
}
// Storage (presentation only, the data shape is unchanged): every product lives in the kitchen's
// pantry cabinet, except what is kept cold in real life, which goes in the fridge.
export const STORES={
 fridge:{id:'fridge',title:'Buzdolabı',icon:'🧊',tab:'wet',note:'Soğukta saklananlar: yaş mamalar, krema ödül, taze kedi otu ve kek.',empty:'Buzdolabı boş. Yaş mama ya da soğuk bir ödül alalım.'},
 pantry:{id:'pantry',title:'Kiler Dolabı',icon:'🗄️',tab:'dry',note:'Kuru mamalar, sular, kumlar ve kuru ödüller burada.',empty:'Kiler dolabı boş. Mama, su ve kum alalım.'},
}
export const storeOf=variety=>{const v=PANTRY_INDEX[variety];return v?(v.store||PANTRY_TYPE_INDEX[v.type].store||'pantry'):null}
export const storeVarieties=store=>PANTRY_VARIETIES.filter(v=>storeOf(v.id)===store)
// How Godot draws an amount: one pack per `unit` (the last one partly full), at most `cap` packs.
// Pantry treats sit in one jar per variety: count = visible pieces. Cold treats: one tub / pot /
// slice per unit.
const DRAW={dry:[3000,2],wet:[85,6],water:[5000,2],litter:[10000,2],snack:[1,6],snackFridge:[5,3],snackKek:[1,3]}
export function drawnPacks(variety,amount){
 const v=PANTRY_INDEX[variety];if(!v||!(amount>0))return null
 if(v.type==='snack'&&storeOf(variety)==='pantry')return {count:Math.min(DRAW.snack[1],amount),fill:Math.round(Math.min(1,amount/30)*100)/100}
 const [unit,cap]=v.type==='snack'?(variety==='snackKek'?DRAW.snackKek:DRAW.snackFridge):DRAW[v.type]
 const count=Math.min(cap,Math.ceil(amount/unit)),rest=amount-(count-1)*unit
 return {count,fill:v.type==='wet'||v.type==='snack'?1:Math.round(Math.max(0,Math.min(1,rest/unit))*100)/100}
}
// Per storage: [variety, color, count, fill] for every owned variety, in catalogue order.
export function storageContents(pantry){
 const out={pantry:[],fridge:[]}
 for(const v of PANTRY_VARIETIES){const d=drawnPacks(v.id,amountOf(pantry,v.id));if(d)out[storeOf(v.id)].push([v.id,v.color,d.count,d.fill])}
 return out
}
// A "!" over the storage that holds the in-use product of a slot that is running low.
export function storageAlerts(pantry){
 const alert={pantry:false,fridge:false}
 for(const slot of ['food','water','litter']){const s=slotSummary(pantry,slot);if(!s.low)continue;alert[s.variety?storeOf(s.variety):'pantry']=true}
 return alert
}
const num=(v,d=2)=>v.toLocaleString('tr-TR',{maximumFractionDigits:d})
export function formatAmount(type,amount){
 if(type==='snack')return `${amount} adet`
 if(type==='water'||type==='litter')return amount>=1000?`${num(amount/1000)} L`:`${amount} ml`
 return amount>=1000?`${num(amount/1000)} kg`:`${amount} g`
}
// Per kg / L / piece price label, used by the size picker.
export function unitPrice(sku){
 if(sku.type==='snack')return `${num(sku.price/sku.amount,1)} 🐾/adet`
 return `${num(sku.price/(sku.amount/1000),1)} 🐾/${sku.type==='water'||sku.type==='litter'?'L':'kg'}`
}
export function varietyLine(pantry,variety){
 const v=PANTRY_INDEX[variety],t=PANTRY_TYPE_INDEX[v.type],amount=amountOf(pantry,variety)
 return v.type==='snack'?formatAmount(v.type,amount):`${formatAmount(v.type,amount)} · ${Math.floor(amount/t.portion)} ${t.portionName}`
}
export const fillOf=(pantry,variety)=>Math.max(0,Math.min(1,amountOf(pantry,variety)/largestPack(PANTRY_INDEX[variety].type)))
export {PANTRY_TYPES}
// Partner notices: a new treat or a pantry purchase made by the other member.
// Only fresh events (two minutes) are announced, so the first load of an older room stays quiet.
export function partnerPantryNotice(prev,next,{me,profiles,petName='Misket',shop,now=Date.now()}){
 const name=uid=>profiles?.[uid]?.name||'Partnerin',fresh=at=>Number.isFinite(at)&&Math.abs(now-at)<120000
 const t=next?.treat
 if(t&&fresh(t.at)&&t.at!==prev?.treatAt&&t.by&&t.by!==me&&PANTRY_INDEX[t.variety])return `${name(t.by)} ${petName}'e ${PANTRY_INDEX[t.variety].title} verdi 💕`
 const count=nat(shop?.meta?.count),row=shop?.purchases?.[count-1]
 if(count>(prev?.count??count)&&row&&fresh(row.at)&&row.by!==me&&PANTRY_SKU_INDEX[row.item])return `${name(row.by)} kilere ${PANTRY_SKU_INDEX[row.item].title} ekledi 🛒`
 return ''
}
export const pantrySeen=(pantry,shop)=>({treatAt:pantry?.treat?.at??null,count:nat(shop?.meta?.count)})
