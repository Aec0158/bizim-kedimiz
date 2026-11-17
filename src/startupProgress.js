// Progress represents completed work, never elapsed time. Unknown-length files
// remain at their last known byte count until their response finishes.
export const weights={data:10,files:55,engine:15,scene:10,rooms:10}
const listeners=new Set(),stages=Object.fromEntries(Object.keys(weights).map(key=>[key,0]))
let state={percent:0,label:'Evimiz hazırlanıyor',complete:false,onboarding:false,dataReady:false}
export const startupSnapshot=()=>state
export function subscribeStartup(listener){listeners.add(listener);return()=>listeners.delete(listener)}
function publish(update){state={...state,...update};for(const listener of listeners)listener()}
export function startupStage(stage,value){
 if(stage==='fallback'){publish({complete:true});return}
 if(!(stage in weights))return
 stages[stage]=Math.max(stages[stage],Math.min(1,Math.max(0,value)))
 const percent=Math.floor(Object.entries(weights).reduce((sum,[key,weight])=>sum+weight*stages[key],0))
 const label=stages.data<1?'Evimiz hazırlanıyor':stages.files<1?'Evimiz hazırlanıyor':stages.engine<1?'Misket uyanıyor':stages.scene<1?'Salon hazırlanıyor':'Odalar düzenleniyor'
 publish({percent:Math.max(state.percent,percent),label,complete:percent===100,dataReady:stages.data===1})
}
export function startupOnboarding(value){publish({onboarding:value})}
