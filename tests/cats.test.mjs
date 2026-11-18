import test from 'node:test'
import assert from 'node:assert/strict'
import {CAT_COLLECTIONS,PREMIUM_CATS,FREE_CAT,catsIn} from '../src/catCollections.js'
import {BILLING_PRODUCTS,LEDGER_ENTRIES} from '../src/billingCatalog.js'
import {collectionPatch,collectionStatus,collectionOwned,ownedCollections,claimDayCandidates,istanbulDay,claimPatch,passPatch} from '../src/elmasModel.js'
import {catUnlocked,ownedCatIds,catStatus,selectionUpdate,renameUpdate,sanitizeCatName,catDisplayName,petDisplayName,selectedCat,partnerSwitchNotice,CAT_NAME_MAX} from '../src/catModel.js'
import {tryOnCat,endTryOn,presentedCharacter,tryOnActive,catPreviewSnapshot,playCatSignature} from '../src/catPreview.js'
import {applyShopPatch} from '../src/shopModel.js'
import {createBilling,TEST_PURCHASE_LABEL} from '../src/billing.js'
import {careForPet} from '../src/domain.js'
const SPECIAL='premium_special_collection',OTTOMAN='premium_ottoman_collection',at=Date.UTC(2026,10,18,9)
const buy=(elmas,collectionId,uid='a')=>applyShopPatch(elmas,collectionPatch(elmas,{collectionId,uid,at}))

test('catalogue: two collections (6 + 13 cats), unique ids, products and priced ledger rows',()=>{
 assert.deepEqual(CAT_COLLECTIONS.map(c=>[c.id,catsIn(c.id).length]),[[SPECIAL,6],[OTTOMAN,13]])
 assert.equal(new Set(PREMIUM_CATS.map(c=>c.id)).size,19)
 assert.ok(!PREMIUM_CATS.some(c=>c.id===FREE_CAT))
 assert.deepEqual(catsIn(SPECIAL).filter(c=>['cat_van','cat_ankara'].includes(c.id)).length,2)
 assert.ok(!catsIn(OTTOMAN).some(c=>['cat_van','cat_ankara'].includes(c.id)),'Van and Ankara only in the special collection')
 for(const c of CAT_COLLECTIONS){
  assert.deepEqual({type:BILLING_PRODUCTS[c.id].type,price:BILLING_PRODUCTS[c.id].price},{type:'collection',price:c.price})
  assert.deepEqual(LEDGER_ENTRIES.find(([k,p])=>k==='collection'&&p===c.id),['collection',c.id,0,0,'test',c.price])
 }
})
test('ownership: buying a collection writes a priced ledger row and unlocks exactly its own cats',()=>{
 let elmas=buy({},SPECIAL)
 assert.deepEqual(elmas.ledger[0],{kind:'collection',product:SPECIAL,diamonds:0,coins:0,by:'a',at,source:'test',price:7999})
 assert.deepEqual(elmas.collections[SPECIAL],{by:'a',at,n:0})
 assert.deepEqual(elmas.meta,{count:1,diamonds:0,coins:0})
 assert.ok(collectionOwned(elmas,SPECIAL)&&!collectionOwned(elmas,OTTOMAN))
 assert.deepEqual(ownedCollections(elmas),[SPECIAL])
 assert.ok(catUnlocked('cat_sakura',elmas)&&catUnlocked('cat_van',elmas)&&catUnlocked(FREE_CAT,elmas))
 assert.ok(!catUnlocked('cat_ottoman_sultan',elmas))
 assert.deepEqual(ownedCatIds(elmas),[FREE_CAT,...catsIn(SPECIAL).map(c=>c.id)])
 assert.equal(collectionStatus(elmas,SPECIAL).owned,true)
 assert.throws(()=>collectionPatch(elmas,{collectionId:SPECIAL,uid:'b',at}),/zaten/,'cannot buy twice, not even the partner')
 assert.throws(()=>collectionPatch(elmas,{collectionId:'premium_fake',uid:'a',at}),/satılmıyor/)
 elmas=buy(elmas,OTTOMAN,'b')
 assert.deepEqual(elmas.ledger[1].price,14999);assert.equal(elmas.collections[OTTOMAN].n,1)
 assert.equal(ownedCatIds(elmas).length,20)
})
test('ownership ledger keeps working alongside passes',()=>{
 let elmas=buy({},SPECIAL)
 elmas=applyShopPatch(elmas,passPatch(elmas,{tier:'cat',members:{ownerUid:'a',partnerUid:'b'},uid:'a',now:at,at}))
 assert.equal(elmas.meta.count,2);assert.equal(elmas.pass.a.n,1)
})
test('selection: misket always; premium only when the room owns its collection; ids are validated',()=>{
 assert.deepEqual(selectionUpdate(FREE_CAT,{elmas:{},uid:'a',at}),{'pet/character':FREE_CAT,'pet/characterBy':'a','pet/characterAt':at})
 assert.throws(()=>selectionUpdate('cat_sakura',{elmas:{},uid:'a',at}),/Özel Kedi Koleksiyonu/)
 assert.throws(()=>selectionUpdate('cat_unknown',{elmas:{},uid:'a',at}),/bulunamadı/)
 const elmas=buy({},SPECIAL)
 assert.equal(selectionUpdate('cat_sakura',{elmas,uid:'b',at})['pet/character'],'cat_sakura')
 assert.throws(()=>selectionUpdate('cat_ottoman_captain',{elmas,uid:'a',at}),/Osmanlı/)
 assert.equal(selectedCat({}),FREE_CAT);assert.equal(selectedCat({character:'nope'}),FREE_CAT)
 const s=catStatus('cat_sakura',{elmas,pet:{character:'cat_sakura'}});assert.ok(s.unlocked&&s.selected)
})
test('switching cats is cosmetic: care values, progress and decor survive, and care keeps the cat',()=>{
 const pet={hunger:40,joy:70,energy:55,careCount:12,coat:'silver',decor:'flower',updatedAt:at,actions:{}}
 const switched={...pet,character:'cat_sakura',characterBy:'a',characterAt:at}
 const cared=careForPet(switched,'feed',at+1000)
 assert.equal(cared.character,'cat_sakura');assert.equal(cared.coat,'silver');assert.equal(cared.careCount,13)
 const back={...cared,character:FREE_CAT}
 for(const k of ['hunger','joy','energy','careCount','coat','decor'])assert.equal(back[k],cared[k])
})
test('names: sanitized, max 24, ids never change; misket keeps pet/name',()=>{
 assert.equal(sanitizeCatName('  Pamuk\u0000 <b>Şeker</b>  '),'Pamuk bŞeker/b')
 assert.equal(Array.from(sanitizeCatName('ç'.repeat(40))).length,CAT_NAME_MAX)
 const elmas=buy({},SPECIAL)
 assert.deepEqual(renameUpdate('cat_sakura','  Pembiş  ',{elmas}),{'catNames/cat_sakura':'Pembiş'})
 assert.deepEqual(renameUpdate('cat_sakura','',{elmas}),{'catNames/cat_sakura':null},'empty restores the catalogue name')
 assert.deepEqual(renameUpdate(FREE_CAT,'Tarçın',{elmas:{}}),{'pet/name':'Tarçın'})
 assert.throws(()=>renameUpdate('cat_ottoman_lala','Bilge',{elmas}),/sahip/)
 const pet={name:'Tarçın',character:'cat_sakura'},catNames={cat_sakura:'Pembiş'}
 assert.equal(petDisplayName(pet,catNames),'Pembiş');assert.equal(petDisplayName(pet,{}),'Sakura')
 assert.equal(catDisplayName(FREE_CAT,{pet,catNames}),'Tarçın');assert.equal(petDisplayName({},null),'Misket')
})
test('partner notice: only for a recent change made by the partner, once',()=>{
 const now=at,profiles={b:{name:'Eda'}},pet={character:'cat_sakura',characterBy:'b',characterAt:now-1000}
 assert.deepEqual(partnerSwitchNotice(pet,{me:'a',profiles,now}),{at:now-1000,text:'Eda kediyi Sakura yaptı'})
 assert.equal(partnerSwitchNotice(pet,{me:'b',profiles,now}),null,'own change')
 assert.equal(partnerSwitchNotice(pet,{me:'a',profiles,now,seenAt:now-1000}),null,'already shown')
 assert.equal(partnerSwitchNotice({...pet,characterAt:now-600000},{me:'a',profiles,now}),null,'old change at startup')
 assert.equal(partnerSwitchNotice(pet,{me:'a',profiles,now,catNames:{cat_sakura:'Pembiş'}}).text,'Eda kediyi Pembiş yaptı')
})
test('try-on is local and expires; signature stamp is separate',()=>{
 const t=Date.now();tryOnCat('cat_galaxy',{ms:20000,now:t})
 assert.equal(presentedCharacter(FREE_CAT,catPreviewSnapshot(),t+1000),'cat_galaxy')
 assert.equal(presentedCharacter(FREE_CAT,catPreviewSnapshot(),t+20001),FREE_CAT,'reverts after ~20 s')
 assert.ok(tryOnActive(catPreviewSnapshot(),t+5))
 playCatSignature(t+10);assert.equal(catPreviewSnapshot().signatureAt,t+10)
 endTryOn();assert.equal(presentedCharacter('cat_sakura'),'cat_sakura')
})
test('billing: collection test purchase is labelled, confirmed and only then granted',async()=>{
 const seen=[],granted=[]
 const billing=createBilling({mode:'test',confirm:async(product,{label})=>{seen.push([product.type,label]);return false},grant:async p=>granted.push(p.id)})
 assert.equal((await billing.purchase(SPECIAL)).status,'cancelled');assert.deepEqual(granted,[])
 assert.deepEqual(seen,[['collection',TEST_PURCHASE_LABEL]]);assert.equal(TEST_PURCHASE_LABEL,'Test satın alma — gerçek para çekilmez')
 const ok=createBilling({mode:'test',confirm:async()=>true,grant:async p=>granted.push(p.id)})
 assert.equal((await ok.purchase(OTTOMAN)).status,'granted');assert.deepEqual(granted,[OTTOMAN])
 const failing=createBilling({mode:'test',confirm:async()=>true,grant:async()=>{throw new Error('PERMISSION_DENIED')}})
 await assert.rejects(failing.purchase(SPECIAL),/PERMISSION_DENIED/,'no success without the grant being confirmed')
 await assert.rejects(createBilling({mode:'off'}).purchase(SPECIAL))
})
test('daily claim day key: near Istanbul midnight the neighbour day is the retry candidate',()=>{
 const midnight=Date.UTC(2026,10,18,21,0)
 assert.deepEqual(claimDayCandidates(midnight-60000),[istanbulDay(midnight-60000),istanbulDay(midnight)])
 assert.deepEqual(claimDayCandidates(midnight+60000),[istanbulDay(midnight),istanbulDay(midnight)-1])
 assert.deepEqual(claimDayCandidates(Date.UTC(2026,10,18,9)),[istanbulDay(Date.UTC(2026,10,18,9))])
 const members={ownerUid:'a',partnerUid:'b'},now=midnight-30000
 let elmas=applyShopPatch({},passPatch({},{tier:'cat',members,uid:'a',now:now-86400000,at:now-86400000}))
 const next=claimPatch(elmas,{members,uid:'a',now,at:now,day:istanbulDay(midnight)})
 assert.ok(next[`claims/${istanbulDay(midnight)}/a`],'claim written under the neighbour day')
 elmas=applyShopPatch(elmas,claimPatch(elmas,{members,uid:'a',now,at:now}))
 assert.throws(()=>claimPatch(elmas,{members,uid:'a',now,at:now}),/aldın/)
 assert.ok(claimPatch(elmas,{members,uid:'a',now,at:now,day:istanbulDay(midnight)}),'other day still claimable')
})
