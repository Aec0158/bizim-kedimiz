import GameScene from './GameScene.jsx'
import { useEffect, useRef, useState } from 'react'
import { overlapBlock } from './stacking.js'
export default function StackGame({ difficulty, onFinish }) {
 const [tower,setTower]=useState([{x:30,width:40}]),[ended,setEnded]=useState(false),[hint,setHint]=useState('Hizala ve dokun!'),[paused,setPaused]=useState(false)
 const offcuts=useRef([])
 const moving=useRef(null),motion=useRef({x:0,direction:1}),blocks=useRef([{x:30,width:40}]),over=useRef(false),pause=useRef(false)
 const tuning={easy:[20,2],normal:[30,1.2],hard:[42,.6]}[difficulty]
 useEffect(()=>{
 let frame,last
 const tick=time=>{
  if(last!==undefined&&!over.current&&!pause.current){const previous=blocks.current.at(-1),limit=100-previous.width;let x=motion.current.x+motion.current.direction*Math.min((time-last)/1000,.05)*(tuning[0]+Math.min(blocks.current.length,80)*.5);if(x>limit){x=limit;motion.current.direction=-1}if(x<0){x=0;motion.current.direction=1}motion.current.x=x;if(moving.current)moving.current.style.left=`${x}%`}
  last=time;frame=requestAnimationFrame(tick)
 };frame=requestAnimationFrame(tick)
 const visibility=()=>{if(document.hidden){pause.current=true;setPaused(true)}}
 document.addEventListener('visibilitychange',visibility)
 return()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',visibility)}
 },[difficulty])
 function drop(){
 if(over.current||pause.current)return
 const previous=blocks.current.at(-1),x=motion.current.x
 const next=overlapBlock(previous,x,tuning[1])
 if(!next.perfect){const cutX=x<previous.x?x:next.width>0?next.x+next.width:x;offcuts.current=[...offcuts.current.slice(-5),{id:'cut-'+height.current,x:(cutX+(previous.width-next.width)/2-50)/7,y:Math.min(blocks.current.length,10)*.65+.3,z:0,w:(previous.width-next.width)/7,h:.65,d:3.8,color:'#df9a81',falling:true,direction:x<previous.x?-3:3}]}
 if(next.width<=0){over.current=true;setEnded(true);setHint('Kule tamamlandı!');onFinish(Math.min(100000,height.current*10));return}
 blocks.current=[...blocks.current,next].slice(-100);setTower([...blocks.current]);
 // Keep height independent of the visible tower so there is no round limit.
 height.current++;setHeight(height.current)
 motion.current={x:height.current%2?100-next.width:0,direction:height.current%2?-1:1}
 if(moving.current)moving.current.style.left=`${motion.current.x}%`
 setHint(next.perfect?'Mükemmel hizalama! ✨':'Bir kat daha!')
 }
 const height=useRef(0),[displayHeight,setHeight]=useState(0)
 return <section className="stack-game"><p><b>{displayHeight} kat</b> · Süre sınırı yok</p><GameScene stack paused={paused} onHit={drop} items={()=>[...offcuts.current,...blocks.current.slice(-10).map((b,i,visible)=>({id:'layer-'+(height.current-visible.length+i),x:(b.x+b.width/2-50)/7,y:i*.65,z:0,w:b.width/7,h:.65,d:3.8,color:`hsl(${(height.current-visible.length+i)*19+165},48%,60%)`,enabled:false})),...(!over.current?[{id:'moving',x:(motion.current.x+blocks.current.at(-1).width/2-50)/7,y:Math.min(blocks.current.length,10)*.65+.3,z:0,w:blocks.current.at(-1).width/7,h:.65,d:3.8,color:'#df9a81'}]:[])]}/><p role="status">{hint}</p>{!ended&&<button className="primary-button" onClick={()=>{pause.current=!pause.current;setPaused(pause.current)}}>{paused?'Devam et':'Duraklat'}</button>}</section>
}
