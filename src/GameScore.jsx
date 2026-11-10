import {useEffect,useRef,useState} from 'react'

export default function GameScore({value,label='puan'}){
 const digits=useRef(null),display=useRef(value),previous=useRef(value),serial=useRef(0),[pulse,setPulse]=useState(null)
 useEffect(()=>{
  const before=previous.current;previous.current=value
  if(value!==before)setPulse({id:++serial.current,delta:value-before})
  const node=digits.current;if(!node)return
  const format=n=>Math.round(n).toLocaleString('tr-TR')
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){display.current=value;node.textContent=format(value);return}
  const pop=node.animate?.([{transform:'scale(.83)',opacity:.6},{transform:'scale(1.08)',opacity:1,offset:.65},{transform:'scale(1)',opacity:1}],{duration:300,easing:'ease-out'});const from=display.current,start=performance.now();let frame
  const tick=now=>{const t=Math.min(1,(now-start)/280),eased=1-Math.pow(1-t,3);display.current=from+(value-from)*eased;node.textContent=format(display.current);if(t<1)frame=requestAnimationFrame(tick)}
  frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);pop?.cancel()}
 },[value])
 return <output className={`game-live-score ${label==='kat'?'floor-counter':''}`} aria-label={`${label==='kat'?'Kat':'Puan'}: ${value}`} aria-live="off" data-value={value}><span className="score-digits" aria-hidden="true" ref={digits}>{Math.round(display.current).toLocaleString('tr-TR')}</span>{label!=='kat'&&<span className="score-unit" aria-hidden="true">{label}</span>}{pulse?.delta>0&&<span key={`gain-${pulse.id}`} className="score-gain" aria-hidden="true">+{pulse.delta}</span>}</output>
}
