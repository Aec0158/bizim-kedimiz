import {useEffect,useState} from 'react'
import {db} from './firebase.js'
import {ref,onValue,onDisconnect,set,serverTimestamp} from 'firebase/database'
import {presenceLabel,unreadCount} from './chatModel.js'
export default function useChatPresence(room,uid,members,messages) {
 const [presence,setPresence]=useState({}),[reads,setReads]=useState({}),[clock,setClock]=useState(Date.now())
 const partner=Object.values(members||{}).find(id=>id!==uid)
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),30000);return()=>clearInterval(timer)},[])
 useEffect(()=>{
  if(!db||!room||!uid||!Object.values(members||{}).includes(uid))return
  let alive=true,connected=false
  const target=ref(db,`rooms/${room}/presence/${uid}`)
  const offline={online:false,lastSeen:serverTimestamp()}
  const publish=async()=>{if(!connected)return;try{await onDisconnect(target).set(offline);if(alive)await set(target,{online:document.visibilityState==='visible',lastSeen:serverTimestamp()})}catch{}}
  const stop=onValue(ref(db,'.info/connected'),snap=>{connected=snap.val()===true;publish()})
  const stops=[onValue(ref(db,`rooms/${room}/presence`),s=>setPresence(s.val()||{})),onValue(ref(db,`rooms/${room}/reads`),s=>setReads(s.val()||{}))]
  document.addEventListener('visibilitychange',publish)
  const hide=()=>{if(connected)set(target,offline).catch(()=>{})};window.addEventListener('pagehide',hide)
  return()=>{alive=false;stop();stops.forEach(s=>s());document.removeEventListener('visibilitychange',publish);window.removeEventListener('pagehide',hide);hide()}
 },[room,uid, members?.ownerUid,members?.partnerUid])
 const unread=uid?unreadCount(messages||[],uid,reads[uid]||0):0
 useEffect(()=>{const title=document.title;document.title=unread?`(${unread}) Bizim Kedimiz`:'Bizim Kedimiz';try{const result=unread?navigator.setAppBadge?.(unread):navigator.clearAppBadge?.();result?.catch(()=>{})}catch{}return()=>{document.title=title}},[unread])
 return {partner,label:presenceLabel(presence[partner],clock),online:!!presence[partner]?.online,unread,partnerRead:reads[partner]||0}
}
