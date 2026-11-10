import {lazy,Suspense} from 'react'
import GameScore from './GameScore.jsx'
const WebGLScene=lazy(()=>import('./WebGLScene.jsx'))
// Every game uses one HUD slot, after the GPU canvas in DOM and paint order.
export default function GameScene({score=0,scoreLabel='puan',children,...props}){
 return <div className="game-scene-stage" data-score-kind={scoreLabel}><Suspense fallback={<div className="webgl-game" role="status">3D sahne hazırlanıyor…</div>}><WebGLScene {...props}/></Suspense><GameScore value={score} label={scoreLabel}/>{children}</div>
}
