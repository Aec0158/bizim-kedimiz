import {lazy,Suspense,useState,useEffect,useRef} from 'react'
import GameScore from './GameScore.jsx'
import {PawMark} from './GameArt.jsx'
const WebGLScene=lazy(()=>import('./WebGLScene.jsx'))
// Every game uses one HUD slot, after the GPU canvas in DOM and paint order.
export default function GameScene({score=0,scoreLabel='puan',children,...props}){
 const [fontReady,setFontReady]=useState(false),[stamps,setStamps]=useState([]),[sparks,setSparks]=useState([]),serial=useRef(0),lastPoint=useRef(null),lastScore=useRef(score)
 useEffect(()=>{let alive=true;Promise.resolve(document.fonts?.load('32px Rye')).catch(()=>{}).then(()=>{if(alive)setFontReady(true)});return()=>{alive=false}},[])
 // A sparkle where the finger scored: the point that was just tapped, if it was recent.
 useEffect(()=>{const before=lastScore.current;lastScore.current=score;const p=lastPoint.current;if(score>before&&p&&performance.now()-p.at<700){const id=++serial.current;setSparks(s=>[...s.slice(-2),{id,x:p.x,y:p.y}])}},[score])
 // A paw print where the finger lands: instant, cheap touch feedback over the canvas.
 function stamp(e){if(e.target.tagName!=='CANVAS'||props.paused)return;const r=e.currentTarget.getBoundingClientRect(),id=++serial.current;lastPoint.current={x:e.clientX-r.left,y:e.clientY-r.top,at:performance.now()};setStamps(s=>[...s.slice(-2),{id,x:e.clientX-r.left,y:e.clientY-r.top,turn:(id*47%50)-25}])}
 return <div className="game-scene-stage" data-score-kind={scoreLabel} onPointerDown={stamp}><Suspense fallback={<div className="webgl-game" role="status">3D sahne hazırlanıyor…</div>}>{fontReady?<WebGLScene {...props}/>:<div className="webgl-game" role="status">Oyun hazırlanıyor…</div>}</Suspense><GameScore value={score} label={scoreLabel}/>{stamps.map(s=><span key={s.id} className="tap-stamp" style={{left:s.x,top:s.y,'--turn':`${s.turn}deg`}} onAnimationEnd={()=>setStamps(list=>list.filter(x=>x.id!==s.id))}><PawMark color="#ffffff"/></span>)}{sparks.map(s=><span key={s.id} className="hit-sparkle" style={{left:s.x,top:s.y}} aria-hidden="true" onAnimationEnd={e=>{if(e.target===e.currentTarget)setSparks(list=>list.filter(x=>x.id!==s.id))}}>{Array.from({length:8},(_,i)=><i key={i} style={{'--a':`${i*45}deg`}}/>)}</span>)}{children}</div>
}
