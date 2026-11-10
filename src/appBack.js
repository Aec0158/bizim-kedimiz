import {useLayoutEffect,useRef,useState} from 'react'

const layers=new Set()
export function createBackTrail(initial){
 let current=initial,previous=[]
 return {
  canBack:()=>previous.length>0,
  visit(next){if(JSON.stringify(current)===JSON.stringify(next))return;previous=[...previous,current].slice(-100);current=next},
  back(){const next=previous.pop();if(next===undefined)return null;current=next;return next},
 }
}
export function useBackLayer(enabled,onBack,priority=10,selector=null){
 const callback=useRef(onBack);callback.current=onBack
 useLayoutEffect(()=>{if(!enabled)return;const layer={priority,visible:()=>!selector||!!document.querySelector(selector)?.getClientRects().length,back:()=>callback.current()};layers.add(layer);return()=>layers.delete(layer)},[enabled,priority,selector])
}
export function useSectionBack(value,setValue,initial,selector=null){
 const trail=useRef(null);if(!trail.current)trail.current=createBackTrail(initial)
 const [canBack,setCanBack]=useState(false)
 useLayoutEffect(()=>{trail.current.visit(value);setCanBack(trail.current.canBack())},[value])
 useBackLayer(canBack,()=>{setValue(trail.current.back()??initial);setCanBack(trail.current.canBack())},10,selector)
}
export function useAppBack(route,onRestore){
 const trail=useRef(null),restore=useRef(onRestore),url=useRef(location.href)
 restore.current=onRestore;url.current=location.href
 if(!trail.current)trail.current=createBackTrail(route)
 useLayoutEffect(()=>trail.current.visit(route),[JSON.stringify(route)])
 useLayoutEffect(()=>{
  const guard=()=>history.pushState({...history.state,bizimBackGuard:true},'',url.current)
  if(!history.state?.bizimBackGuard)guard()
  const back=()=>{
   // Keep one same-document boundary behind the app, including its home screen.
   guard()
   const layer=[...layers].filter(layer=>layer.visible()).sort((a,b)=>b.priority-a.priority)[0]
   if(layer){layer.back();return}
   const details=[...document.querySelectorAll('details[open]')].find(e=>e.getClientRects().length);if(details){details.open=false;return}
   const previous=trail.current.back();if(previous)restore.current(previous)
  }
  window.addEventListener('popstate',back);return()=>window.removeEventListener('popstate',back)
 },[])
}
