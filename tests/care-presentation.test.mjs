import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mergeRoomPatch} from '../src/carePresentation.js'
import {waterNeedsChanging,litterNeedsCleaning} from '../src/houseCare.js'

test('score survives the care reward and care-log patches after a completed round',()=>{
 const scores={stack:{normal:{owner:{score:80,at:1000}}}}
 let current={pet:{joy:40},gameScores:{},careLog:[]}
 current=mergeRoomPatch(current,{gameScores:scores})
 current=mergeRoomPatch(current,{pet:{joy:55},activity:{text:'oynattı'}})
 current=mergeRoomPatch(current,{careLog:[{action:'play'}]})
 assert.equal(current.gameScores.stack.normal.owner.score,80)
 assert.equal(current.pet.joy,55)
 assert.equal(current.careLog.length,1)
})

test('care summary distinguishes missing, fresh and expired bowl maintenance',()=>{
 const now=Date.UTC(2026,10,17,12)
 for(const needsCare of [waterNeedsChanging,litterNeedsCleaning]){
  assert.equal(needsCare(undefined,now),true)
  assert.equal(needsCare({at:now},now),false)
  assert.equal(needsCare({at:now-86400000},now),true)
 }
})

test('care game card labels its shared happiness value and tower miss reports collapse',()=>{
 const app=readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
 assert.ok(app.includes("a.id === 'play' ? 'Oyun'"))
 assert.ok(app.includes("a.id === 'play' ? 'Mutluluk: '"))
 const stack=readFileSync(new URL('../src/StackGame.jsx',import.meta.url),'utf8')
 assert.ok(stack.includes("setHint('Kule yıkıldı!')"))
 assert.ok(!stack.includes('Kule tamamlandı!'))
})
