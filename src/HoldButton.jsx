import {useEffect,useRef} from 'react'

export default function HoldButton({onAction,onStart,children,...props}){
 const action=useRef(onAction),start=useRef(onStart),timer=useRef(null),held=useRef(false),pointer=useRef(false)
 action.current=onAction;start.current=onStart
 function stop(){clearTimeout(timer.current);held.current=false}
 function begin(){if(held.current)return;held.current=true;start.current?.();action.current();const repeat=()=>{if(!held.current)return;action.current();timer.current=setTimeout(repeat,110)};timer.current=setTimeout(repeat,300)}
 useEffect(()=>{const hidden=()=>{if(document.hidden)stop()};window.addEventListener('blur',stop);document.addEventListener('visibilitychange',hidden);return()=>{stop();window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',hidden)}},[])
 return <button {...props} className="hold-move-button" onPointerDown={e=>{if(e.button!==0)return;pointer.current=true;e.currentTarget.setPointerCapture(e.pointerId);begin()}} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onBlur={stop} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)begin()}}} onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();stop()}}} onClick={()=>{if(pointer.current){pointer.current=false;return}start.current?.();action.current()}}>{children}</button>
}
