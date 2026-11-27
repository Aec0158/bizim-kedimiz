import {CaretDown,Check,Eye,HouseLine,SquaresFour} from '@phosphor-icons/react'
import {useEffect,useRef,useState} from 'react'
import {useBackLayer} from './appBack.js'
import {WALL_SIDES} from './roomCatalog.js'

export default function EditorViewBar({eye,canUseEye,wall,onPlan,onEye,onWall}){
 const menu=useRef(null)
 const [open,setOpen]=useState(false)
 const close=()=>{if(menu.current)menu.current.open=false}
 useBackLayer(open,close,95)
 useEffect(()=>{
  if(!open)return
  const dismiss=e=>{if(!menu.current?.contains(e.target))close()}
  window.addEventListener('pointerdown',dismiss)
  return()=>window.removeEventListener('pointerdown',dismiss)
 },[open])
 return <div className="editor-viewbar">
  <div className="editor-view-modes" role="group" aria-label="Düzenleme görünümü">
   <button type="button" aria-pressed={!eye&&!wall} onClick={()=>{close();onPlan()}}><HouseLine size={16} aria-hidden="true"/>Oda planı</button>
   <button type="button" aria-pressed={eye} disabled={!canUseEye} title={canUseEye?undefined:'Göz hizası için 3B görünüm gerekir'} onClick={()=>{close();onEye()}}>
    <Eye size={16} aria-hidden="true"/>Göz hizası
   </button>
  </div>
  <details ref={menu} className="editor-walls" onToggle={e=>setOpen(e.currentTarget.open)} onKeyDown={e=>{
   if(e.key==='Escape'&&menu.current?.open){e.preventDefault();close();menu.current.querySelector('summary')?.focus()}
  }}>
   <summary aria-label="Duvar seç" className={wall?'wall-active':''}>
    <SquaresFour size={16} aria-hidden="true"/><span>{WALL_SIDES[wall]?.label||'Duvarlar'}</span><CaretDown size={12} aria-hidden="true"/>
   </summary>
   <nav aria-label="Duvar görünümü">
    {Object.entries(WALL_SIDES).map(([side,{label}])=><button key={side} type="button" aria-pressed={wall===side} onClick={()=>{
     close()
     onWall(side)
     menu.current.querySelector('summary')?.focus()
    }}><span>{label}</span>{wall===side&&<Check size={16} aria-hidden="true"/>}</button>)}
   </nav>
  </details>
 </div>
}
