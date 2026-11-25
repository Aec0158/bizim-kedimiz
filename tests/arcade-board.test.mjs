import test from 'node:test'
import assert from 'node:assert/strict'
import {pickPartner,boardFor,recordTable,rivalLine,raceFor,historyKey,readHistory,recordHistory,recentFor} from '../src/arcadeBoard.js'
const profiles={a:{name:'Ahmet'},e:{name:'Eda'},old:{name:'Eski üye'}}
const scores={catch:{normal:{a:{score:440,at:1},e:{score:610,at:2},old:null,bad:{score:-5}},hard:{e:{score:300}}},legacy:{easy:{x:{score:1}}}}
function memoryStorage(seed={}){const data={...seed};return {getItem:k=>k in data?data[k]:null,setItem:(k,v)=>{data[k]=String(v)},data}}
test('partner comes from room members, then from profiles',()=>{
 assert.equal(pickPartner(profiles,'a',{ownerUid:'a',partnerUid:'e'}),'e')
 assert.equal(pickPartner(profiles,'e',{ownerUid:'a',partnerUid:'e'}),'a')
 assert.equal(pickPartner({a:{name:'A'}},'a',null),null)
 assert.equal(pickPartner(profiles,'a',undefined),'e')
})
test('board reads only valid scores and marks the leader',()=>{
 const view=boardFor({scores,profiles,uid:'a',partner:'e',game:'catch',difficulty:'normal'})
 assert.equal(view.me.score,440);assert.equal(view.me.name,'Sen');assert.equal(view.me.leader,false)
 assert.equal(view.partner.score,610);assert.equal(view.partner.leader,true);assert.deepEqual(view.leaders,['Eda']);assert.equal(view.leaderScore,610)
 const empty=boardFor({scores:{},profiles,uid:'a',partner:'e',game:'memory',difficulty:'easy'})
 assert.equal(empty.me.score,null);assert.equal(empty.leaderScore,null);assert.deepEqual(empty.leaders,[])
 const tie=boardFor({scores:{stack:{easy:{a:{score:50},e:{score:50}}}},profiles,uid:'a',partner:'e',game:'stack',difficulty:'easy'})
 assert.deepEqual(tie.leaders,['Sen','Eda'])
})
test('record table lists every difficulty for both partners',()=>{
 const rows=recordTable(scores,'catch',['a','e'])
 assert.deepEqual(rows.map(r=>r.label),['Kolay','Orta','Zor'])
 assert.deepEqual(rows[1].cells,[440,610]);assert.deepEqual(rows[1].leader,[false,true])
 assert.deepEqual(rows[2].cells,[null,300]);assert.deepEqual(rows[0].leader,[false,false])
})
test('rival line and race text',()=>{
 const partner={fullName:'Eda',score:610}
 assert.match(rivalLine(440,partner),/170 puan geridesin/)
 assert.match(rivalLine(700,partner),/90 puan öndesin/)
 assert.match(rivalLine(610,partner),/berabersiniz/)
 assert.match(rivalLine(null,partner),/sıra sende/)
 assert.match(rivalLine(10,{fullName:'Eda',score:null}),/henüz oynamadı/)
 assert.equal(rivalLine(10,null),'')
 assert.deepEqual(raceFor(100,400),{share:.25,text:'Rekoruna 300 puan',beaten:false})
 assert.equal(raceFor(500,400).beaten,true);assert.equal(raceFor(0,null).text,'İlk rekorunu kur!')
})
test('history is device-local, validated, capped and never throws',()=>{
 const key=historyKey('ROOM','a');assert.equal(key,'bizim-game-history-ROOM-a')
 const storage=memoryStorage({[key]:'not json'});assert.deepEqual(readHistory(storage,key),[])
 for(let i=0;i<45;i++)recordHistory(storage,key,{game:'catch',difficulty:'normal',score:i,won:i%2,at:1000+i})
 const list=readHistory(storage,key);assert.equal(list.length,40);assert.equal(list[0].score,5);assert.equal(list.at(-1).score,44)
 storage.setItem(key,JSON.stringify([{game:'catch',difficulty:'normal',score:1.5,at:1},{game:'x',difficulty:'normal',score:1,at:1},{game:'memory',difficulty:'hard',score:3,at:2}]))
 assert.deepEqual(readHistory(storage,key),[{game:'memory',difficulty:'hard',score:3,at:2}])
 const broken={getItem:()=>null,setItem:()=>{throw new Error('full')}}
 assert.equal(recordHistory(broken,key,{game:'stack',difficulty:'easy',score:10,won:false,at:5}).length,1)
 assert.deepEqual(recentFor([{game:'catch',difficulty:'normal',score:1},{game:'memory',difficulty:'normal',score:2},{game:'catch',difficulty:'hard',score:3},{game:'catch',difficulty:'normal',score:4}],'catch','normal',8).map(r=>r.score),[1,4])
})
