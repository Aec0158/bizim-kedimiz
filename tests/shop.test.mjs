import test from 'node:test'
import assert from 'node:assert/strict'
import {SHOP_ITEMS,SHOP_INDEX,coinEarnings,shopState,itemStatus,purchasePatch,treatPatch,giftStockPatch,treatJoyBonus,applyShopPatch,ownedLook,spentCoins} from '../src/shopModel.js'
import {SHOP_GIFT_KINDS,prepareGift,giftList} from '../src/sharedLife.js'
const now=Date.UTC(2026,10,17,12)
const care=(n,actors=['a','b'])=>Array.from({length:n},(_,i)=>({id:`e${i}`,action:'feed',actor:actors[i%actors.length],actorUid:actors[i%actors.length],at:now-i*60000}))
const rich={careLog:care(100),gameScores:{stack:{normal:{a:{score:2000},b:{score:400}}}},members:{ownerUid:'a',partnerUid:'b'}}

test('catalogue ids are unique, prices positive, every gift has a gift kind label',()=>{
 assert.equal(new Set(SHOP_ITEMS.map(i=>i.id)).size,SHOP_ITEMS.length)
 for(const i of SHOP_ITEMS){assert.ok(Number.isInteger(i.price)&&i.price>0,i.id);assert.ok(['durable','consumable'].includes(i.kind))}
 for(const i of SHOP_ITEMS.filter(i=>i.gift))assert.ok(SHOP_GIFT_KINDS[i.id],i.id)
})
test('earnings: 3 per unique care, 15 per shared day, 1 per game star',()=>{
 assert.deepEqual(coinEarnings({},now).total,0)
 const e=coinEarnings({careLog:[...care(3),...care(3)],members:{ownerUid:'a',partnerUid:'b'}},now)
 assert.equal(e.care,9);assert.equal(e.team,15);assert.equal(e.total,24)
 assert.equal(coinEarnings(rich,now).game,100+20)
 assert.equal(coinEarnings({careLog:care(2).map(e=>({...e,at:now+86400000}))},now).total,0,'future events are ignored')
})
test('buying a durable item spends coins, records ownership and cannot repeat',()=>{
 const patch=purchasePatch(rich,{},{itemId:'velvetSofa',uid:'a',now})
 assert.deepEqual(patch.meta,{count:1,spent:160})
 assert.deepEqual(patch['purchases/0'],{item:'velvetSofa',price:160,by:'a',at:now,source:'coins'})
 assert.equal(patch['owned/velvetSofa'],0)
 const shop=applyShopPatch({},patch),s=shopState(rich,shop,now)
 assert.equal(s.spent,160);assert.equal(s.balance,s.earned-160);assert.ok(s.owned.has('velvetSofa'))
 assert.throws(()=>purchasePatch(rich,shop,{itemId:'velvetSofa',uid:'b',now}),/zaten sahipsiniz/)
 assert.equal(purchasePatch(rich,shop,{itemId:'moonLamp',uid:'b',now}).meta.count,2)
})
test('insufficient balance, unknown item, star lock and missing uid are rejected',()=>{
 const poor={careLog:care(3)}
 assert.throws(()=>purchasePatch(poor,{},{itemId:'velvetSofa',uid:'a',now}),/Pati Parası eksik/)
 assert.throws(()=>purchasePatch(rich,{},{itemId:'goldenCar',uid:'a',now}),/satılmıyor/)
 assert.throws(()=>purchasePatch({careLog:care(20,['a'])},{},{itemId:'catCastle',uid:'a',now}),/yıldızda açılır/)
 assert.throws(()=>purchasePatch(rich,{},{itemId:'treatTuna',uid:'',now}),/Oturum/)
 assert.equal(itemStatus(SHOP_INDEX.catCastle,shopState({},{},now)).locked,true)
})
test('spent never trusts a lowered meta counter below the ledger',()=>{
 const shop={meta:{count:1,spent:0},purchases:{0:{item:'velvetSofa',price:160,by:'a',at:now}}}
 assert.equal(spentCoins(shop),160)
})
test('retired treats are no longer sold but rooms that still have some can use them for six hours of joy',()=>{
 assert.throws(()=>purchasePatch(rich,{},{itemId:'treatTuna',uid:'a',now}),/artık satılmıyor/)
 let shop={stock:{treatTuna:2}}
 assert.equal(shopState(rich,shop,now).stock.treatTuna,2)
 shop=applyShopPatch(shop,treatPatch(shop,{itemId:'treatTuna',uid:'b',at:now}))
 assert.equal(shop.stock.treatTuna,1)
 assert.equal(treatJoyBonus(shop,now),10);assert.equal(treatJoyBonus(shop,now+3*3600000),5);assert.equal(treatJoyBonus(shop,now+6*3600000),0)
 assert.throws(()=>treatPatch({},{itemId:'treatTuna',uid:'a',at:now}),/Stokta kalmadı/)
 assert.throws(()=>treatPatch(shop,{itemId:'giftRose',uid:'a',at:now}),/mama değil/)
})
test('shop gifts need stock and pass gift validation',()=>{
 assert.throws(()=>giftStockPatch({},'giftRose'),/stokta kalmadı/)
 assert.deepEqual(giftStockPatch({stock:{giftRose:2}},'giftRose'),{'stock/giftRose':1})
 assert.throws(()=>giftStockPatch({stock:{treatTuna:2}},'treatTuna'),/hediye değil/)
 const gift=prepareGift({uid:'a',recipient:'b',kind:'giftRose',note:'Seni seviyorum',now})
 assert.equal(giftList({owner:{0:gift}}).length,1)
})
test('owned look options come only from purchases',()=>{
 assert.deepEqual(ownedLook({},'coat'),[])
 assert.deepEqual(ownedLook({owned:{coatLavender:0}},'coat'),[['lavender','💜 Lavanta Tüy','coatLavender']])
})
