import {test} from 'node:test'
import assert from 'node:assert/strict'
import {overlapBlock} from '../src/stacking.js'
test('stack placement trims either overhang and detects a complete miss',()=>{
 assert.deepEqual(overlapBlock({x:30,width:40},50),{x:50,width:20,perfect:false})
 assert.deepEqual(overlapBlock({x:30,width:40},10),{x:30,width:20,perfect:false})
 assert.equal(overlapBlock({x:30,width:40},70).width,0)
 assert.deepEqual(overlapBlock({x:30,width:40},30.5),{x:30,width:40,perfect:true})
})
