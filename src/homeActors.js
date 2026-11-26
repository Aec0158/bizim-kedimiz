import {useEffect,useMemo,useRef} from 'react'
import {avatarPalette,lookOf} from '../functions/world/appearance.js'
import {activeDoors,poseAt,validRoom} from '../functions/world/navigation.js'

const HEARTBEAT_MS=25000
const LEASE_MS=90000

function timeline(actor,now,offset){
 if(!actor?.track?.length)return null
 const action=actor.action?.until>now?actor.action:null
 const next=actor.track.findIndex(point=>point.t>now)
 const track=next<0?[actor.track.at(-1)]:actor.track.slice(Math.max(0,next-1))
 const wire={track:track.map(({room,x,z,t,rotation,door,turn})=>({
  room,x,z,t:t+offset,rotation,...(door?{door}:{}),...(turn?{turn}:{}),
 }))}
 if(action){
  const {pose,start,until,hand,anchor}=action
  wire.action={pose,start:start+offset,until:until+offset,...(hand!==undefined?{hand}:{}),
   ...(anchor?{anchor:{x:anchor.x,z:anchor.z,y:anchor.y||0,rotation:anchor.rotation,
    ...(anchor.furniture?{furniture:true}:{})}}:{})}
 }
 return wire
}

export function sampleHomeActor(sessions,appearance,now){
 if(!appearance)return null
 const latest=sessions?.find(value=>value.updatedAt>now-LEASE_MS)
 const pose=poseAt(latest,now)
 if(!pose)return null
 return {player:{...pose,...appearance,
  poseTime:Math.max(0,(now-pose.at)/1000)},doors:activeDoors(latest,now)}
}

function orderedSessions(value){
 return Object.values(value||{}).filter(entry=>{
  const track=entry?.track
  return Number.isFinite(entry?.updatedAt)&&Array.isArray(track)&&track.length>0&&track.length<=50&&
   Array.from(track).every((point,index)=>point&&validRoom(point.room)&&
    [point.x,point.z,point.t,point.rotation].every(Number.isFinite)&&(!index||point.t>track[index-1]?.t))
 }).sort((a,b)=>b.updatedAt-a.updatedAt)
}

export function useHomeActors({enabled,home,uid,peer,actor,record}){
 const appearance=useMemo(()=>{
  const look=lookOf(record)
  return look?{look:avatarPalette(look),appearanceVersion:Number(record.version)||1}:null
 },[record])
 const latest=useRef({})
 latest.current=actor
 const live=useRef(null)
 const publish=useRef(()=>{})

 useEffect(()=>{
  if(!enabled||!home||!uid)return
  const state={connected:false,offset:0,sessions:null}
  live.current=state
  let disposed=false,generation=0,registered=null,timer,last='',offs=[]
  function remove(entry){
   if(entry)entry.close()
  }
  Promise.all([import('./firebase.js'),import('firebase/database')]).then(([client,db])=>{
   if(disposed)return
   const own=db.ref(client.db,`rooms/${home}/homeActors/${uid}`)
   function flush(force=false){
    if(!registered||!state.connected)return
    const value=timeline(latest.current,Date.now(),state.offset)
    if(!value){const entry=registered;registered=null;remove(entry);return}
    const stamp=JSON.stringify(value)
    if(!force&&stamp===last)return
    last=stamp
    db.set(registered.ref,{...value,updatedAt:db.serverTimestamp()}).catch(()=>{if(last===stamp)last=''})
   }
   // Register disconnect cleanup before publishing any avatar to the room.
   function sync(){
    if(!state.connected||!latest.current)return
    if(registered){flush();return}
    if(state.registering)return
    state.registering=true
    const epoch=generation
    const ref=db.push(own),disconnect=db.onDisconnect(ref)
    disconnect.remove().then(()=>{
     if(disposed||generation!==epoch||!latest.current){disconnect.cancel().catch(()=>{});return}
     registered={ref,close:()=>db.remove(ref).then(()=>disconnect.cancel()).catch(()=>{})}
     last=''
     flush()
    }).catch(()=>{}).finally(()=>{
     if(generation===epoch)state.registering=false
    })
   }
   publish.current=()=>{
    if(!latest.current&&registered){const entry=registered;registered=null;remove(entry)}
    else sync()
   }
   offs=[
    db.onValue(db.ref(client.db,'.info/serverTimeOffset'),snapshot=>{state.offset=Number(snapshot.val())||0}),
    db.onValue(db.ref(client.db,'.info/connected'),snapshot=>{
     generation++
     state.connected=snapshot.val()===true
     state.registering=false
     if(state.connected)sync()
     else{const entry=registered;registered=null;remove(entry)}
    }),
   ]
   if(peer)offs.push(db.onValue(db.ref(client.db,`rooms/${home}/homeActors/${peer}`),
    snapshot=>{state.sessions=orderedSessions(snapshot.val())},()=>{state.sessions=null}))
   timer=setInterval(()=>registered?flush(true):sync(),HEARTBEAT_MS)
  }).catch(()=>{})
  return()=>{
   disposed=true
   generation++
   state.connected=false
   offs.forEach(off=>off())
   clearInterval(timer)
   remove(registered)
   if(live.current===state)live.current=null
   publish.current=()=>{}
  }
 },[enabled,home,uid,peer])

 useEffect(()=>{publish.current()},[actor])
 return ()=>{
  const state=live.current
  if(!enabled||!peer||!state?.connected)return null
  const sample=sampleHomeActor(state.sessions,appearance,Date.now()+state.offset)
  return sample?{id:peer,...sample}:null
 }
}
