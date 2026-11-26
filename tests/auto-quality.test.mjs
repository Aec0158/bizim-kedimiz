import test from 'node:test'
import assert from 'node:assert/strict'
import {createAutoQuality,effectiveRendering,nextLevel,initialLevel,readRenderLevel,saveRenderLevel,MAX_LEVEL,SUSTAIN_MS,SETTLE_MS} from '../src/autoQuality.js'

// Feeds `seconds` of engine frames at a fixed interval and returns the levels it stepped to.
function run(auto,{from=0,seconds,ms}){const steps=[];let at=from;while(at<from+seconds*1000){at+=ms;const level=auto.sample(at,ms);if(level!==null)steps.push([at,level])}return {steps,at}}

test('a steady 30 fps house never changes quality',()=>{
 const auto=createAutoQuality({quality:'balanced'})
 // 30 fps with an occasional missed frame (50 ms) on a 60 Hz display.
 let at=0,steps=0
 for(let i=0;i<3000;i++){const ms=i%12===0?50:33.3;at+=ms;if(auto.sample(at,ms)!==null)steps++}
 assert.equal(steps,0);assert.equal(auto.level,0)
})

test('sustained slow frames step down once, then wait before judging again',()=>{
 const auto=createAutoQuality({quality:'high'})
 const first=run(auto,{seconds:3,ms:50})
 assert.deepEqual(first.steps,[],'three slow seconds are not enough')
 const more=run(auto,{from:first.at,seconds:3,ms:50})
 assert.equal(more.steps.length,1);assert.equal(more.steps[0][1],1)
 // Right after the change nothing is judged for SETTLE_MS, even if it stays slow.
 const settle=run(auto,{from:more.at,seconds:(SETTLE_MS-100)/1000,ms:50})
 assert.deepEqual(settle.steps,[])
})

test('levels only go down and stop at the last one (no oscillation)',()=>{
 const auto=createAutoQuality({quality:'balanced'})
 const levels=[];let at=0
 for(let block=0;block<12;block++){
  // Alternate very slow and fast periods: a fast period never raises the level again.
  const slow=run(auto,{from:at,seconds:6,ms:66});at=slow.at;levels.push(...slow.steps.map(([,l])=>l))
  const fast=run(auto,{from:at,seconds:6,ms:33.3});at=fast.at;assert.deepEqual(fast.steps,[])
 }
 assert.deepEqual(levels,[1,2,3]);assert.equal(auto.level,MAX_LEVEL)
 for(let i=1;i<levels.length;i++)assert.ok(levels[i]>levels[i-1])
})

test('economy skips the step that would change nothing',()=>{
 assert.equal(nextLevel('economy',0),2)
 assert.equal(nextLevel('balanced',0),1)
 const auto=createAutoQuality({quality:'economy'})
 const {steps}=run(auto,{seconds:SUSTAIN_MS/1000+2,ms:60})
 assert.deepEqual(steps.map(([,l])=>l),[2])
})

test('pauses and one-off hitches are not counted as a slow device',()=>{
 const auto=createAutoQuality({quality:'balanced'})
 let at=0
 for(let i=0;i<8;i++){
  const ok=run(auto,{from:at,seconds:5,ms:33.3});at=ok.at
  at+=900;assert.equal(auto.sample(at,900),null)
 }
 assert.equal(auto.level,0)
 // A slow stretch interrupted by a pause starts its count again.
 const a=run(auto,{from:at+SETTLE_MS,seconds:3,ms:55});at=a.at
 at+=400;auto.settle(at)
 const b=run(auto,{from:at+SETTLE_MS,seconds:3,ms:55})
 assert.deepEqual([...a.steps,...b.steps],[])
})

test('repeated frames longer than 250 ms still lower quality',()=>{
 const auto=createAutoQuality({quality:'balanced'})
 const {steps}=run(auto,{seconds:36,ms:400})
 assert.deepEqual(steps.map(([,level])=>level),[1,2,3])
})

test('effective rendering per level and device hints',()=>{
 assert.deepEqual(effectiveRendering('high',0),{quality:'high',renderScale:1,perfLevel:0})
 assert.deepEqual(effectiveRendering('high',1),{quality:'economy',renderScale:1,perfLevel:1})
 assert.equal(effectiveRendering('balanced',2).renderScale,.82)
 assert.equal(effectiveRendering('balanced',9).perfLevel,MAX_LEVEL)
 assert.equal(effectiveRendering('nonsense',0).quality,'balanced')
 assert.equal(initialLevel({deviceMemory:1,hardwareConcurrency:8}),1)
 assert.equal(initialLevel({deviceMemory:4,hardwareConcurrency:2}),1)
 assert.equal(initialLevel({deviceMemory:4,hardwareConcurrency:8}),0)
 assert.equal(initialLevel({}),0)
})

test('the level is remembered per quality and survives a broken store',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v))}
 assert.equal(readRenderLevel(storage,'balanced',{}),0)
 saveRenderLevel(storage,'balanced',2)
 assert.equal(readRenderLevel(storage,'balanced',{}),2)
 assert.equal(readRenderLevel(storage,'high',{}),0,'another quality starts over')
 data.set('bizim-render-level','{broken')
 assert.equal(readRenderLevel(storage,'balanced',{}),0)
 const throwing={getItem(){throw new Error('denied')},setItem(){throw new Error('denied')}}
 assert.equal(readRenderLevel(throwing,'balanced',{deviceMemory:1}),1)
 assert.doesNotThrow(()=>saveRenderLevel(throwing,'balanced',1))
})
