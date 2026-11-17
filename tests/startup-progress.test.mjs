import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weights,startupSnapshot,startupStage} from '../src/startupProgress.js'
test('startup uses completed weighted work and never moves backwards',()=>{
 assert.equal(Object.values(weights).reduce((a,b)=>a+b),100)
 startupStage('files',.5);assert.equal(startupSnapshot().percent,27)
 startupStage('files',.1);assert.equal(startupSnapshot().percent,27)
 for(const stage of Object.keys(weights))startupStage(stage,1)
 assert.equal(startupSnapshot().percent,100);assert.equal(startupSnapshot().complete,true)
})
