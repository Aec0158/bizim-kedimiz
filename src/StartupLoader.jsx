import {useEffect,useState,useSyncExternalStore} from 'react'
import {startupSnapshot,subscribeStartup,startupStage,startupOnboarding} from './startupProgress.js'
import {prepareHomeFiles} from './homeFiles.js'
import bundle from './godotBundle.json'
import './startup-loader.css'

export function useStartupData({pending,onboarding,ready}){
 useEffect(()=>{if(!pending){startupOnboarding(onboarding);if(ready||onboarding)startupStage('data',1)}},[pending,onboarding,ready])
}
export default function StartupLoader({children}){
 const state=useSyncExternalStore(subscribeStartup,startupSnapshot),[dismissed,setDismissed]=useState(false),[slow,setSlow]=useState(false),[minimum,setMinimum]=useState(false),[warm,setWarm]=useState(false)
 useEffect(()=>{
  const timer=setTimeout(()=>setMinimum(true),450)
  prepareHomeFiles(bundle,{onProgress:p=>startupStage('files',p.totalBytes?p.loadedBytes/p.totalBytes:p.done/p.total)}).then(()=>{startupStage('files',1);setWarm(true)}).catch(()=>{})
  return()=>clearTimeout(timer)
 },[])
 useEffect(()=>{setSlow(false);const timer=setTimeout(()=>setSlow(true),20000);return()=>clearTimeout(timer)},[state.percent])
 const visible=!dismissed&&!(minimum&&(state.complete||state.onboarding))
 return <>{children}{warm&&state.onboarding&&!state.complete&&<iframe title="Misket arka planda uyanıyor" src={'/godot/'+bundle.entry} style={{position:'fixed',width:1,height:1,left:-10,opacity:0,pointerEvents:'none'}} aria-hidden="true" tabIndex={-1}/>} {visible&&<div className="startup-loader" role="dialog" aria-modal="true" aria-label="Evimiz yükleniyor">
  <div className="startup-content"><img src="/cat-icon.svg" alt="Misket" width="140" height="140"/><p>Bizim Kedimiz</p><h1>Yükleniyor…</h1><output className="startup-percent">{state.percent}<small>%</small></output><div role="progressbar" aria-label="Açılış ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div><p role="status">{state.label}</p>{slow&&<button onClick={()=>setDismissed(true)}>Bağlantı yavaş, yine de devam et</button>}</div>
 </div>}</>
}
