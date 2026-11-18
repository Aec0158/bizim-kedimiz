import {test} from 'node:test'
import assert from 'node:assert/strict'
import {nextMove,replay,yarnPosition,serverNow,pendingInvite} from '../src/liveGames.js'
const session=kind=>({kind,host:'a',guest:'b',seed:42,createdAt:1000,startedAt:2000,moves:{}})
function play(s,uid,input,now=3000){const m=nextMove(s,uid,input,now);assert.ok(m);s.moves[m.key]=m.value}
test('XOX turn, occupied cell, win and immutable end',()=>{const s=session('xox');assert.equal(nextMove(s,'b',0,3000),null);for(const [uid,i] of [['a',0],['b',3],['a',1],['b',4],['a',2]])play(s,uid,i);assert.equal(replay(s).winner,'a');assert.equal(nextMove(s,'b',8,3000),null)})
test('XOX draw and duplicate cell',()=>{const s=session('xox');play(s,'a',0);assert.equal(nextMove(s,'b',0,3000),null);for(const [i,c] of [1,2,4,3,5,7,6,8].entries())play(s,i%2?'a':'b',c);assert.equal(replay(s).winner,null);assert.ok(replay(s).ended)})
test('tower overlaps, shares turns, ends on a miss',()=>{const s=session('tower');play(s,'a',35);assert.equal(replay(s).block.width,35);play(s,'b',100);assert.ok(replay(s).ended)})
test('race seed, synchronized slots and deadline',()=>{assert.deepEqual(yarnPosition(42,5),yarnPosition(42,5));assert.notDeepEqual(yarnPosition(42,5),yarnPosition(42,6));assert.equal(serverNow(900,2100),3000);const s=session('yarn');play(s,'a',null,2499);assert.equal(nextMove(s,'b',null,2499),null);play(s,'b',null,2500);assert.equal(nextMove(s,'a',null,22000),null);assert.equal(replay(s,22000).scores.b,1)})
test('invite expiry and closed sessions',()=>{const s={...session('xox'),startedAt:null};assert.ok(replay(s,121000).expired);s.closed={uid:'a',at:3000};assert.equal(nextMove(s,'a',0,3000),null)})
test('pending invite skips handled, started, closed and expired sessions',()=>{const invite={...session('xox'),startedAt:null};const sessions={a:invite,b:{...invite,closed:{uid:'a',at:3000}},c:{...invite,startedAt:2000}}
 assert.deepEqual(pendingInvite(sessions,'b',new Set(),3000),['a',invite])
 assert.equal(pendingInvite({a:invite},'b',new Set(['a']),3000),undefined)
 assert.equal(pendingInvite(sessions,'b',new Set(),121000),undefined)
 assert.deepEqual(pendingInvite({a:{...invite,guest:'c'},b:invite},'b',new Set(),3000),['b',invite])})
