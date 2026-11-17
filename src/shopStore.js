// Mağaza veritabanı işlemleri. Her işlem güncel shop düğümünü okur, tek bir atomik çok yollu
// güncelleme yazar. Partnerle aynı anda alışverişte aynı satın alma sırası (purchases/{n}) dolu olacağından
// kurallar ikinci yazmayı reddeder; bir kez taze veriyle yeniden denenir.
import {purchasePatch,treatPatch,giftStockPatch} from './shopModel.js'
import {prepareGift,giftSlot} from './sharedLife.js'
async function connection(){const [{db},database]=await Promise.all([import('./firebase'),import('firebase/database')]);return {db,database}}
const prefix=(base,patch)=>Object.fromEntries(Object.entries(patch).map(([k,v])=>[`${base}/${k}`,v]))
async function readShop(database,db,room){return (await database.get(database.ref(db,`rooms/${room}/shop`))).val()||{}}
async function withRetry(run){try{return await run()}catch(error){if(String(error?.code||error?.message).includes('PERMISSION_DENIED'))return run();throw error}}
export async function buyShopItem(room,data,{itemId,uid}){
 const {db,database}=await connection()
 return withRetry(async()=>{const shop=await readShop(database,db,room),patch=purchasePatch(data,shop,{itemId,uid,now:Date.now(),at:database.serverTimestamp()});await database.update(database.ref(db,`rooms/${room}/shop`),patch)})
}
export async function useShopTreat(room,{itemId,uid}){
 const {db,database}=await connection(),shop=await readShop(database,db,room)
 await database.update(database.ref(db,`rooms/${room}/shop`),treatPatch(shop,{itemId,uid,at:database.serverTimestamp()}))
}
// Satın alınmış hediyeyi gönderir: hediye yuvası ve stok düşüşü aynı güncellemede yazılır.
export async function sendShopGift(room,{uid,recipient,kind,note,lane}){
 const {db,database}=await connection(),slot=giftSlot(Date.now())
 const [shop,old]=await Promise.all([readShop(database,db,room),database.get(database.ref(db,`rooms/${room}/gifts/${lane}/${slot}`)).then(s=>s.val())])
 const gift={...prepareGift({uid,recipient,kind,note,now:Date.now()},old),at:database.serverTimestamp()}
 await database.update(database.ref(db,`rooms/${room}`),{[`gifts/${lane}/${slot}`]:gift,...prefix('shop',giftStockPatch(shop,kind))})
}
