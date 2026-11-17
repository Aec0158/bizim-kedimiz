import * as firebaseClient from './firebase.js'
import {prepareGift,giftSlot} from './sharedLife.js'
async function connection(){const [{db},database]=await Promise.all([Promise.resolve(firebaseClient),import('firebase/database')]);return {db,database}}
export async function sendSharedGift(room,input,lane){
 const {db,database}=await connection(),slot=giftSlot(input.now)
 let rejection
 const result=await database.runTransaction(database.ref(db,`rooms/${room}/gifts/${lane}/${slot}`),old=>{try{return {...prepareGift(input,old),at:database.serverTimestamp()}}catch(error){rejection=error;return undefined}},{applyLocally:false})
 if(!result.committed)throw rejection||new Error('Sürpriz kaydedilemedi. Yeniden dene.')
}
export async function acknowledgeSharedGift(room,uid,gift){
 const {db,database}=await connection(),slot=String(gift.day%14)
 const result=await database.runTransaction(database.ref(db,`rooms/${room}/gifts/${gift.lane}/${slot}`),old=>!old||old.day!==gift.day||old.recipient!==uid||old.openedAt?undefined:{...old,openedAt:database.serverTimestamp()},{applyLocally:false})
 const saved=result.snapshot.val()
 if(!result.committed&&!(saved?.day===gift.day&&saved?.recipient===uid&&saved?.openedAt))throw new Error('Hediye değişti. Listeyi yenileyip tekrar dene.')
}
