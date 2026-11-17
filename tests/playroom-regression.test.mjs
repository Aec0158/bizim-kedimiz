import test from 'node:test'
import assert from 'node:assert/strict'
import {badgesFor} from '../src/petLife.js'
// RTDB keys 1,2 become a dense array with a null at index zero.
test('RTDB numeric care keys do not crash the hidden progression panel',()=>{
 const snapshot=[null,{actorUid:'owner',action:'pet',at:1000},{actorUid:'partner',action:'feed',at:2000}]
 assert.equal(badgesFor(snapshot).find(b=>b.id==='together').earned,true)
 assert.equal(badgesFor([null]).find(b=>b.id==='first').earned,false)
})
