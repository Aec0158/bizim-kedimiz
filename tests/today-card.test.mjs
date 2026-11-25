import test from 'node:test'
import assert from 'node:assert/strict'
import {todayItems,TODAY_LIMIT} from '../src/todayCard.js'
import {sharedDayKey} from '../src/relationship.js'
import {istanbulDay} from '../src/elmasModel.js'

const NOW=Date.UTC(2026,10,25,9,0,0)
const fresh={water:{at:NOW-60000},litter:{at:NOW-60000}}
const happyPet={hunger:90,joy:90,energy:90,updatedAt:NOW,actions:{}}
const members={ownerUid:'a',partnerUid:'b'},profiles={a:{name:'Ahmet'},b:{name:'Eda'}}
const answered={[sharedDayKey(NOW)]:{a:{answer:'Evet',name:'Ahmet'}}}
const bothCared=[{id:'1',actorUid:'a',action:'pet',at:NOW-1000},{id:'2',actorUid:'b',action:'feed',at:NOW-2000}]
const base={pet:happyPet,houseCare:fresh,members,profiles,dailyAnswers:answered,careLog:bothCared}
const ids=items=>items.map(i=>i.id)

test('everything done yields no items (Bugün her şey tamam)',()=>{
 assert.deepEqual(todayItems({data:base,now:NOW,uid:'a',person:'Ahmet'}),[])
})

test('urgent hunger outranks unread notes, which outrank house care',()=>{
 const data={...base,pet:{...happyPet,hunger:20},houseCare:{}}
 const items=todayItems({data,now:NOW,uid:'a',person:'Ahmet',unread:2,petName:'Misket'})
 assert.deepEqual(ids(items),['care-feed','notes','water','litter'])
 assert.equal(items[0].title,'Misket acıktı')
 assert.equal(items[1].title,'Eda 2 not bıraktı')
})

test('at most four items are shown',()=>{
 const data={...base,pet:{...happyPet,hunger:20,joy:20,energy:20},houseCare:{},dailyAnswers:{}}
 const items=todayItems({data,now:NOW,uid:'a',person:'Ahmet',unread:1})
 assert.equal(items.length,TODAY_LIMIT)
 assert.deepEqual(ids(items).slice(0,3),['care-feed','care-pet','care-sleep'])
})

test('needs on cooldown are not offered as actions',()=>{
 const data={...base,pet:{...happyPet,hunger:20,actions:{feed:NOW+600000},feedCooldownMs:900000}}
 assert.deepEqual(todayItems({data,now:NOW,uid:'a',person:'Ahmet'}),[])
})

test('caller-provided needs (with treat bonuses) win over raw pet values',()=>{
 const data={...base,pet:{...happyPet,joy:40}}
 assert.deepEqual(ids(todayItems({data,now:NOW,uid:'a',person:'Ahmet'})),['care-pet'])
 assert.deepEqual(todayItems({data,now:NOW,uid:'a',person:'Ahmet',needs:{hunger:90,joy:75,energy:90}}),[])
})

test('mildly low needs rank below house care, urgent ones above',()=>{
 const data={...base,pet:{...happyPet,energy:50},houseCare:{litter:fresh.litter}}
 const items=todayItems({data,now:NOW,uid:'a',person:'Ahmet'})
 assert.deepEqual(ids(items),['water','care-sleep']);assert.equal(items[1].title,'Kısa bir uyku iyi gelir');assert.equal(items[1].detail,'Enerji %50')
})

test('daily question: unanswered shows, partner-answered is promoted, my answer hides it',()=>{
 const day=sharedDayKey(NOW)
 const none=todayItems({data:{...base,dailyAnswers:{}},now:NOW,uid:'a',person:'Ahmet'})
 assert.deepEqual(ids(none),['question']);assert.equal(none[0].priority,45)
 const partner=todayItems({data:{...base,dailyAnswers:{[day]:{b:{answer:'Hı hı',name:'Eda'}}}},now:NOW,uid:'a',person:'Ahmet'})
 assert.equal(partner[0].title,'Eda günün sorusunu yanıtladı');assert.equal(partner[0].priority,75)
 // Demo/legacy saves key answers by person name.
 assert.deepEqual(todayItems({data:{...base,dailyAnswers:{[day]:{Ahmet:'Evet'}}},now:NOW,uid:undefined,person:'Ahmet'}),[])
})

test('Pass reward appears only when claimable',()=>{
 const elmas={pass:{a:{tier:'cat',by:'a',from:NOW-86400000,n:0}}}
 const items=todayItems({data:{...base,elmas},now:NOW,uid:'a',person:'Ahmet'})
 assert.deepEqual(ids(items),['reward']);assert.equal(items[0].action,'Al')
 const claimed={...elmas,claims:{[istanbulDay(NOW)]:{a:{tier:'cat',n:1,at:NOW}}}}
 assert.deepEqual(todayItems({data:{...base,elmas:claimed},now:NOW,uid:'a',person:'Ahmet'}),[])
 // No Pass: nothing is advertised.
 assert.deepEqual(todayItems({data:base,now:NOW,uid:'a',person:'Ahmet'}),[])
})

test('streak at risk adds a care row, or annotates an existing care row',()=>{
 const partnerOnly=[{id:'2',actorUid:'b',action:'feed',at:NOW-2000},{id:'3',actorUid:'a',action:'pet',at:NOW-86400000},{id:'4',actorUid:'b',action:'pet',at:NOW-86400000}]
 const items=todayItems({data:{...base,careLog:partnerOnly},now:NOW,uid:'a',person:'Ahmet'})
 assert.deepEqual(ids(items),['streak']);assert.equal(items[0].care,'pet');assert.equal(items[0].title,'1 günlük seriyi sürdür')
 const hungry=todayItems({data:{...base,careLog:partnerOnly,pet:{...happyPet,hunger:50}},now:NOW,uid:'a',person:'Ahmet'})
 assert.deepEqual(ids(hungry),['care-feed']);assert.match(hungry[0].detail,/seriyi sürdürür/)
 // Without a joined partner the streak is not tracked.
 assert.deepEqual(todayItems({data:{...base,careLog:[],members:{ownerUid:'a'}},now:NOW,uid:'a',person:'Ahmet'}),[])
})

test('water is due once per Istanbul day, litter after 24 hours',()=>{
 const yesterdayLate=Date.UTC(2026,10,24,20,59,0) // 23:59 Istanbul
 const items=todayItems({data:{...base,houseCare:{water:{at:yesterdayLate},litter:{at:yesterdayLate}}},now:NOW,uid:'a',person:'Ahmet'})
 assert.deepEqual(ids(items),['water'])
})
