import test from 'node:test'
import assert from 'node:assert/strict'
import {DIAMOND_PACKS,EXCHANGE_PACKS,PASSES,PASS_MS,LEDGER_ENTRIES,BILLING_PRODUCTS,formatTry} from '../src/billingCatalog.js'
import {istanbulDay,passInfo,benefitFor,elmasState,packPatch,exchangePatch,passPatch,passStatus,claimPatch,passItemOpen,ledgerList} from '../src/elmasModel.js'
import {applyShopPatch,shopState} from '../src/shopModel.js'
import {PASS_ITEMS} from '../src/billingCatalog.js'
import {getBillingMode,createBilling} from '../src/billing.js'
const now=Date.UTC(2026,10,18,9),members={ownerUid:'a',partnerUid:'b'}
const run=(elmas,patch)=>applyShopPatch(elmas,patch)

test('catalogue: owner prices, exchange rates and a single ledger whitelist',()=>{
 assert.deepEqual(DIAMOND_PACKS.map(p=>[p.diamonds,formatTry(p.price)]),[[100,'₺29,99'],[550,'₺149,99'],[1200,'₺299,99']])
 assert.deepEqual(EXCHANGE_PACKS.map(p=>[p.diamonds,p.coins]),[[10,100],[50,550],[100,1200]])
 assert.deepEqual(PASSES.map(p=>[p.id,formatTry(p.price)]),[['cat','₺49,99'],['premium','₺99,99']])
 assert.equal(PASS_MS,30*86400000)
 assert.equal(new Set(LEDGER_ENTRIES.map(([k,p])=>k+p)).size,LEDGER_ENTRIES.length)
 assert.ok(BILLING_PRODUCTS.elmas550&&BILLING_PRODUCTS.pass_premium.tier==='premium')
})
test('istanbul day changes at 21:00 UTC, matching the rules',()=>{
 assert.equal(istanbulDay(Date.UTC(2026,10,18,20,59)),istanbulDay(Date.UTC(2026,10,18,0,0)))
 assert.equal(istanbulDay(Date.UTC(2026,10,18,21,0)),istanbulDay(Date.UTC(2026,10,18,0,0))+1)
})
test('diamond balance: packs add, exchanges subtract and credit Pati Parası to the shop balance',()=>{
 let elmas=run({},packPatch({},{packId:'elmas100',uid:'a',at:now}))
 assert.deepEqual(elmas.meta,{count:1,diamonds:100,coins:0})
 assert.deepEqual(elmas.ledger[0],{kind:'pack',product:'elmas100',diamonds:100,coins:0,by:'a',at:now,source:'test'})
 elmas=run(elmas,exchangePatch(elmas,{exchangeId:'takas50',uid:'b',at:now}))
 assert.deepEqual(elmas.meta,{count:2,diamonds:50,coins:550})
 assert.throws(()=>exchangePatch(elmas,{exchangeId:'takas100',uid:'a',at:now}),/50 Elmas eksik/)
 assert.throws(()=>packPatch(elmas,{packId:'elmasFree',uid:'a',at:now}),/satılmıyor/)
 const before=shopState({},{},now),after=shopState({elmas},{},now)
 assert.equal(after.balance-before.balance,550);assert.equal(after.bonus,550)
 assert.deepEqual(ledgerList(elmas).map(e=>e.n),[1,0])
})
test('pass: 30 days, days left rounds up, expiry ends it',()=>{
 const p=passInfo({tier:'cat',by:'a',from:now,n:0},now+86400000*29.5)
 assert.equal(p.active,true);assert.equal(p.daysLeft,1);assert.equal(p.until,now+PASS_MS)
 assert.equal(passInfo({tier:'cat',by:'a',from:now,n:0},now+PASS_MS).active,false)
 assert.equal(passInfo({tier:'gold',from:now},now),null)
})
test('cat pass is personal; premium covers both partners',()=>{
 const cat={pass:{a:{tier:'cat',by:'a',from:now,n:0}}}
 assert.equal(benefitFor(cat,members,'a',now).tier,'cat');assert.equal(benefitFor(cat,members,'b',now),null)
 const premium={pass:{b:{tier:'premium',by:'b',from:now,n:0}}}
 assert.equal(benefitFor(premium,members,'a',now).tier,'premium');assert.equal(benefitFor(premium,members,'a',now).shared,true)
 assert.equal(benefitFor(premium,{ownerUid:'a'},'a',now),null,'removed partner no longer shares')
 const wall=PASS_ITEMS.find(i=>i.slot==='wallpaper'),coat=PASS_ITEMS.find(i=>i.slot==='coat')
 assert.equal(passItemOpen(coat,cat,members,'a',now),true);assert.equal(passItemOpen(wall,cat,members,'a',now),false);assert.equal(passItemOpen(wall,premium,members,'a',now),true)
})
test('pass purchase: one active pass at a time, cat upgrades to premium, renew after expiry',()=>{
 let elmas=run({},passPatch({},{tier:'cat',members,uid:'a',now}))
 assert.deepEqual(elmas.pass.a,{tier:'cat',by:'a',from:now,n:0})
 assert.equal(passStatus(elmas,{tier:'cat',members,uid:'a',now}).can,false)
 assert.equal(passStatus(elmas,{tier:'premium',members,uid:'a',now}).upgrade,true)
 elmas=run(elmas,passPatch(elmas,{tier:'premium',members,uid:'a',now}))
 assert.equal(passStatus(elmas,{tier:'cat',members,uid:'b',now}).covered,true)
 assert.throws(()=>passPatch(elmas,{tier:'premium',members,uid:'a',now}),/etkin/)
 assert.equal(passStatus(elmas,{tier:'cat',members,uid:'a',now:now+PASS_MS}).can,true)
})
test('daily claim: once per day per member, only with a pass, premium adds diamonds',()=>{
 assert.throws(()=>claimPatch({},{members,uid:'a',now}),/etkin bir Pass/)
 let elmas=run({},passPatch({},{tier:'cat',members,uid:'a',now}))
 elmas=run(elmas,claimPatch(elmas,{members,uid:'a',now}))
 assert.deepEqual(elmas.meta,{count:2,diamonds:0,coins:30})
 assert.deepEqual(elmas.claims[istanbulDay(now)].a,{tier:'cat',n:1,at:now})
 assert.equal(elmasState(elmas,{members,uid:'a',now}).claimed,true)
 assert.throws(()=>claimPatch(elmas,{members,uid:'a',now}),/Bugünün ödülünü/)
 const tomorrow=now+86400000
 assert.equal(elmasState(elmas,{members,uid:'a',now:tomorrow}).canClaim,true)
 elmas=run(elmas,passPatch(elmas,{tier:'premium',members,uid:'b',now}))
 elmas=run(elmas,claimPatch(elmas,{members,uid:'b',now}))
 assert.deepEqual(elmas.meta,{count:4,diamonds:5,coins:60})
 elmas=run(elmas,claimPatch(elmas,{members,uid:'a',now:tomorrow}))
 assert.deepEqual(elmas.meta,{count:5,diamonds:10,coins:90})
 assert.equal(elmasState(elmas,{members,uid:'a',now:now+PASS_MS+1}).canClaim,false,'expired')
})
test('billing seam: test mode confirms then grants; cancel and off mode grant nothing',async()=>{
 assert.equal(getBillingMode({}),'test');assert.equal(getBillingMode({VITE_BILLING_MODE:'off'}),'off');assert.equal(getBillingMode({VITE_BILLING_MODE:'weird'}),'test')
 const granted=[],grant=async p=>{granted.push(p.id)}
 const yes=createBilling({mode:'test',confirm:async()=>true,grant})
 assert.equal((await yes.purchase('elmas100')).status,'granted');assert.deepEqual(granted,['elmas100'])
 const no=createBilling({mode:'test',confirm:async()=>false,grant})
 assert.equal((await no.purchase('pass_cat')).status,'cancelled');assert.deepEqual(granted,['elmas100'])
 await assert.rejects(createBilling({mode:'off',confirm:async()=>true,grant}).purchase('elmas100'),/kapalı/)
 await assert.rejects(yes.purchase('elmas999999'),/bulunamadı/)
})
