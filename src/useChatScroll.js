import {useCallback,useEffect,useRef,useState} from 'react'

const NEAR_BOTTOM=72
const messageKey=messages=>{
 const last=messages.at(-1)
 return last ? `${last.id||''}:${last.at||''}:${messages.length}` : 'empty'
}

export default function useChatScroll(active,messages=[]){
 const containerRef=useRef(null)
 const atBottom=useRef(true)
 const restoreOffset=useRef(null)
 const lastKey=useRef(messageKey(messages))
 const [unread,setUnread]=useState(0)

 const jumpToLatest=useCallback((behavior='smooth')=>{
  const element=containerRef.current
  if(!element)return
  element.scrollTo({top:element.scrollHeight,behavior})
  atBottom.current=true
  setUnread(0)
 },[])

 const prepareForOlder=useCallback(()=>{
  const element=containerRef.current
  if(element)restoreOffset.current=element.scrollHeight-element.scrollTop
 },[])

 useEffect(()=>{
  if(!active)return
  setUnread(0)
  const first=requestAnimationFrame(()=>{
   jumpToLatest('auto')
   requestAnimationFrame(()=>jumpToLatest('auto'))
  })
  return()=>cancelAnimationFrame(first)
 },[active,jumpToLatest])

 useEffect(()=>{
  if(!active)return
  const element=containerRef.current
  if(!element)return
  const updatePosition=()=>{
   atBottom.current=element.scrollHeight-element.scrollTop-element.clientHeight<NEAR_BOTTOM
   if(atBottom.current)setUnread(0)
  }
  element.addEventListener('scroll',updatePosition,{passive:true})
  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(()=>{
   if(atBottom.current)jumpToLatest('auto')
  }) : null
  observer?.observe(element)
  updatePosition()
  return()=>{element.removeEventListener('scroll',updatePosition);observer?.disconnect()}
 },[active,jumpToLatest])

 useEffect(()=>{
  const nextKey=messageKey(messages)
  if(nextKey===lastKey.current)return
  lastKey.current=nextKey
  if(!active)return
  const element=containerRef.current
  if(!element)return
  requestAnimationFrame(()=>{
   if(restoreOffset.current!==null){
    element.scrollTop=Math.max(0,element.scrollHeight-restoreOffset.current)
    restoreOffset.current=null
   }else if(atBottom.current)jumpToLatest('smooth')
   else setUnread(value=>value+1)
  })
 },[active,jumpToLatest,messages])

 return {containerRef,jumpToLatest,prepareForOlder,unread}
}
