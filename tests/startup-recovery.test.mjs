import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startupSnapshot,startupStage,startupEngineStart,startupSceneStart,startupDataReady} from '../src/startupProgress.js'
import {traceStartup,readStartupLogs} from '../src/startupTrace.js'
test('a completed opening never grants readiness to a new engine or selected room',()=>{
 startupDataReady(true)
 for(const stage of ['files','engine','scene'])startupStage(stage,1)
 assert.equal(startupSnapshot().complete,true)
 startupEngineStart();assert.equal(startupSnapshot().percent,65);assert.equal(startupSnapshot().complete,false)
 startupStage('engine',1);assert.equal(startupSnapshot().percent,80)
 startupStage('scene',1);assert.equal(startupSnapshot().complete,true)
 startupSceneStart();assert.equal(startupSnapshot().percent,80);assert.equal(startupSnapshot().complete,false)
 startupDataReady(false);assert.equal(startupSnapshot().dataReady,false)
})
test('device trace keeps three launches and drops unknown events and private values',()=>{
 const map=new Map();globalThis.localStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
 localStorage.setItem('bizim-startup-log',JSON.stringify([1,2,3].map(at=>({at,events:[]}))))
 traceStartup('mount');traceStartup('private email','secret@example.com');traceStartup('engine','secret@example.com');traceStartup('continue',true)
 const logs=readStartupLogs();assert.equal(logs.length,3)
 assert.equal(JSON.stringify(logs).includes('secret'),false)
 assert.equal(logs.at(-1).events.at(-1).event,'continue')
 delete globalThis.localStorage
})
