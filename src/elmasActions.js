// App.jsx ile Elmas modeli arasındaki ince yapıştırıcı: Firebase varsa elmasStore, yoksa (demo)
// yerel oda verisine aynı yamayı uygular.
import {packPatch,exchangePatch,passPatch,claimPatch,collectionPatch,catPurchasePatch,claimDayCandidates} from './elmasModel.js'
import {applyShopPatch} from './shopModel.js'
import {writeElmas} from './elmasStore.js'
// Günlük ödülün yeniden denemesi (attempt 1) İstanbul gece yarısına yakınsa komşu gün anahtarını kullanır:
// sunucu saati farkı tahmini birkaç saniye yanılırsa kurallar ilk denemeyi reddedebilir.
const claimDay=(now,attempt)=>{const days=claimDayCandidates(now);return days[Math.min(attempt||0,days.length-1)]}
function builder(kind,arg,uid,members){
 return (elmas,{now,at,attempt})=>kind==='pack'?packPatch(elmas,{packId:arg,uid,at}):kind==='exchange'?exchangePatch(elmas,{exchangeId:arg,uid,at}):kind==='pass'?passPatch(elmas,{tier:arg,members,uid,now,at}):kind==='claim'?claimPatch(elmas,{members,uid,now,at,day:claimDay(now,attempt)}):kind==='collection'?collectionPatch(elmas,{collectionId:arg,uid,at}):kind==='cat'?catPurchasePatch(elmas,{catId:arg,uid,at}):(()=>{throw new Error('Bilinmeyen işlem.')})()
}
export async function runElmasAction(kind,arg,{firebaseReady,room,uid,data,commit}){
 if(firebaseReady)return writeElmas(room,builder(kind,arg,uid,data.members))
 const saved=JSON.parse(localStorage.getItem(`bizim-data-${room}`)||'null')||data,now=Date.now()
 const patch=builder(kind,arg,uid,saved.members||data.members)(saved.elmas||{},{now,at:now})
 if(!await commit({elmas:applyShopPatch(saved.elmas,patch)}))throw new Error('Kaydedilemedi.')
}
