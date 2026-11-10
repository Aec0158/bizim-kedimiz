import {lazy,Suspense,useState,useEffect} from 'react'
import GameScore from './GameScore.jsx'
const WebGLScene=lazy(()=>import('./WebGLScene.jsx'))
// Every game uses one HUD slot, after the GPU canvas in DOM and paint order.
export default function GameScene({score=0,scoreLabel='puan',children,...props}){
 const [fontReady,setFontReady]=useState(false)
 useEffect(()=>{let alive=true;Promise.resolve(document.fonts?.load('32px Rye')).catch(()=>{}).then(()=>{if(alive)setFontReady(true)});return()=>{alive=false}},[])
 return <div className="game-scene-stage" data-score-kind={scoreLabel}><Suspense fallback={<div className="webgl-game" role="status">3D sahne hazırlanıyor…</div>}>{fontReady?<WebGLScene {...props}/>:<div className="webgl-game" role="status">Oyun hazırlanıyor…</div>}</Suspense><GameScore value={score} label={scoreLabel}/>{children}</div>
}
