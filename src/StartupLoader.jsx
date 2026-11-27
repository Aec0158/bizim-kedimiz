import {useEffect} from 'react'
import {startupDataReady} from './startupProgress.js'
import './startup-loader.css'

export function useStartupData({pending,onboarding,ready}){
 useEffect(()=>{startupDataReady(!pending&&!onboarding&&ready)},[pending,onboarding,ready])
}
export function HomeLoading({state,error,onRetry,inline=false}){
 return <div className={inline?'home-loading home-loading-inline':'home-loading'} role="status"><p>{error||(inline?'3B ev hazırlanıyor':state.label)}</p><output>{state.percent}%</output><div role="progressbar" aria-label="Ev yükleniyor" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} className="startup-track"><i style={{width:state.percent+'%'}}/></div>{error&&<button onClick={onRetry}>Yeniden dene</button>}</div>
}
