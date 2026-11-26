import test from 'node:test'
import assert from 'node:assert/strict'
import {holdFrames,watchFrames,GODOT_FRAME_MS} from '../src/godotFrameGate.js'
// A fake 60 Hz window: flush() runs one display frame.
function fakeWindow(){let queue=[],id=0,now=0;return {requestAnimationFrame(cb){queue.push([++id,cb]);return id},cancelAnimationFrame(x){queue=queue.filter(([i])=>i!==x)},flush(){now+=1000/60;const run=queue;queue=[];for(const [,cb] of run)cb(now)},get waiting(){return queue.length}}}
test('engine frames are paced to about 30 fps, and callbacks of one frame all run',()=>{
 const win=fakeWindow();holdFrames(win,false);let a=0,b=0
 const loopA=()=>{a++;win.requestAnimationFrame(loopA)},loopB=()=>{b++;win.requestAnimationFrame(loopB)}
 win.requestAnimationFrame(loopA);win.requestAnimationFrame(loopB)
 for(let i=0;i<60;i++)win.flush()
 assert.ok(a>=29&&a<=31,`a=${a}`);assert.equal(a,b);assert.ok(GODOT_FRAME_MS>33&&GODOT_FRAME_MS<34)
})
test('held frames do not run until released; cancel works while held',()=>{
 const win=fakeWindow();holdFrames(win,false);let runs=0
 const loop=()=>{runs++;win.requestAnimationFrame(loop)};win.requestAnimationFrame(loop)
 for(let i=0;i<4;i++)win.flush();const before=runs;assert.ok(before>0)
 holdFrames(win,true);for(let i=0;i<30;i++)win.flush();assert.ok(runs-before<=1,'at most the in-flight frame runs')
 const stopped=runs,cancelled=win.requestAnimationFrame(()=>{throw new Error('cancelled frame ran')});win.cancelAnimationFrame(cancelled)
 holdFrames(win,false);for(let i=0;i<6;i++)win.flush();assert.ok(runs>stopped)
})
test('a broken or missing window is ignored',()=>{assert.doesNotThrow(()=>holdFrames(null,true));assert.doesNotThrow(()=>holdFrames({get requestAnimationFrame(){throw new Error('cross-origin')}},true))})
test('every delivered engine frame is reported once with its interval',()=>{
 const win=fakeWindow(),seen=[];holdFrames(win,false)
 const stop=watchFrames(win,(ms,t)=>seen.push([ms,t]))
 const loopA=()=>win.requestAnimationFrame(loopA),loopB=()=>win.requestAnimationFrame(loopB)
 win.requestAnimationFrame(loopA);win.requestAnimationFrame(loopB)
 for(let i=0;i<60;i++)win.flush()
 assert.ok(seen.length>=28&&seen.length<=31,`frames=${seen.length}`)
 for(const [ms] of seen)assert.ok(Math.abs(ms-1000/30)<1,`interval ${ms}`)
 stop();const count=seen.length;for(let i=0;i<10;i++)win.flush();assert.equal(seen.length,count)
 assert.doesNotThrow(()=>watchFrames(null,()=>{})())
})
