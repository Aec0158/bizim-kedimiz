import {useLayoutEffect,useRef} from 'react'

// Animate the existing surface without remounting forms, games or the shared room.
export default function useScreenTransition(identity){
 const ref=useRef(null),previous=useRef(identity)
 useLayoutEffect(()=>{
  if(previous.current===identity)return
  previous.current=identity
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const animation=ref.current?.animate([{opacity:.35,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:230,easing:'cubic-bezier(.2,.75,.25,1)'})
  return()=>animation?.cancel()
 },[identity])
 return ref
}
