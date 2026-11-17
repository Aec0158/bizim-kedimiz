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

test('download notifications follow visible progress while completion and restart stay observable',async()=>{
 const {startupDataReady,startupSnapshot,startupStage,subscribeStartup,startupEngineStart}=await import('../src/startupProgress.js?visible-progress')
 startupDataReady(true)
 const initial=startupSnapshot(),seen=[]
 const stop=subscribeStartup(()=>seen.push(startupSnapshot()))
 startupStage('files',.0001)
 assert.equal(startupSnapshot(),initial)
 for(let i=1;i<=1000;i++)startupStage('files',i/1000)
 assert.equal(seen.length,55)
 assert.equal(startupSnapshot().percent,65)
 startupStage('engine',1);startupStage('scene',1)
 assert.equal(startupSnapshot().complete,true)
 startupEngineStart()
 assert.equal(startupSnapshot().complete,false)
 assert.equal(startupSnapshot().percent,65)
 stop()
})
