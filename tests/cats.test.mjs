import test from 'node:test'
import assert from 'node:assert/strict'
import {CAT_COLLECTIONS,PREMIUM_CATS,FREE_CAT,catsIn,catPrice,collectionSinglesTotal,PACK_PRICES,remainingPackPrice,roundUp99} from '../src/catCollections.js'
import {BILLING_PRODUCTS,LEDGER_ENTRIES} from '../src/billingCatalog.js'
import {collectionPatch,collectionStatus,collectionOwned,ownedCollections,collectionPrice,collectionComplete,catOwned,catOwnedSingly,catPurchaseStatus,catPurchasePatch,claimDayCandidates,istanbulDay,claimPatch,passPatch} from '../src/elmasModel.js'
import {catById,catUnlocked,ownedCatIds,catStatus,catSource,selectionUpdate,renameUpdate,sanitizeCatName,catDisplayName,petDisplayName,selectedCat,partnerSwitchNotice,CAT_NAME_MAX} from '../src/catModel.js'
import {tryOnCat,endTryOn,presentedCharacter,tryOnActive,catPreviewSnapshot,playCatSignature,pendingSignature,acknowledgeSignature} from '../src/catPreview.js'
import {readFileSync} from 'node:fs'
import {createCatBehavior} from '../src/catBehavior.js'
import {defaultRoomLayout} from '../src/roomCatalog.js'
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
  assert.deepEqual(LEDGER_ENTRIES.find(([k,p])=>k==='collection'&&p===c.id),['collection',c.id,0,0,'test',{cats:catsIn(c.id).map(cat=>cat.id),table:PACK_PRICES[c.id]}])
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
const buyCat=(elmas,catId,uid='a')=>applyShopPatch(elmas,catPurchasePatch(elmas,{catId,uid,at}))
test('single cats: per-cat prices (collection default, per-cat override), products and ledger rows',()=>{
 assert.deepEqual(CAT_COLLECTIONS.map(c=>c.catPrice),[1999,1499])
 for(const cat of catsIn(SPECIAL))assert.equal(catPrice(cat.id),1999)
 for(const cat of catsIn(OTTOMAN))assert.equal(catPrice(cat.id),1499)
 assert.equal(catPrice('nope'),null);assert.equal(catPrice(FREE_CAT),null,'misket is free and never sold')
 assert.equal(collectionSinglesTotal(SPECIAL),11994);assert.equal(collectionSinglesTotal(OTTOMAN),19487)
 for(const cat of PREMIUM_CATS){
  assert.deepEqual({type:BILLING_PRODUCTS[cat.id].type,price:BILLING_PRODUCTS[cat.id].price,collection:BILLING_PRODUCTS[cat.id].collection},{type:'cat',price:catPrice(cat.id),collection:cat.collection})
  assert.deepEqual(LEDGER_ENTRIES.find(([k,p])=>k==='cat'&&p===cat.id),['cat',cat.id,0,0,'test',catPrice(cat.id)])
 }
 // Override: a cat-level price wins over the collection default.
 const sakura=PREMIUM_CATS.find(c=>c.id==='cat_sakura');sakura.price=2499
 try{assert.equal(catPrice('cat_sakura'),2499);assert.equal(collectionSinglesTotal(SPECIAL),11994+500)}finally{delete sakura.price}
})
test('single cats: buying one unlocks exactly that cat, once, for both partners',()=>{
 let elmas=buyCat({},'cat_ottoman_captain')
 assert.deepEqual(elmas.ledger[0],{kind:'cat',product:'cat_ottoman_captain',diamonds:0,coins:0,by:'a',at,source:'test',price:1499})
 assert.deepEqual(elmas.cats.cat_ottoman_captain,{by:'a',at,n:0})
 assert.ok(catOwnedSingly(elmas,'cat_ottoman_captain')&&catOwned(elmas,'cat_ottoman_captain'))
 assert.ok(!catOwned(elmas,'cat_ottoman_sultan'),'other cats of the same collection stay locked')
 assert.ok(!collectionOwned(elmas,OTTOMAN))
 assert.deepEqual(ownedCatIds(elmas),[FREE_CAT,'cat_ottoman_captain'])
 assert.equal(catSource('cat_ottoman_captain',elmas),'single');assert.equal(catSource('cat_ottoman_sultan',elmas),null);assert.equal(catSource(FREE_CAT,elmas),'free')
 assert.equal(selectionUpdate('cat_ottoman_captain',{elmas,uid:'b',at})['pet/character'],'cat_ottoman_captain','partner may select it')
 assert.throws(()=>selectionUpdate('cat_ottoman_sultan',{elmas,uid:'a',at}),/Osmanlı/)
 assert.deepEqual(renameUpdate('cat_ottoman_captain','Reis',{elmas}),{'catNames/cat_ottoman_captain':'Reis'})
 assert.throws(()=>renameUpdate('cat_ottoman_sultan','x',{elmas}),/sahip/)
 assert.deepEqual(catPurchaseStatus(elmas,'cat_ottoman_captain'),{can:false,owned:true,via:'single',reason:'Sahip Olundu'})
 assert.throws(()=>catPurchasePatch(elmas,{catId:'cat_ottoman_captain',uid:'b',at}),/zaten/,'not twice, not even the partner')
 assert.throws(()=>catPurchasePatch(elmas,{catId:FREE_CAT,uid:'a',at}),/satılmıyor/)
 assert.throws(()=>catPurchasePatch(elmas,{catId:'cat_fake',uid:'a',at}),/satılmıyor/)
 // A cat already in an owned collection cannot be bought singly.
 elmas=buy(elmas,SPECIAL)
 assert.deepEqual(catPurchaseStatus(elmas,'cat_van'),{can:false,owned:true,via:'collection',reason:'Sahip Olundu'})
 assert.throws(()=>catPurchasePatch(elmas,{catId:'cat_van',uid:'a',at}),/zaten/)
 assert.equal(catSource('cat_van',elmas),'collection')
})
test('pricing: remaining-pack table is proportional, rounded up to …99, never above the remaining singles',()=>{
 assert.deepEqual(PACK_PRICES[SPECIAL],[null,1399,2699,4099,5399,6699,7999])
 assert.deepEqual(PACK_PRICES[OTTOMAN],[null,1199,2399,3499,4699,5799,6999,8099,9299,10399,11599,12699,13899,14999])
 assert.deepEqual([roundUp99(6666),roundUp99(7999),roundUp99(8000),roundUp99(1)],[6699,7999,8099,99])
 for(const c of CAT_COLLECTIONS){
  const n=catsIn(c.id).length;assert.equal(PACK_PRICES[c.id][n],c.price,'the full pack is the list price')
  for(let r=1;r<=n;r++){const p=PACK_PRICES[c.id][r];assert.ok(p>=Math.ceil(c.price*r/n)&&p<=r*c.catPrice&&p%100===99,`${c.id} r=${r}`)}
 }
 // Cap: a cheap per-cat override pulls the cap down to the sum of the cheapest remaining singles.
 const sakura=PREMIUM_CATS.find(c=>c.id==='cat_sakura');sakura.price=500
 try{assert.equal(remainingPackPrice(SPECIAL,1),500)}finally{delete sakura.price}
 assert.equal(remainingPackPrice(SPECIAL,0),null);assert.equal(remainingPackPrice(SPECIAL,7),null)
})
test('pricing: after singles the pack costs the table price for the cats left; all singles = complete',()=>{
 assert.equal(collectionPrice({},SPECIAL),7999);assert.equal(collectionPrice({},OTTOMAN),14999)
 assert.deepEqual(collectionStatus({},SPECIAL),{can:true,price:7999,listPrice:7999,remaining:6,total:6,singlesTotal:11994,saving:3995,remainingSingles:11994,remainingSaving:3995})
 let elmas=buyCat({},'cat_ottoman_captain')
 assert.equal(collectionPrice(elmas,OTTOMAN),13899);assert.equal(collectionPrice(elmas,SPECIAL),7999,'other collection untouched')
 const s=collectionStatus(elmas,OTTOMAN);assert.deepEqual([s.can,s.price,s.remaining,s.remainingSingles],[true,13899,12,12*1499])
 elmas=buy(elmas,OTTOMAN,'b')
 assert.deepEqual(elmas.ledger[1],{kind:'collection',product:OTTOMAN,diamonds:0,coins:0,by:'b',at,source:'test',price:13899},'pack row carries the table price')
 assert.ok(catOwned(elmas,'cat_ottoman_sultan')&&catOwned(elmas,'cat_ottoman_captain'))
 assert.equal(ownedCatIds(elmas).length,14,'captain is not listed twice')
 assert.equal(catSource('cat_ottoman_captain',elmas),'single');assert.equal(catSource('cat_ottoman_sultan',elmas),'collection')
 // One special cat left: ₺13,99 (less than its ₺19,99 single price, never free).
 let sp={};for(const c of catsIn(SPECIAL).slice(0,5))sp=buyCat(sp,c.id)
 assert.equal(collectionPrice(sp,SPECIAL),1399);assert.equal(collectionStatus(sp,SPECIAL).remaining,1)
 assert.equal(applyShopPatch(sp,collectionPatch(sp,{collectionId:SPECIAL,uid:'a',at})).ledger[5].price,1399)
 // All six singly → complete: shown as owned, cannot be bought.
 sp=buyCat(sp,catsIn(SPECIAL)[5].id)
 assert.ok(collectionComplete(sp,SPECIAL)&&!collectionOwned(sp,SPECIAL));assert.equal(collectionPrice(sp,SPECIAL),null)
 assert.deepEqual(collectionStatus(sp,SPECIAL),{can:false,owned:true,complete:true,reason:'Bütün kediler sizde'})
 assert.throws(()=>collectionPatch(sp,{collectionId:SPECIAL,uid:'a',at}),/bütün kedileri/)
})
test('billing: a single cat is its own test product, labelled like collections',async()=>{
 const seen=[],granted=[]
 const billing=createBilling({mode:'test',confirm:async(product,{label})=>{seen.push([product.type,product.price,label]);return true},grant:async p=>granted.push([p.type,p.id])})
 assert.equal((await billing.purchase('cat_van')).status,'granted')
 assert.deepEqual(seen,[['cat',1999,TEST_PURCHASE_LABEL]]);assert.deepEqual(granted,[['cat','cat_van']])
 await billing.purchase(OTTOMAN,{price:13899})
 assert.deepEqual(seen[1],['collection',13899,TEST_PURCHASE_LABEL],'the confirm shows the quoted (discounted) price')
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
// Regression: Misket's 'misket_stretch' had no Godot component, so its İmza never played.
test('every cat (Misket + 19 premium) has a Godot signature component',()=>{
 const godot=readFileSync(new URL('../godot/cat_signatures.gd',import.meta.url),'utf8'),data=godot.slice(godot.indexOf('const DATA'),godot.indexOf('static func length'))
 const cats=[catById(FREE_CAT),...PREMIUM_CATS]
 assert.equal(cats.length,20)
 for(const cat of cats){assert.ok(cat.signature?.id&&cat.signature.label,cat.id);assert.match(data,new RegExp(`"${cat.signature.id}":\\s*\\{"length"`),`${cat.id} → ${cat.signature.id}`);assert.match(godot,new RegExp(`^\\t\\t"${cat.signature.id}":$`,'m'),`pose for ${cat.signature.id}`)}
 assert.match(readFileSync(new URL('../godot/animated_cat.gd',import.meta.url),'utf8'),/FREE_SIGNATURE := "misket_stretch"/)
})
// Regression: the request used to expire 4 s after the tap (wall clock), so a slow tab switch or
// cat rebuild swallowed it. It is now a token, pending until Godot acknowledges it.
test('signature request stays pending until the house acknowledges it, then never replays',()=>{
 playCatSignature(5000);const token=catPreviewSnapshot().signatureAt
 assert.equal(pendingSignature(),token)
 assert.equal(pendingSignature(catPreviewSnapshot(),0),token,'any age: no clock check')
 acknowledgeSignature(Number(String(token)))
 assert.equal(pendingSignature(),0,'acknowledged → 0 is sent; a rebooted engine does not replay it')
 acknowledgeSignature(NaN);acknowledgeSignature(0);assert.equal(pendingSignature(),0)
 playCatSignature(token+1);assert.equal(pendingSignature(),token+1,'a new tap is a new request')
 acknowledgeSignature(token+1)
 assert.equal(pendingSignature({signatureAt:0},0),0)
})
test('the cat holds still while its signature plays',()=>{
 const cat=createCatBehavior('home'),layout={items:defaultRoomLayout('home'),look:{}},props={room:'home',layout,pet:{hunger:80,joy:80,energy:80,updatedAt:Date.now()},now:Date.now(),preferences:{motion:true},onReaction(){},onRoomChange(){}}
 assert.equal(cat.perform(3),false,'not before the first update')
 cat.update(props,.05);cat.moveTo({x:2,z:-1.4})
 assert.ok(cat.perform(3.4));assert.equal(cat.state.route.length,0);assert.equal(cat.state.mode,'signature')
 for(let i=0;i<40;i++)cat.update(props,.05)
 assert.equal(cat.state.mode,'signature','still holding at 2 s')
 for(let i=0;i<40;i++)cat.update(props,.05)
 assert.notEqual(cat.state.mode,'signature','released after the signature')
 assert.equal(cat.perform(NaN),false)
 assert.equal(createCatBehavior('home').perform(2),false)
 cat.update({...props,editing:true},.05);assert.equal(cat.perform(3),false,'not while editing')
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
