import {useEffect,useRef,useState} from 'react'
import {ArrowClockwise,ArrowCounterClockwise,Cube} from '@phosphor-icons/react'
import {avatarPalette} from './characterModel.js'
import CharacterPortrait from './CharacterPortrait.jsx'
import bundle from './godotBundle.json'

export default function CharacterPreview({look}) {
 const frame=useRef(null)
 const [active,setActive]=useState(false),[ready,setReady]=useState(false),[painted,setPainted]=useState(false)
 const [angle,setAngle]=useState(0),[failed,setFailed]=useState(false)
 useEffect(()=>{
  if(!active)return
  const fail=()=>{setFailed(true);setPainted(false);setReady(false)}
  const timeout=setTimeout(fail,60000)
  const receive=event=>{
   if(event.source!==frame.current?.contentWindow||event.origin!==location.origin||event.data?.type!=='bizim-3d')return
   if(event.data.action==='ready')setReady(true)
   if(event.data.action==='avatar-preview'){clearTimeout(timeout);setPainted(true)}
   if(event.data.action==='error'){clearTimeout(timeout);fail()}
  }
  window.addEventListener('message',receive)
  return()=>{clearTimeout(timeout);window.removeEventListener('message',receive)}
 },[active])
 useEffect(()=>{
  if(ready)frame.current?.contentWindow?.postMessage({type:'bizim-state',payload:{avatarPreview:true,look:avatarPalette(look),angle,quality:'economy'}},location.origin)
 },[ready,look,angle])
 return <div className="character-stage">
  <div className="character-stage-model">
   {!painted&&<CharacterPortrait look={look} size={125}/>}
   {active&&!failed&&<iframe ref={frame} title="Karakterin 3B önizlemesi" tabIndex={-1}
    data-painted={painted} src={'/godot/'+bundle.entry+'?preview=avatar'}/>}
  </div>
  {painted?<div className="character-stage-actions">
   <button type="button" aria-label="Karakteri sola döndür" onClick={()=>setAngle(value=>value-Math.PI/4)}><ArrowCounterClockwise size={18}/></button>
   <button type="button" aria-label="Karakteri sağa döndür" onClick={()=>setAngle(value=>value+Math.PI/4)}><ArrowClockwise size={18}/></button>
  </div>:<p className="character-stage-actions">
   {!active?<button type="button" onClick={()=>setActive(true)}><Cube size={17}/>3B önizleme</button>:
    <span role="status">{failed?'3B önizleme açılamadı.':'3B önizleme hazırlanıyor…'}</span>}
  </p>}
 </div>
}
