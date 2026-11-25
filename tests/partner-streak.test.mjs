import {test} from 'node:test'
import assert from 'node:assert/strict'
import {partnerStreak,streakDay} from '../src/partnerStreak.js'
import {careForPet,careReadyAt,calculateNeed} from '../src/domain.js'
import {bowlHasFood} from '../src/houseCare.js'
const now=Date.UTC(2026,10,25,18),day=86400000
const room=events=>({members:{ownerUid:'a',partnerUid:'b'},profiles:{a:{name:'Ahmet'},b:{name:'Eda'}},careLog:events})
const events=(offset,actors=['a','b'])=>actors.map((actorUid,i)=>({id:`${offset}-${i}`,actorUid,action:'pet',at:now-offset*day}))
test('shared streak requires both actual partners, preserves yesterday until midnight, and records best',()=>{
 const data=room([...events(3),...events(2),...events(1),...events(0,['a'])])
 let value=partnerStreak(data,now)
 assert.equal(value.current,3);assert.equal(value.best,3);assert.equal(value.complete,false)
 data.careLog.push(...events(0,['b']).map(e=>({...e,id:'today-partner'})))
 value=partnerStreak(data,now);assert.equal(value.current,4);assert.equal(value.complete,true)
 assert.equal(partnerStreak(data,now+day*2).current,0)
})
test('duplicate care, outsiders, future events and a missing partner never manufacture streak days',()=>{
 const data=room([...events(1),...events(0,['a','outsider']),...events(-1)])
 data.careLog.push({...data.careLog[0]})
 assert.equal(partnerStreak(data,now).current,1);assert.equal(partnerStreak(data,now).complete,false)
 delete data.members.partnerUid
 assert.equal(partnerStreak(data,now).current,0)
 assert.equal(streakDay(Date.UTC(2026,10,25,20,59)),streakDay(Date.UTC(2026,10,25,21))-1)
})
test('feeding is ready exactly at 15 minutes; hunger still falls four points per hour',()=>{
 const pet={hunger:70,joy:80,energy:80,updatedAt:now,actions:{}}
 const fed=careForPet(pet,'feed',now)
 assert.equal(fed.actions.feed,now+900000);assert.equal(fed.feedCooldownMs,900000)
 assert.equal(careForPet(fed,'feed',now+899999),null)
 assert.ok(careForPet(fed,'feed',now+900000))
 assert.equal(calculateNeed(pet,'hunger',now+day/24),66)
 assert.equal(calculateNeed(pet,'hunger',now+900000),69)
 assert.equal(bowlHasFood(fed,now+1000),true)
})
test('existing one-hour feed deadlines migrate without granting an early feed or changing old bowls',()=>{
 const old={hunger:70,updatedAt:now,actions:{feed:now+3600000}}
 assert.equal(careReadyAt(old,'feed'),now+900000)
 assert.equal(careForPet(old,'feed',now+899999),null)
 assert.ok(careForPet(old,'feed',now+900000))
 assert.equal(bowlHasFood(old,now+1000),true)
})
