// Elmas ve Pass: saf mantık. Veritabanı erişimi elmasStore.js içinde.
// rooms/{room}/elmas = {meta:{count,diamonds,coins}, ledger:{n:{kind,product,diamonds,coins,by,at,source}},
//  pass:{uid:{tier,by,from,n}}, claims:{gün:{uid:{tier,n,at}}}, collections:{koleksiyon:{by,at,n}}}
// Her işlem defterin sıradaki satırını (ledger/{count}) ve sayaçları tek atomik güncellemede yazar.
// meta.diamonds elmas bakiyesidir (kurallar sıfırın altına inmesine izin vermez), meta.coins takas ve
// günlük ödüllerden gelen toplam Pati Parasıdır (shopModel bakiyeye ekler).
import {DIAMOND_INDEX,EXCHANGE_INDEX,PASS_INDEX,PASS_ITEMS,PASS_MS,DAILY_REWARDS,BILLING_LIMITS} from './billingCatalog.js'
import {COLLECTION_INDEX} from './catCollections.js'
const nat=v=>Number.isInteger(v)&&v>=0?v:0
const DAY=86400000,TZ=10800000
// İstanbul (UTC+3) gün numarası; kurallardaki `today` ifadesiyle aynıdır.
export const istanbulDay=now=>Math.floor((now+TZ)/DAY)
// İstemci saati sunucuyla birkaç saniye farklı olabilir; İstanbul gece yarısına bu kadar yakınsa
// kuralların `today` değeri komşu gün olabilir. Günlük ödül önce tahmini günle, reddedilirse bir kez
// komşu günle denenir.
export const MIDNIGHT_SLACK=10*60000
export function claimDayCandidates(now){
 const day=istanbulDay(now),into=(now+TZ)%DAY
 if(into<MIDNIGHT_SLACK)return [day,day-1]
 if(DAY-into<MIDNIGHT_SLACK)return [day,day+1]
 return [day]
}
export function passInfo(record,now){
 if(!record||!PASS_INDEX[record.tier]||!Number.isFinite(record.from))return null
 const until=record.from+PASS_MS,left=until-now
 return {...record,until,active:record.from<=now+60000&&left>0,daysLeft:left>0?Math.ceil(left/DAY):0}
}
// Bir kullanıcının yararlandığı Pass: kendi Pass'i ya da odadaki bir partnerin Premium Pass'i.
export function benefitFor(elmas,members,uid,now){
 const own=passInfo(elmas?.pass?.[uid],now)
 const premium=[members?.ownerUid,members?.partnerUid].filter(v=>typeof v==='string'&&v).map(u=>passInfo(elmas?.pass?.[u],now)).filter(p=>p?.active&&p.tier==='premium').sort((a,b)=>b.until-a.until)[0]||null
 if(premium)return {tier:'premium',pass:premium,shared:premium.by!==uid,until:premium.until,daysLeft:premium.daysLeft}
 if(own?.active)return {tier:own.tier,pass:own,shared:false,until:own.until,daysLeft:own.daysLeft}
 return null
}
export function elmasState(elmas,{members,uid,now}){
 const meta=elmas?.meta||{},benefit=benefitFor(elmas,members,uid,now),day=istanbulDay(now),claim=elmas?.claims?.[day]?.[uid]||null
 const own=passInfo(elmas?.pass?.[uid],now)
 return {diamonds:nat(meta.diamonds),coins:nat(meta.coins),count:nat(meta.count),benefit,tier:benefit?.tier||null,premiumRoom:benefit?.tier==='premium',own,day,claimed:!!claim,canClaim:!!benefit&&!claim,reward:benefit?DAILY_REWARDS[benefit.tier]:null}
}
export const elmasCoins=elmas=>nat(elmas?.meta?.coins)
// Pass'e özel görünüm bu kullanıcı için açık mı?
export function passItemOpen(item,elmas,members,uid,now){const b=benefitFor(elmas,members,uid,now);return !!b&&(item.tier==='cat'||b.tier==='premium')}
export const passItemsFor=slot=>PASS_ITEMS.filter(i=>i.slot===slot)
function entryPatch(elmas,{kind,product,diamonds,coins,source,uid,at,price}){
 if(typeof uid!=='string'||!uid||uid.length>128)throw new Error('Oturum bilgisi eksik. Yeniden giriş yap.')
 const meta=elmas?.meta||{},n=nat(meta.count)
 if(n>=BILLING_LIMITS.ledger)throw new Error('İşlem sınırına ulaşıldı.')
 const next=nat(meta.diamonds)+diamonds
 if(next<0)throw new Error(`${-next} Elmas eksik.`)
 return {n,patch:{meta:{count:n+1,diamonds:next,coins:nat(meta.coins)+coins},[`ledger/${n}`]:{kind,product,diamonds,coins,by:uid,at,source,...(price===undefined?{}:{price})}}}
}
// Satın alınan elmas paketini deftere işler (test modu: istemci yazar; gerçek modda sunucu yazacak).
export function packPatch(elmas,{packId,uid,at,source='test'}){
 const pack=DIAMOND_INDEX[packId];if(!pack)throw new Error('Bu elmas paketi satılmıyor.')
 return entryPatch(elmas,{kind:'pack',product:pack.id,diamonds:pack.diamonds,coins:0,source,uid,at}).patch
}
export function exchangePatch(elmas,{exchangeId,uid,at}){
 const x=EXCHANGE_INDEX[exchangeId];if(!x)throw new Error('Bu takas artık yok.')
 return entryPatch(elmas,{kind:'exchange',product:x.id,diamonds:-x.diamonds,coins:x.coins,source:'app',uid,at}).patch
}
// Pass satın alma: etkin Pass varken yalnızca Cat → Premium yükseltmesine izin verilir.
export function passStatus(elmas,{tier,members,uid,now}){
 if(!PASS_INDEX[tier])return {can:false,reason:'Bu Pass satılmıyor.'}
 const own=passInfo(elmas?.pass?.[uid],now),b=benefitFor(elmas,members,uid,now)
 if(own?.active&&!(own.tier==='cat'&&tier==='premium'))return {can:false,active:true,reason:`${PASS_INDEX[own.tier].title} etkin · ${own.daysLeft} gün kaldı.`}
 if(tier==='cat'&&b?.tier==='premium')return {can:false,covered:true,reason:'Partnerinin Premium Pass\'i sana da geçerli.'}
 return {can:true,upgrade:own?.active&&own.tier==='cat'}
}
export function passPatch(elmas,{tier,members,uid,now,at=now}){
 const s=passStatus(elmas,{tier,members,uid,now});if(!s.can)throw new Error(s.reason)
 const {n,patch}=entryPatch(elmas,{kind:'pass',product:tier,diamonds:0,coins:0,source:'test',uid,at})
 patch[`pass/${uid}`]={tier,by:uid,from:at,n}
 return patch
}
// day: kuralların göreceği İstanbul günü (bkz. claimDayCandidates); verilmezse saatten hesaplanır.
export function claimPatch(elmas,{members,uid,now,at=now,day}){
 const s=elmasState(elmas,{members,uid,now})
 if(Number.isInteger(day)&&day!==s.day){s.day=day;s.claimed=!!elmas?.claims?.[day]?.[uid]}
 if(!s.benefit)throw new Error('Günlük ödül için etkin bir Pass gerekiyor.')
 if(s.claimed)throw new Error('Bugünün ödülünü aldın. Yarın yine gel!')
 const r=DAILY_REWARDS[s.tier],{n,patch}=entryPatch(elmas,{kind:'daily',product:s.tier,diamonds:r.diamonds,coins:r.coins,source:'app',uid,at})
 patch[`claims/${s.day}/${uid}`]={tier:s.tier,n,at}
 return patch
}
export function ledgerList(elmas){return Object.entries(elmas?.ledger||{}).map(([n,e])=>({...e,n:Number(n)})).filter(e=>Number.isInteger(e.n)&&e&&typeof e.kind==='string').sort((a,b)=>b.n-a.n)}
// Premium kedi koleksiyonları: oda düzeyinde sahiplik (iki partner paylaşır), her koleksiyon bir kez alınır.
export const collectionOwned=(elmas,collectionId)=>!!elmas?.collections?.[collectionId]&&Number.isInteger(elmas.collections[collectionId].n)
export const ownedCollections=elmas=>Object.keys(COLLECTION_INDEX).filter(id=>collectionOwned(elmas,id))
export function collectionStatus(elmas,collectionId){
 if(!COLLECTION_INDEX[collectionId])return {can:false,reason:'Bu koleksiyon satılmıyor.'}
 if(collectionOwned(elmas,collectionId))return {can:false,owned:true,reason:'Sahip Olundu'}
 return {can:true}
}
export function collectionPatch(elmas,{collectionId,uid,at,source='test'}){
 const s=collectionStatus(elmas,collectionId);if(!s.can)throw new Error(s.owned?'Bu koleksiyon zaten sizin.':s.reason)
 const c=COLLECTION_INDEX[collectionId],{n,patch}=entryPatch(elmas,{kind:'collection',product:c.id,diamonds:0,coins:0,source,uid,at,price:c.price})
 patch[`collections/${c.id}`]={by:uid,at,n}
 return patch
}
