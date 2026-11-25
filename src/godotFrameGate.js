// Gate a same-origin Godot frame's requestAnimationFrame. Godot caps itself at 30 fps
// (Engine.max_fps) and on the web its limiter busy-waits on performance.now() for the rest of
// a 60/120 Hz display frame; the frame shares our main thread, so that spin starves timers and
// input. Delivering engine frames at most every ~33 ms leaves the limiter nothing to wait for
// (same 30 fps on screen), and while the house is hidden the frames are held entirely.
export const GODOT_FRAME_MS=1000/30
export function holdFrames(win,hold){
 try{
  if(!win?.requestAnimationFrame)return
  let gate=win.__bizimFrameGate
  if(!gate){const native=win.requestAnimationFrame.bind(win),cancel=win.cancelAnimationFrame.bind(win),pending=new Map(),held=new Map();let serial=0
   gate={hold:false,last:-Infinity,release(){this.hold=false;const list=[...held];held.clear();for(const [id,cb] of list)schedule(id,cb)}}
   const schedule=(id,cb)=>{const run=t=>{if(!pending.has(id))return;if(gate.hold){pending.delete(id);held.set(id,cb);return}if(t!==gate.last&&t-gate.last<GODOT_FRAME_MS-4){pending.set(id,native(run));return}pending.delete(id);gate.last=t;cb(t)};pending.set(id,native(run))}
   win.requestAnimationFrame=cb=>{const id=--serial;if(gate.hold)held.set(id,cb);else schedule(id,cb);return id}
   win.cancelAnimationFrame=id=>{if(held.delete(id))return;if(pending.has(id)){cancel(pending.get(id));pending.delete(id)}else if(id>=0)cancel(id)}
   win.__bizimFrameGate=gate}
  if(hold)gate.hold=true;else if(gate.hold)gate.release()
 }catch{/* Frame navigated or not yet same-origin: nothing to gate. */}
}
