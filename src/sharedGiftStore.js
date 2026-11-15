import {prepareGift,giftSlot} from './sharedLife.js'
async function connection(){const [{db},database]=await Promise.all([import('./firebase'),import('firebase/database')]);return {db,database}}
export async function sendSharedGift(room,input,lane){
 const {db,database}=await connection(),slot=giftSlot(input.now)
 const result=await database.runTransaction(database.ref(db,`rooms/${room}/gifts/${lane}/${slot}`),old=>{try{return {...prepareGift(input,old),at:database.serverTimestamp()}}catch{return undefined}},{applyLocally:false})
 if(!result.committed)throw new Error('Bugünün sürprizini zaten gönderdin.')
}
export async function acknowledgeSharedGift(room,uid,gift){
 const {db,database}=await connection(),slot=String(gift.day%14)
 const result=await database.runTransaction(database.ref(db,`rooms/${room}/gifts/${gift.lane}/${slot}`),old=>!old||old.day!==gift.day||old.recipient!==uid||old.openedAt?undefined:{...old,openedAt:database.serverTimestamp()},{applyLocally:false})
 const saved=result.snapshot.val()
 if(!result.committed&&!(saved?.day===gift.day&&saved?.recipient===uid&&saved?.openedAt))throw new Error('Hediye değişti. Listeyi yenileyip tekrar dene.')
}
