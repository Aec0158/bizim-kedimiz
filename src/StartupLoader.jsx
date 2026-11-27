import {useEffect} from 'react'
import {startupDataReady} from './startupProgress.js'
import './startup-loader.css'

export function useStartupData({pending,onboarding,ready}){
 useEffect(()=>{startupDataReady(!pending&&!onboarding&&ready)},[pending,onboarding,ready])
}
export function HomeLoading({state,error,onRetry,onCompatible}){
 return <div className="home-loading">
  <p role="status">{error||'3B oda hazırlanıyor…'}</p>
  {error?<div className="home-loading-actions"><button onClick={onRetry}>Yeniden dene</button>{onCompatible&&<button onClick={onCompatible}>Çizgisel görünümü aç</button>}</div>:
   <div role="progressbar" aria-label="Ev yükleniyor" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div>}
 </div>
}
