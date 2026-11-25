import {PawPrint} from '@phosphor-icons/react'
import {traceStartup} from './startupTrace.js'
import {useEffect,useState,useSyncExternalStore} from 'react'
import {startupSnapshot,subscribeStartup,startupStage,startupOnboarding,startupDataReady} from './startupProgress.js'
import {prepareHomeFiles} from './homeFiles.js'
import bundle from './godotBundle.json'
import './startup-loader.css'

export function useStartupData({pending,onboarding,ready}){
 useEffect(()=>{if(!pending){startupOnboarding(onboarding);startupDataReady(ready&&!onboarding)}},[pending,onboarding,ready])
}
export default function StartupLoader({children}){
 const state=useSyncExternalStore(subscribeStartup,startupSnapshot),[dismissed,setDismissed]=useState(false),[slow,setSlow]=useState(false),[minimum,setMinimum]=useState(false),[warm,setWarm]=useState(false),[finished,setFinished]=useState(false)
 useEffect(()=>{
  const timer=setTimeout(()=>setMinimum(true),450)
  prepareHomeFiles(bundle,{onProgress:p=>startupStage('files',p.totalBytes?p.loadedBytes/p.totalBytes:p.done/p.total)}).then(()=>{startupStage('files',1);setWarm(true)}).catch(()=>{})
  return()=>clearTimeout(timer)
 },[])
 useEffect(()=>{setSlow(false);const timer=setTimeout(()=>setSlow(true),20000);return()=>clearTimeout(timer)},[state.percent])
 useEffect(()=>{if(state.complete)setFinished(true)},[state.complete])
 const visible=!dismissed&&!finished&&!(minimum&&(state.complete||state.onboarding))
 return <>{children}{warm&&state.onboarding&&!state.complete&&<iframe title="Misket arka planda uyanıyor" src={'/godot/'+bundle.entry} style={{position:'fixed',width:1,height:1,left:-10,opacity:0,pointerEvents:'none'}} aria-hidden="true" tabIndex={-1}/>} {visible&&<div className="startup-loader" role="dialog" aria-modal="true" aria-label="Evimiz yükleniyor">
  <div className="startup-content"><div className="startup-wordmark"><span className="startup-brand-mark"><PawPrint size={18}/></span><span>bizim<b>kedimiz</b></span></div><div className="startup-portrait"><div className="startup-halo"/><img src="/brand/misket.png" alt="Oyundaki Misket" width="240" height="240"/><span className="startup-room-label">ORTAK EVİMİZ</span></div><div className="startup-copy"><span className="startup-eyebrow">İKİNİZİN KÜÇÜK DÜNYASI</span><h1>Birlikte, aynı evde.</h1><p>Misket ve sıcacık eviniz hazırlanıyor.</p></div><div className="startup-progress-head"><span role="status">{state.label}</span><output className="startup-percent">{state.percent}<small>%</small></output></div><div role="progressbar" aria-label="Açılış ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div><p className="startup-footnote">Bir pati, iki insan, paylaşılan bir hayat.</p>{slow&&<button onClick={()=>{traceStartup('continue');setDismissed(true)}}>Bağlantı yavaş, yine de devam et</button>}</div>
 </div>}</>
}

export function HomeLoading({state,error,onRetry}){
 return <div className="home-loading" role="status"><p>{error||state.label}</p><output>{state.percent}%</output><div role="progressbar" aria-label="Ev yükleniyor" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div>{error&&<button onClick={onRetry}>Yeniden dene</button>}</div>
}
