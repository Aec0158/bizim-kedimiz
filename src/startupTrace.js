// Only allowlisted lifecycle names and numeric/boolean values reach device storage.
const key='bizim-startup-log'
const allowed=new Set(['start','mount','unmount','restart','continue','hidden','visible','pageshow','data','files','engine','scene','rooms','fallback','timeout'])
let current
export function readStartupLogs(storage=globalThis.localStorage){try{const logs=JSON.parse(storage.getItem(key)||'[]');return Array.isArray(logs)?logs.filter(log=>log&&Number.isFinite(log.at)&&Array.isArray(log.events)&&log.events.every(e=>e&&allowed.has(e.event)&&Number.isFinite(e.ms))).slice(-3):[]}catch{return []}}
export function traceStartup(event,value){
 if(!allowed.has(event))return
 if(!current)current={at:Date.now(),mounts:0,restarts:0,continued:false,events:[]}
 if(event==='mount')current.mounts++
 if(event==='restart')current.restarts++
 if(event==='continue')current.continued=true
 const entry={event,ms:Date.now()-current.at}
 if(typeof value==='number'||typeof value==='boolean')entry.value=value
 current.events.push(entry);if(current.events.length>150)current.events.splice(50,current.events.length-150)
 try{const logs=readStartupLogs();if(logs.at(-1)?.at===current.at)logs.pop();localStorage.setItem(key,JSON.stringify([...logs,current].slice(-3)))}catch{}
}
traceStartup('start')

if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>traceStartup(document.hidden?'hidden':'visible'))
if(typeof window!=='undefined')window.addEventListener('pageshow',e=>traceStartup('pageshow',e.persisted))
