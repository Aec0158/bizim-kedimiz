// Gate a same-origin Godot frame's requestAnimationFrame. Godot caps itself at 30 fps
// (Engine.max_fps) and on the web its limiter busy-waits on performance.now() for the rest of
// a 60/120 Hz display frame; the frame shares our main thread, so that spin starves timers and
// input. Delivering engine frames at most every ~33 ms leaves the limiter nothing to wait for
// (same 30 fps on screen), and while the house is hidden the frames are held entirely.
// The gate also sees every engine frame, so it reports their pacing (watchFrames) for the
// automatic quality steps (autoQuality.js) without any work inside the engine.
export const GODOT_FRAME_MS=1000/30
function gateOf(win){
 let gate=win.__bizimFrameGate
 if(!gate){const native=win.requestAnimationFrame.bind(win),cancel=win.cancelAnimationFrame.bind(win),pending=new Map(),held=new Map();let serial=0
  gate={hold:false,last:-Infinity,frameAt:-Infinity,onFrame:null,release(){this.hold=false;const list=[...held];held.clear();for(const [id,cb] of list)schedule(id,cb)}}
  const schedule=(id,cb)=>{const run=t=>{if(!pending.has(id))return;if(gate.hold){pending.delete(id);held.set(id,cb);return}if(t!==gate.last&&t-gate.last<GODOT_FRAME_MS-4){pending.set(id,native(run));return}pending.delete(id);gate.last=t
   // Several callbacks can share one engine frame: report the frame once, by its timestamp.
   if(t!==gate.frameAt){const previous=gate.frameAt;gate.frameAt=t;if(gate.onFrame&&previous>-Infinity)try{gate.onFrame(t-previous,t)}catch{}}
   cb(t)};pending.set(id,native(run))}
  win.requestAnimationFrame=cb=>{const id=--serial;if(gate.hold)held.set(id,cb);else schedule(id,cb);return id}
  win.cancelAnimationFrame=id=>{if(held.delete(id))return;if(pending.has(id)){cancel(pending.get(id));pending.delete(id)}else if(id>=0)cancel(id)}
  win.__bizimFrameGate=gate}
 return gate
}
export function holdFrames(win,hold){
 try{
  if(!win?.requestAnimationFrame)return
  const gate=gateOf(win)
  if(hold)gate.hold=true;else if(gate.hold)gate.release()
 }catch{/* Frame navigated or not yet same-origin: nothing to gate. */}
}
// listener(intervalMs, timestamp) once per delivered engine frame; returns an unsubscribe.
export function watchFrames(win,listener){
 try{
  if(!win?.requestAnimationFrame)return()=>{}
  const gate=gateOf(win);gate.onFrame=listener
  return()=>{if(gate.onFrame===listener)gate.onFrame=null}
 }catch{return()=>{}}
}
