import {PANTRY_TYPE_INDEX,PANTRY_VARIETIES,PANTRY_INDEX,PANTRY_LIMITS} from './pantryCatalog.js'
export const nat=v=>Number.isInteger(v)&&v>=0?v:0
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
