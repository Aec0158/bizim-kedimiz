import {test} from 'node:test'
import assert from 'node:assert/strict'
import {personalityFor,sharedMilestones,cooperationFor,prepareGift,giftPeriod,giftSlot} from '../src/sharedLife.js'
const now=Date.UTC(2026,10,16,10),event=(id,action='pet',actorUid='owner')=>({id,action,actorUid,at:now+id*1000})
test('personality is deterministic, gradual, bounded, deduplicated and includes both people',()=>{
 const a=personalityFor([],now),b=personalityFor([event(1)],now+10000);assert.ok(b.affection>a.affection&&b.affection-a.affection<1)
 const events=[event(1),event(2,'play','partner'),event(2,'play','partner')],p=personalityFor(events,now+10000);assert.equal(p.samples,2);assert.equal(p.contributors,2);assert.deepEqual(p,personalityFor(JSON.parse(JSON.stringify(events)),now+86400000))
 const large=personalityFor(Array.from({length:4000},(_,i)=>event(i,'play')),now+1e8);assert.ok(large.playfulness<=80);assert.equal(personalityFor([event(1,'invalid')],now+10000).samples,0)
})
test('timeline contains one meaningful milestone per threshold, never per frame or duplicate record',()=>{
 const events=Array.from({length:30},(_,i)=>event(i+1,['pet','play','feed','sleep'][i%4],i%2?'partner':'owner')),timeline=sharedMilestones(events,now+1e8)
 assert.equal(timeline.filter(e=>e.id==='care-30').length,1);assert.equal(timeline.filter(e=>e.id==='first-team-day').length,1);assert.equal(timeline.filter(e=>e.id==='care-variety').length,1);assert.deepEqual(timeline,sharedMilestones([...events,events[0]],now+1e8))
 assert.equal(cooperationFor(events,now+40000).done,true);assert.equal(cooperationFor(events.map(e=>({...e,actorUid:'owner'})),now+40000).done,false)
})
test('gifts use Istanbul midnight, bounded slots, one sender claim per day and strict input checks',()=>{
 const before=Date.UTC(2026,10,16,20,59,59),after=before+1000;assert.equal(giftPeriod(after),giftPeriod(before)+1);assert.equal(giftSlot(after),String(giftPeriod(after)%14))
 const args={uid:'owner',recipient:'partner',kind:'tea',note:'  Merhaba  ',now};const gift=prepareGift(args);assert.equal(gift.note,'Merhaba');assert.throws(()=>prepareGift(args,gift));assert.throws(()=>prepareGift({...args,recipient:'owner'}));assert.throws(()=>prepareGift({...args,note:'x'.repeat(161)}));assert.throws(()=>prepareGift({...args,kind:'money'}));assert.throws(()=>prepareGift({...args,kind:'constructor'}));assert.throws(()=>prepareGift({...args,now:NaN}))
 assert.throws(()=>prepareGift({...args,now:now+14*86400000},gift));assert.doesNotThrow(()=>prepareGift({...args,now:now+14*86400000},{...gift,openedAt:now}))
})
test('account deletion removes private gift notes involving that user and preserves other room state',async()=>{
 const {removePersonalData}=await import('../functions/lifecycle.js');const room={members:{ownerUid:'owner',partnerUid:'partner'},pet:{careCount:8},gifts:{owner:{0:{sender:'owner',recipient:'partner',note:'Özel'}},other:{1:{sender:'other',recipient:'owner',note:'Kalsın'}}}};const result=removePersonalData(room,'partner',true);assert.deepEqual(result.gifts.owner,{});assert.equal(result.gifts.other[1].note,'Kalsın');assert.equal(result.pet.careCount,8);assert.equal(room.gifts.owner[0].note,'Özel')
})
