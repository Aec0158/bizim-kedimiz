import {PawPrint} from '@phosphor-icons/react'
import {traceStartup} from './startupTrace.js'
import {useEffect,useState,useSyncExternalStore} from 'react'
import {startupSnapshot,subscribeStartup,startupStage,startupOnboarding,startupDataReady} from './startupProgress.js'
import './startup-loader.css'

export function useStartupData({pending,onboarding,ready}){
 useEffect(()=>{if(!pending){startupOnboarding(onboarding);startupDataReady(ready&&!onboarding)}},[pending,onboarding,ready])
}
export default function StartupLoader({children}){
 const state=useSyncExternalStore(subscribeStartup,startupSnapshot)
 const [dismissed,setDismissed]=useState(false),[slow,setSlow]=useState(false),[finished,setFinished]=useState(false)
 useEffect(()=>{
  const offer=setTimeout(()=>setSlow(true),5000)
  const reveal=setTimeout(()=>setDismissed(true),10000)
  return()=>{clearTimeout(offer);clearTimeout(reveal)}
 },[])
 useEffect(()=>{if(state.complete||state.onboarding)setFinished(true)},[state.complete,state.onboarding])
 const visible=!dismissed&&!finished&&!state.complete&&!state.onboarding
 return <>{children}{visible&&<div className="startup-loader" role="dialog" aria-modal="true" aria-label="Evimiz yükleniyor">
  <div className="startup-content"><div className="startup-wordmark"><span className="startup-brand-mark"><PawPrint size={18}/></span><span>bizim<b>kedimiz</b></span></div><div className="startup-portrait"><div className="startup-halo"/><img src="/brand/misket.png" alt="Oyundaki Misket" width="240" height="240"/><span className="startup-room-label">ORTAK EVİMİZ</span></div><div className="startup-copy"><span className="startup-eyebrow">İKİNİZİN KÜÇÜK DÜNYASI</span><h1>Birlikte, aynı evde.</h1><p>Misket ve sıcacık eviniz hazırlanıyor.</p></div><div className="startup-progress-head"><span role="status">{state.label}</span><output className="startup-percent">{state.percent}<small>%</small></output></div><div role="progressbar" aria-label="Açılış ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div><p className="startup-footnote">Bir pati, iki insan, paylaşılan bir hayat.</p>{slow&&<button onClick={()=>{traceStartup('continue');setDismissed(true)}}>Bağlantı yavaş, yine de devam et</button>}</div>
 </div>}</>
}

export function HomeLoading({state,error,onRetry}){
 return <div className="home-loading" role="status"><p>{error||state.label}</p><output>{state.percent}%</output><div role="progressbar" aria-label="Ev yükleniyor" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div>{error&&<button onClick={onRetry}>Yeniden dene</button>}</div>
}
