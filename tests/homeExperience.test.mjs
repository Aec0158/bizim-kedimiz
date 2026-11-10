import {test} from 'node:test'
import assert from 'node:assert/strict'
import {COLLECTIONS,collectionLayout,rewardsFor} from '../src/homeExperience.js'
import {placementIssue} from '../src/roomCatalog.js'
import {queueScore,readScoreQueue,acknowledgeScore,scoreQueueKey} from '../src/offlineScores.js'
const now=Date.UTC(2026,10,10,12)
test('shared daily bonus requires two actors, is deduplicated and excludes future care',()=>{
 const careLog=[{id:'1',actorUid:'a',at:now,action:'feed'},{id:'2',actorUid:'a',at:now,action:'pet'},{id:'3',actorUid:'b',at:now,action:'sleep'}]
 const r=rewardsFor({careLog:[...careLog,careLog[0],{id:'4',actorUid:'b',at:now+1000}]},now)
 assert.equal(r.careStars,15);assert.equal(r.teamStars,20);assert.equal(r.stars,35);assert.equal(r.complete,true)
 assert.equal(rewardsFor({careLog:careLog.map(e=>({...e,actorUid:'a'}))},now).complete,false)
})
test('game star rewards use bounded personal bests and exclude former members',()=>{
 const data={members:{ownerUid:'a',partnerUid:'b'},gameScores:{stack:{normal:{a:{score:500},b:{score:4000},old:{score:100000}}}}}
 const r=rewardsFor(data,now);assert.equal(r.gameStars,125);assert.equal(r.pairedGames,1);assert.equal(rewardsFor(data,now).stars,r.stars)
})
test('every collection remains placeable in every room and preserves door access constraints',()=>{
 for(const c of COLLECTIONS)for(const room of ['home','sleep','feed','bath']){const layout=collectionLayout(room,c.id);for(const [id,v] of Object.entries(layout.items))assert.equal(placementIssue(v,layout.items,room,id),'',`${room}/${c.id}/${v.product}`)}
})
function storage(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)}}
test('offline queue keeps one best per game and difficulty, isolates users and preserves a newer score during sync',()=>{
 const store=storage(),key=scoreQueueKey('ROOM01','a'),entry={game:'stack',difficulty:'normal',score:100}
 queueScore(store,key,entry);queueScore(store,key,{...entry,score:50});assert.equal(readScoreQueue(store,key)[0].score,100)
 queueScore(store,key,{...entry,score:200});acknowledgeScore(store,key,entry);assert.equal(readScoreQueue(store,key)[0].score,200)
 assert.equal(readScoreQueue(store,scoreQueueKey('ROOM01','b')).length,0);acknowledgeScore(store,key,{...entry,score:200});assert.equal(readScoreQueue(store,key).length,0)
 assert.throws(()=>queueScore(store,key,{...entry,game:'other'}));assert.throws(()=>queueScore(store,key,{...entry,score:100001}));store.setItem(key,'{"bad":true}');assert.deepEqual(readScoreQueue(store,key),[])
})
