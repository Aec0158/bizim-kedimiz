import GameScene from './GameScene.jsx'
import {useEffect,useRef,useState} from 'react'
import {ArrowFatDown,Pause,Play} from '@phosphor-icons/react'
import {placeTowerBlock,towerArena,towerSpeed} from './stacking.js'
import {TOWER_TUNING,towerScore} from './arcadeRules.js'

// `hold` keeps the brick still during the start countdown (same as a pause).
export default function StackGame({difficulty,onFinish,hold=false,onFloors,onReady}){
 const [ended,setEnded]=useState(false),[hint,setHint]=useState('Hizala ve dokun!'),[paused,setPaused]=useState(false),[displayHeight,setHeight]=useState(0),[displayStreak,setStreak]=useState(0),[perfectEvent,setPerfectEvent]=useState(0)
 const offcuts=useRef([]),motion=useRef({x:0,direction:1}),blocks=useRef([{x:30,width:40}]),over=useRef(false),pause=useRef(false),height=useRef(0),streak=useRef(0),holdRef=useRef(hold)
 holdRef.current=hold
 useEffect(()=>{onFloors?.(displayHeight)},[displayHeight])
 const tuning=TOWER_TUNING[difficulty]
 useEffect(()=>{
  let frame,last
  const tick=time=>{
   if(last!==undefined&&!over.current&&!pause.current&&!holdRef.current){const top=blocks.current.at(-1),arena=towerArena(top.width);let x=motion.current.x+motion.current.direction*Math.min((time-last)/1000,.05)*towerSpeed(tuning[0],height.current)*(arena.size/100);if(x>arena.max){x=arena.max;motion.current.direction=-1}if(x<arena.min){x=arena.min;motion.current.direction=1}motion.current.x=x}
   last=time;frame=requestAnimationFrame(tick)
  };frame=requestAnimationFrame(tick)
  const visibility=()=>{if(document.hidden){pause.current=true;setPaused(true)}}
  document.addEventListener('visibilitychange',visibility)
  return()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility)}
 },[difficulty])
 function drop(){
  if(over.current||pause.current||holdRef.current)return
  const previous=blocks.current.at(-1),x=motion.current.x,next=placeTowerBlock(previous,x,tuning[1]*(towerArena(previous.width).size/100),streak.current),unit=Math.max(7,previous.width/9.8)
  if(next.perfect)setPerfectEvent(n=>n+1)
  streak.current=next.streak;setStreak(next.streak)
  if(!next.perfect){const cutX=x<previous.x?x:next.width>0?next.x+next.width:x;offcuts.current=[...offcuts.current.slice(-5),{id:'cut-'+height.current,x:(cutX+next.cutWidth/2-50)/unit,y:Math.min(blocks.current.length,10)*.65+.3,z:0,w:next.cutWidth/unit,h:.65,d:3.8,color:'#df9a81',model:'stack/stack_falling',falling:true,direction:x<previous.x?-3:3}]}
  if(next.width<=0){over.current=true;setEnded(true);setHint('Kule yıkıldı!');onFinish(towerScore(height.current));return}
  blocks.current=[...blocks.current,{x:next.x,width:next.width,grew:next.grew,perfect:next.perfect}].slice(-100)
  height.current++;setHeight(height.current)
  const arena=towerArena(next.width);motion.current={x:height.current%2?arena.max:arena.min,direction:height.current%2?-1:1}
  setHint(next.grew?'Mükemmel seri! Tuğla %10 büyüdü.':next.perfect?`Mükemmel! ${next.streak}/3 · Büyümeye bir adım daha.`:'Bir kat daha!')
 }
 function sceneItems(){const top=blocks.current.at(-1),unit=Math.max(7,top.width/9.8);return [...offcuts.current,...blocks.current.slice(-10).map((b,i,visible)=>({id:'layer-'+(height.current-visible.length+i),x:(b.x+b.width/2-50)/unit,y:i*.65,z:0,w:b.width/unit,model:'stack/stack_block_'+['sky','rose','gold'][((height.current-visible.length+i)%3+3)%3],perfect:b.perfect,grew:b.grew,h:.65,d:3.8,color:`hsl(${(height.current-visible.length+i)*19+165},48%,60%)`,enabled:false})),...(!over.current?[{id:'moving',model:'stack/stack_block_'+['sky','rose','gold'][height.current%3],x:(motion.current.x+top.width/2-50)/unit,y:Math.min(blocks.current.length,10)*.65+.3,z:0,w:top.width/unit,h:.65,d:3.8,color:'#df9a81'}]:[])]}
 return <section className="stack-game" style={{'--climb':Math.min(displayHeight,60)}} data-floors={displayHeight} data-perfect-streak={displayStreak} data-block-width={blocks.current.at(-1).width}><p>Süre sınırı yok{displayStreak>0&&<span className={`perfect-streak ${displayStreak>=3?'growth-active':''}`}> · {displayStreak}× mükemmel{displayStreak>=3?' · %10 büyüme':''}</span>}</p><GameScene score={displayHeight} scoreLabel="kat" onReady={onReady} stack paused={paused||ended} onHit={drop} items={sceneItems}>{perfectEvent>0&&<span key={`stars-${perfectEvent}`} className="tower-perfect-stars" aria-hidden="true">{Array.from({length:7},(_,i)=><i key={i} style={{'--dx':`${Math.cos(i*Math.PI*2/7)*85}px`,'--dy':`${Math.sin(i*Math.PI*2/7)*65}px`,'--turn':`${i*45}deg`}}>✦</i>)}</span>}{perfectEvent>0&&<span key={`flash-${perfectEvent}`} className="tower-perfect-flash" aria-hidden="true"><i/><b>{displayStreak>=3?`Süper seri ×${displayStreak}`:'Tam isabet!'}</b></span>}{displayStreak>=3&&<span key={displayHeight} className="tower-growth-effect" aria-hidden="true">+%10 genişlik</span>}</GameScene><p role="status">{hint}</p>{!ended&&<div className="tower-controls"><button className="primary-button tower-drop" disabled={paused||hold} onClick={drop}><ArrowFatDown size={16} weight="fill" aria-hidden="true"/>Tuğlayı bırak</button><button className="primary-button tower-pause" onClick={()=>{pause.current=!pause.current;setPaused(pause.current)}}>{paused?<Play size={14} weight="fill" aria-hidden="true"/>:<Pause size={14} weight="fill" aria-hidden="true"/>}{paused?'Devam et':'Duraklat'}</button></div>}</section>
}
