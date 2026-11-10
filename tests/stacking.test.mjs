import {test} from 'node:test'
import assert from 'node:assert/strict'
import {overlapBlock,towerSpeed} from '../src/stacking.js'
test('stack placement trims either overhang and detects a complete miss',()=>{
 assert.deepEqual(overlapBlock({x:30,width:40},50),{x:50,width:20,perfect:false})
 assert.deepEqual(overlapBlock({x:30,width:40},10),{x:30,width:20,perfect:false})
 assert.equal(overlapBlock({x:30,width:40},70).width,0)
 assert.deepEqual(overlapBlock({x:30,width:40},30.5),{x:30,width:40,perfect:true})
})
test('third perfect grows 10 percent, subsequent perfects compound and a cut resets the streak',async()=>{
 const {placeTowerBlock}=await import('../src/stacking.js');let previous={x:30,width:40},streak=0
 for(let i=1;i<=6;i++){const before=previous,next=placeTowerBlock(previous,previous.x,.1,streak);assert.equal(next.streak,i);assert.equal(next.grew,i>=3);assert.ok(Math.abs(next.width-before.width*(i>=3?1.1:1))<1e-10);assert.ok(Math.abs(next.x+next.width/2-(before.x+before.width/2))<1e-10);previous=next;streak=next.streak}
 const cut=placeTowerBlock(previous,previous.x+2,.1,streak);assert.equal(cut.streak,0);assert.equal(cut.grew,false);assert.ok(cut.width<previous.width);const firstAgain=placeTowerBlock(cut,cut.x,.1,cut.streak);assert.equal(firstAgain.streak,1);assert.equal(firstAgain.grew,false);assert.equal(firstAgain.width,cut.width)
})
test('growth can exceed the original board width and the moving arena still has a valid range',async()=>{
 const {placeTowerBlock,towerArena}=await import('../src/stacking.js');let top={x:30,width:40},streak=0
 for(let i=0;i<30;i++){top=placeTowerBlock(top,top.x,.1,streak);streak=top.streak;const arena=towerArena(top.width);assert.ok(arena.max>arena.min);assert.ok(top.x>=arena.min);assert.ok(top.x<=arena.max)}assert.ok(top.width>100)
 const miss=placeTowerBlock(top,top.x+top.width+1,.1,streak);assert.equal(miss.width,0);assert.equal(miss.streak,0);assert.equal(miss.grew,false)
})

test('tower speed grows gently at every floor and stays bounded for endless play',()=>{for(const base of [20,30,42]){assert.equal(towerSpeed(base,0),base);let previous=base;for(let floor=1;floor<10000;floor++){const speed=towerSpeed(base,floor);assert.ok(speed>previous);assert.ok(speed-previous<base*.023);assert.ok(speed<base*2);previous=speed}}})
