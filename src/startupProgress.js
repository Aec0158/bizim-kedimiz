import {traceStartup} from './startupTrace.js'
traceStartup('data',0);traceStartup('files',0)
// Progress represents completed work, never elapsed time. Unknown-length files
// remain at their last known byte count until their response finishes.
export const weights={data:10,files:55,engine:15,scene:20,rooms:0}
const listeners=new Set(),stages=Object.fromEntries(Object.keys(weights).map(key=>[key,0]))
let state={percent:0,label:'Evimiz hazırlanıyor',complete:false,onboarding:false,dataReady:false}
export const startupSnapshot=()=>state
export function subscribeStartup(listener){listeners.add(listener);return()=>listeners.delete(listener)}
function publish(update){if(Object.entries(update).every(([key,value])=>Object.is(state[key],value)))return;state={...state,...update};for(const listener of listeners)listener()}
export function startupStage(stage,value){
 if(stage==='fallback'){traceStartup('fallback');publish({complete:true});return}
 if(!(stage in weights))return
 if(value===1&&stages[stage]!==1){traceStartup(stage,1);if(stage==='scene')traceStartup('rooms',0)}
 stages[stage]=Math.max(stages[stage],Math.min(1,Math.max(0,value)))
 const percent=Math.floor(Object.entries(weights).reduce((sum,[key,weight])=>sum+weight*stages[key],0))
 const label=stages.data<1?'Evimiz hazırlanıyor':stages.files<1?'Evimiz hazırlanıyor':stages.engine<1?'Misket uyanıyor':stages.scene<1?'Oda hazırlanıyor':'Evimiz hazır'
 publish({percent:Math.max(state.percent,percent),label,complete:percent===100})
}
export function startupOnboarding(value){publish({onboarding:value})}

export function startupEngineStart(countBoot=false){
 stages.engine=0;stages.scene=0;stages.rooms=0
 if(countBoot)traceStartup('restart');traceStartup('engine',0);traceStartup('scene',0);publish({percent:Math.floor(weights.data*stages.data+weights.files*stages.files),complete:false,label:'Misket uyanıyor'})
}

export function startupSceneStart(){stages.scene=0;traceStartup('scene',0);publish({percent:Math.floor(weights.data*stages.data+weights.files*stages.files+weights.engine*stages.engine),complete:false,label:'Oda hazırlanıyor'})}

export function startupDataReady(ready){publish({dataReady:ready});if(ready)startupStage('data',1)}
