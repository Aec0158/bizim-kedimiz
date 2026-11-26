import {useEffect,useRef,useState} from 'react'
import {avatarPalette,defaultAvatar,validAvatar} from '../functions/world/appearance.js'
import {HOME_ROOMS,poseAt} from '../functions/world/navigation.js'
import {evolveWorld,hasConnection,nextWorldWake,predictMovement,worldFrame} from '../functions/world/simulation.js'
import {catAnimations} from './catAnimationSets.js'
import {selectedCat} from './catModel.js'
import {careEffect} from '../functions/world/effects.js'

const connectedBackends=new WeakSet()
const makeSession=()=>globalThis.crypto.randomUUID()

function sessionFor(home,uid) {
 const key='bizim-ev-session-'+home+'-'+uid
 try {
  const previous=sessionStorage.getItem(key)
  if (previous) return previous
  const session=makeSession()
  sessionStorage.setItem(key,session)
  return session
 } catch {return makeSession()}
}

async function connectHome({home,uid,session,onState,onPresence,onClock,onConnect,onError}) {
 const [{db},database,{getApp},functions]=await Promise.all([
  import('./firebase.js'),import('firebase/database'),import('firebase/app'),import('firebase/functions'),
 ])
 const backend=functions.getFunctions(getApp(),'europe-west1')
 if(import.meta.env.VITE_USE_FIREBASE_EMULATORS==='true'&&!connectedBackends.has(backend)){
  functions.connectFunctionsEmulator(backend,'127.0.0.1',Number(import.meta.env.VITE_FUNCTIONS_EMULATOR_PORT||5001))
  connectedBackends.add(backend)
 }
 const invoke=functions.httpsCallable(backend,'sharedHomeCommand',{timeout:10000})
 let active=true,epoch=0
 let registered=null
 const offs=[
  database.onValue(database.ref(db,'sharedWorlds/'+home),snapshot=>onState(snapshot.val()),onError),
  database.onValue(database.ref(db,'sharedConnections/'+home),snapshot=>onPresence(snapshot.val()||{}),onError),
  database.onValue(database.ref(db,'.info/serverTimeOffset'),snapshot=>onClock(Number(snapshot.val())||0)),
  database.onValue(database.ref(db,'.info/connected'),async snapshot=>{
   const generation=++epoch
   if(!snapshot.val()){
    registered=null
    onConnect(false)
    return
   }
   const presence=database.ref(db,`sharedConnections/${home}/${uid}/${session}/${makeSession()}`)
   const disconnect=database.onDisconnect(presence)
   try {
    await disconnect.remove()
    if(!active||epoch!==generation)return
    await database.set(presence,true)
    if(active&&epoch===generation){registered={presence,disconnect};onConnect(true)}
    else if(!active)await database.remove(presence)
   }catch(error){if(active&&epoch===generation)onError(error)}
  }),
 ]
 return {
  async send(command){return (await invoke({home,command})).data},
  dispose(){
   active=false;epoch++;offs.forEach(off=>off())
   if(registered) database.remove(registered.presence).then(()=>registered.disconnect.cancel()).catch(()=>{})
  },
 }
}

export function useSharedHome({mode,home,uid,layouts,pet,houseCare,personality,visible,localRoom,onLocalCare,person,startRoom,appearance,onPersonalCare}) {
 const [world,setWorld]=useState(null)
 const [notice,setNotice]=useState('')
 const latest=useRef({})
 latest.current={layouts,pet,houseCare,personality,visible,localRoom,onLocalCare,person,startRoom,appearance,onPersonalCare}
 const live=useRef({})
 const personal=mode==='personal'
 const localMode=personal||mode==='local'
 const id=mode==='local'?'local-player':uid
 const refreshRef=useRef(()=>{})

 function context(state,at){
  const data=latest.current
  const activeUsers=localMode?new Set([id]):new Set(Object.entries(state.world?.players||{}).filter(([key,actor])=>
   hasConnection(state.presence,key,actor.session)).map(([key])=>key))
  return {now:at,owner:personal?(data.localRoom?.members?.ownerUid||id):localMode?id:state.owner||id,members:new Set([id]),activeUsers,
   layouts:data.layouts,layoutVersion:HOME_ROOMS.map(room=>data.layouts?.[room]?.revision||0).join(':'),
   personality:data.personality||{affection:50,sociability:50,curiosity:50,playfulness:50},
   pet:data.pet||{},houseCare:data.houseCare||{},
   ...(personal?{startRoom:data.startRoom,startingAppearance:data.appearance,signatures:catAnimations(selectedCat(data.pet))}:{})}
 }

 useEffect(()=>{
  setWorld(null)
  setNotice('')
  if(!mode||!home||!id)return
  const state={world:null,presence:{},clock:0,seq:0,prediction:null,marker:null,connected:false,
   session:sessionFor(home,id),disposed:false,timer:null}
  live.current=state
  function accept(snapshot){
   if(state.disposed||snapshot?.revision<(state.world?.revision||0))return
   state.world=snapshot
   const actor=snapshot?.players?.[id]
   if(actor?.session===state.session){
    state.seq=Math.max(state.seq,actor.seq||0)
    if(state.prediction?.seq<=actor.seq)state.prediction=null
   }
   setWorld(snapshot)
   schedule()
  }
  function report(error){
   if(!state.disposed)setNotice(error?.message||'Ortak ev şu anda açılamadı.')
  }
  async function local(command) {
   const now=Date.now()
   const next=evolveWorld(state.world,id,command,context(state,now))
   const effect=next.effects?.[id]
   if(effect&&personal){
    delete next.effects[id]
    accept(next)
    if(!state.carePending){
     state.carePending=true
     Promise.resolve().then(()=>{if(!state.disposed)return latest.current.onPersonalCare?.(effect.kind)}).catch(report)
      .finally(()=>{state.carePending=false})
    }
    return {sequence:next.players[id].seq,revision:next.revision}
   }
   if(effect){
    const data=latest.current
    const patched=careEffect({...data.localRoom,members:{ownerUid:id},profiles:{[id]:{name:data.person}}},effect)
    if(patched)latest.current.onLocalCare?.(patched)
    delete next.effects[id]
    next.notices??={}
    next.notices[id]={id:effect.id,kind:'care',message:patched?.lifeCareReceipts?.[id]?.message||'Bakım tamamlanamadı.'}
   }
   accept(next)
   return {sequence:next.players[id].seq,revision:next.revision}
  }
  function schedule(){
   clearTimeout(state.timer)
   if(state.disposed||!state.connected||!state.world||document.hidden||!latest.current.visible)return
   const now=Date.now()+state.clock
   const active=state.world.players?.[id]
   if(!active||active.session!==state.session)return
   const offset=Array.from(id).reduce((sum,char)=>sum+char.charCodeAt(0),0)%140
   const ms=Math.max(190,nextWorldWake(state.world,now)-now+offset)
   state.timer=setTimeout(async()=>{
    if(state.disposed||document.hidden||!latest.current.visible)return
    try{await state.send({type:'tick',session:state.session})}
    catch(error){if(state.connected)report(error);await new Promise(resolve=>setTimeout(resolve,750))}
    schedule()
   },ms)
  }
  refreshRef.current=schedule
  const resume=()=>schedule()
  document.addEventListener('visibilitychange',resume)
  if(localMode){
   state.connected=true;state.send=local
   local({type:'join',session:state.session}).then(()=>{
    if(personal)return
    let saved
    try{saved=JSON.parse(localStorage.getItem('bizim-avatar-'+home)||'null')}catch{}
    if(validAvatar(saved))return local({type:'appearance',session:state.session,seq:1,look:saved})
   }).catch(report)
  }else{
   let pendingConnection
   const handleConnect=connected=>{
    if(state.disposed)return
    state.connected=connected
    clearTimeout(state.timer)
    if(connected){
     const send=state.send||pendingConnection
     if(send)send({type:'join',session:state.session}).then(schedule).catch(report)
    }else state.prediction=null
   }
   connectHome({home,uid:id,session:state.session,onState:accept,onError:report,
    onPresence:presence=>{state.presence=presence},onClock:clock=>{state.clock=clock},onConnect:handleConnect,
   }).then(connection=>{
    if(state.disposed){connection.dispose();return}
    pendingConnection=connection.send
    state.send=connection.send
    state.dispose=connection.dispose
    if(state.connected)handleConnect(true)
   }).catch(report)
  }
  return()=>{
   state.disposed=true
   clearTimeout(state.timer)
   document.removeEventListener('visibilitychange',resume)
   state.dispose?.()
   refreshRef.current=()=>{}
  }
 },[mode,home,id])

 const layoutStamp=HOME_ROOMS.map(room=>layouts?.[room]?.revision||0).join(':')
 useEffect(()=>{refreshRef.current()},[visible,layoutStamp])

 async function send(type,data={}){
  const state=live.current
  if(!state.world?.players?.[id]||state.world.players[id].session!==state.session||!state.connected){
   setNotice('Eve tekrar bağlanınca yeniden dene.')
   return false
  }
  const seq=++state.seq, command={...data,type,seq,session:state.session}
  const now=Date.now()+state.clock
  setNotice('')
  try {
   const before=state.prediction?.world||state.world
   const predicted=localMode?before:predictMovement(before,id,command,context(state,now))
   if(predicted!==before)state.prediction={world:predicted,seq}
   if(type==='move')state.marker={...data.point,room:data.room,id:String(seq),blocked:!!predicted.players[id].blocked}
   await state.send(command)
   if(localMode&&type==='move')state.marker={...state.marker,blocked:!!state.world?.players?.[id]?.blocked}
   if(mode==='local'&&type==='appearance'){
    try{localStorage.setItem('bizim-avatar-'+home,JSON.stringify(data.look))}catch{}
   }
   return true
  }catch(error){
   if(state.prediction?.seq===seq) state.prediction=null
   if(type==='move'&&state.marker?.id===String(seq))state.marker={...state.marker,id:seq+'-blocked',blocked:true}
   if(!state.disposed)setNotice(error.message||'Etkileşim tamamlanamadı.')
   return false
  }
 }

 function sceneFrame(wardrobePreview = null){
  const state=live.current
  const local=state.world?.players?.[id]
  if(!local||local.session!==state.session)return null
  const now=Date.now()+state.clock
  const predicted=state.prediction?.world
  const present=predicted?{...state.world,players:{...state.world.players,[id]:predicted.players[id]}}:state.world
  const active=context(state,now).activeUsers
  const frame=worldFrame(present,id,active,now,latest.current.pet)
  if(!frame)return frame
  for(const [uid,actor] of Object.entries(frame.players)){
   const preview=uid===id&&wardrobePreview
   actor.look=avatarPalette(preview||actor.look)
   actor.poseTime=Math.max(0,(now-actor.at)/1000)
  }
  const photo=state.world.pair?.kind==='photo'&&state.world.pair.start<=now&&state.world.pair.until>now
  return {...frame,marker:state.marker||{},now,photo}
 }

 const actor=world?.players?.[id]
 const ready=!!actor&&actor.session===live.current.session
 return {id,ready,world,actor,look:actor?.look||defaultAvatar(),notice,send,sceneFrame,
  ownNotice:world?.notices?.[id],invite:id&&world?.invite?.to===id?world.invite:null,
  pair:world?.pair, local:actor?poseAt(actor,Date.now()+live.current.clock):null}
}
