// Kiler database glue: with Firebase, one atomic multi-path update at rooms/{room} built from
// fresh server data (retried once with new data when the partner wrote first); without Firebase
// (demo) the same patch is applied to the local room. The rules check every change.
import {pantryPurchasePatch,starterPatch,treatPatch,consumePatch,needsStarter,PANTRY_INDEX} from './pantryModel.js'
import {applyShopPatch} from './shopModel.js'
async function connection(){const [{db},database]=await Promise.all([import('./firebase.js'),import('firebase/database')]);return {db,database}}
const denied=e=>String(e?.code||e?.message).includes('PERMISSION_DENIED')
// Applies a room-relative patch to a room object (demo mode and optimistic local state).
export function applyRoomPatch(room,patch){return applyShopPatch(room,patch)}
const topKeys=patch=>[...new Set(Object.keys(patch).map(k=>k.split('/')[0]))]
function readLocal(room,data){try{return JSON.parse(localStorage.getItem(`bizim-data-${room}`)||'null')||data}catch{return data}}
async function commitLocal(ctx,build){
 // The whole saved room goes back through commit: the app state may still be loading, and a
 // partial commit would write that stale state over the saved room.
 const saved=readLocal(ctx.room,ctx.data),patch=build(saved,Date.now()),next=applyRoomPatch(saved,patch)
 if(!topKeys(patch).length)return saved
 if(!await ctx.commit(next))throw new Error('Kaydedilemedi.')
 return next
}
async function remote(ctx,paths,build){
 const {db,database}=await connection(),read=p=>database.get(database.ref(db,`rooms/${ctx.room}/${p}`)).then(s=>s.val())
 const attempt=async()=>{const values=await Promise.all(paths.map(read)),fresh=Object.fromEntries(paths.map((p,i)=>[p,values[i]]));const patch=build({...ctx.data,...fresh},database.serverTimestamp(),Date.now());await database.update(database.ref(db,`rooms/${ctx.room}`),patch)}
 try{await attempt()}catch(e){if(denied(e))return attempt();throw e}
}
export async function runPantryAction(kind,arg,ctx){
 const {uid}=ctx
 const builders={
  starter:(d,at)=>needsStarter(d.pantry)?starterPatch(d.pantry,{uid,at}):{},
  buy:(d,at,now=Date.now())=>pantryPurchasePatch(d,d.shop,d.pantry,{skuId:arg,uid,now,at}),
  treat:(d,at,now=Date.now())=>treatPatch(d.pantry,{variety:arg,uid,at,now}),
  select:d=>{const v=PANTRY_INDEX[arg.variety];if(!v)throw new Error('Bilinmeyen ürün.');return {[`pantry/inUse/${arg.slot}`]:v.id}},
 }
 const build=builders[kind];if(!build)throw new Error('Bilinmeyen kiler işlemi.')
 if(ctx.firebaseReady){
  const paths=kind==='buy'?['pantry','shop']:['pantry']
  return remote(ctx,paths,(d,at,now)=>{const p=build(d,at,now);if(!Object.keys(p).length)throw Object.assign(new Error('noop'),{noop:true});return p}).catch(e=>{if(e?.noop)return;throw e})
 }
 return commitLocal(ctx,(d,now)=>build(d,now,now))
}
// Feed / water / litter: the pantry part of the care update (room-relative), from fresh pantry data.
export const careConsumption=(pantry,slot,at,variety)=>consumePatch(pantry,slot,{variety,at})
