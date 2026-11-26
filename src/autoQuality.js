// Keeps the Godot house at a steady 30 fps on slow phones.
//
// Engine frames are paced at 30 fps (Engine.max_fps plus godotFrameGate), so a healthy engine
// frame interval is ~33 ms; on a 60 Hz display a missed frame shows up as 50 ms. When the mean
// interval of one-second windows stays above SLOW_MS for SUSTAIN_MS, the house steps down one
// rendering level. It never steps back up by itself (no oscillation between two settings); the
// level is remembered for this device and quality, so the next launch starts there. Picking a
// quality in the settings, or turning "Akıcılığı otomatik koru" off, starts over at level 0.
//
// Levels (what the page sends to Godot):
//   0  the chosen quality, full resolution
//   1  economy: no MSAA, no shadows, no live mirror, one lamp
//   2  economy, 82 % render resolution, only the room's own ceiling light inside
//   3  economy, 68 % render resolution
export const SLOW_MS=37
export const SUSTAIN_MS=4000
export const SETTLE_MS=5000
export const WINDOW_MS=1000
// Limit any single hitch's weight. Repeated frames this slow still lower the quality.
const MAX_FRAME_SAMPLE_MS=300
export const MAX_LEVEL=3
const SCALES=[1,1,.82,.68]
const ORDER=['economy','balanced','high']

export function effectiveRendering(quality='balanced',level=0){
 const chosen=ORDER.includes(quality)?quality:'balanced',step=Math.max(0,Math.min(MAX_LEVEL,Math.floor(Number(level)||0)))
 return {quality:step>=1?'economy':chosen,renderScale:SCALES[step],perfLevel:step}
}

// The next level that changes something (economy is already level 1's setting).
const looks=(quality,level)=>{const r=effectiveRendering(quality,level);return `${r.quality}:${r.renderScale}:${level>=2}`}
export function nextLevel(quality,level){
 let next=level+1
 while(next<MAX_LEVEL&&looks(quality,next)===looks(quality,level))next++
 return Math.min(next,MAX_LEVEL)
}

// Device hints for the very first launch: a phone this small starts at economy at once.
export function initialLevel({deviceMemory,hardwareConcurrency}={}){
 return (Number(deviceMemory)>0&&deviceMemory<=1)||(Number(hardwareConcurrency)>0&&hardwareConcurrency<=2)?1:0
}

const KEY='bizim-render-level'
export function readRenderLevel(storage,quality,hints){
 try{const saved=JSON.parse(storage?.getItem(KEY)||'null');if(saved&&saved.quality===quality&&Number.isInteger(saved.level))return Math.max(0,Math.min(MAX_LEVEL,saved.level))}catch{}
 return initialLevel(hints)
}
export function saveRenderLevel(storage,quality,level){
 try{storage?.setItem(KEY,JSON.stringify({quality,level,at:Date.now()}))}catch{/* private mode: this session only */}
}

// sample(at, intervalMs) is called once per engine frame. It returns the new level when it
// steps down, otherwise null. `at` is the frame's timestamp (ms, any monotonic clock).
export function createAutoQuality({quality='balanced',level=0,slowMs=SLOW_MS,sustainMs=SUSTAIN_MS,settleMs=SETTLE_MS,windowMs=WINDOW_MS}={}){
 const state={level,sum:0,count:0,slowTime:0,settledUntil:-Infinity}
 function settle(at){state.settledUntil=at+settleMs;state.sum=0;state.count=0;state.slowTime=0}
 function sample(at,interval){
  if(!Number.isFinite(at)||!Number.isFinite(interval)||interval<=0)return null
  if(at<state.settledUntil)return null
  state.sum+=Math.min(interval,MAX_FRAME_SAMPLE_MS);state.count++
  if(state.sum<windowMs)return null
  state.slowTime=state.sum/state.count>slowMs?state.slowTime+state.sum:0
  state.sum=0;state.count=0
  if(state.slowTime<sustainMs||state.level>=MAX_LEVEL)return null
  state.level=nextLevel(quality,state.level)
  settle(at)
  return state.level
 }
 return {sample,settle,get level(){return state.level}}
}
