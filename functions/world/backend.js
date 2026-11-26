import { getDatabase } from 'firebase-admin/database'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { onValueDeleted, onValueWritten } from 'firebase-functions/v2/database'
import { normalizeRoomCode } from '../shared/domain.js'
import { personalityFor } from '../shared/personality.js'
import { careEffect } from './effects.js'
import { HOME_ROOMS, worldLayouts } from './navigation.js'
import { disconnectActor, evolveWorld, hasConnection, validIdentifier, validateCommand, WorldError } from './simulation.js'
import { lookOf } from './appearance.js'

const options={region:'europe-west1',maxInstances:3}
const databaseOptions={...options,region:process.env.FUNCTIONS_EMULATOR==='true'?'us-central1':options.region}
const value=ref=>ref.get().then(snapshot=>snapshot.val())

function membersOf(snapshot) {
  if (!snapshot) return new Set()
  return new Set([snapshot.ownerUid,snapshot.partnerUid].filter(validIdentifier))
}

function activePlayers(world, connections, members) {
  return new Set(Object.entries(world?.players||{}).filter(([uid,player])=>
    members.has(uid)&&hasConnection(connections,uid,player.session)).map(([uid])=>uid))
}

async function contextFor(room,members,connections) {
  const [saved,pet,houseCare,careLog]=await Promise.all([
    value(room.child('roomLayouts')),value(room.child('pet')),value(room.child('houseCare')),
    value(room.child('careLog').limitToLast(192)),
  ])
  const now=Date.now()
  return {
    now, owner:members.ownerUid, members:membersOf(members),
    layouts:worldLayouts(saved), layoutVersion:HOME_ROOMS.map(id=>Number(saved?.[id]?.revision)||0).join(':'),
    pet:pet||{},houseCare:houseCare||{},personality:personalityFor(careLog,now),
  }
}

async function finishEffects(worldRef, roomRef, world) {
  const effects=Object.entries(world?.effects||{})
  if (!effects.length) return world
  const notices=await Promise.all(effects.map(async ([uid,event])=>{
    const result=await roomRef.transaction(room=>{
      if (!room) return null
      const next=careEffect(room,event)
      return next===room||!next?undefined:next
    },undefined,false)
    const receipt=result.snapshot.child('lifeCareReceipts').child(uid).val()
    return [uid,event.id,receipt?.id===event.id?receipt.message:'Etkileşim sona erdi.']
  }))
  const updated=await worldRef.transaction(current=>{
    if (!current) return
    let changed=false
    for (const [uid,id,message] of notices) {
      if (current.effects?.[uid]?.id!==id) continue
      delete current.effects[uid]
      current.notices??={}
      current.notices[uid]={id,kind:'care',message}
      changed=true
    }
    if (!changed) return
    current.revision++
    return current
  },undefined,false)
  return updated.snapshot.val()||world
}

export const sharedHomeCommand=onCall(options,async request=>{
  const uid=request.auth?.uid
  const home=typeof request.data?.home==='string'?normalizeRoomCode(request.data.home):''
  if (!validIdentifier(uid)) throw new HttpsError('unauthenticated','Giriş yapmalısın.')
  if (!home||home!==request.data.home) throw new HttpsError('invalid-argument','Geçersiz ev.')
  const command=request.data.command
  try {validateCommand(command)} catch(error) {throw new HttpsError(error.code||'invalid-argument',error.message)}
  const db=getDatabase(),room=db.ref('rooms/'+home),worldRef=db.ref('sharedWorlds/'+home)
  const members=await value(room.child('members'))
  if (!membersOf(members).has(uid)) throw new HttpsError('permission-denied','Bu ortak evin üyesi değilsin.')
  const connections=await value(db.ref('sharedConnections/'+home))
  if (!hasConnection(connections,uid,command.session)) throw new HttpsError('failed-precondition','Eve yeniden bağlan.')
  const [context,avatar]=await Promise.all([
    contextFor(room,members,connections),
    command.type==='join'?value(room.child(`avatars/${uid}`)):null,
  ])
  const look=lookOf(avatar)
  if(look)context.startingAppearance={look,version:Number(avatar.version)||1}
  let failure
  const result=await worldRef.transaction(previous=>{
    failure=null
    if (!previous && command.type!=='join') return null
    try {
      const activeUsers=activePlayers(previous,connections,context.members)
      if (command.type==='join') activeUsers.add(uid)
      const world=evolveWorld(previous,uid,command,{...context,activeUsers})
      return world===previous?undefined:world
    } catch (error) {
      failure=error
    }
  },undefined,false)
  if (failure instanceof WorldError) throw new HttpsError(failure.code,failure.message)
  if (failure) throw failure
  const world=await finishEffects(worldRef,room,result.snapshot.val())
  if (!world?.players?.[uid]) throw new HttpsError('failed-precondition','Eve yeniden bağlan.')
  return {revision:world?.revision||0,sequence:world?.players?.[uid]?.seq||0,serverNow:Date.now()}
})

export const sharedHomeDisconnect=onValueDeleted({...databaseOptions,ref:'/sharedConnections/{home}/{uid}/{session}/{socket}'},async event=>{
  const {home,uid,session}=event.params
  const db=getDatabase(),connections=db.ref('sharedConnections/'+home+'/'+uid+'/'+session)
  if (await value(connections)) return
  await db.ref('sharedWorlds/'+home).transaction(world=>{
    if (!world) return null
    const next=disconnectActor(world,uid,session,Date.now())
    return next===world?undefined:next
  },undefined,false)
})

export const sharedHomeLayout=onValueWritten({...databaseOptions,ref:'/rooms/{home}/roomLayouts/{area}'},async event=>{
  const {home}=event.params,db=getDatabase(),room=db.ref('rooms/'+home)
  const [members,connections]=await Promise.all([value(room.child('members')),value(db.ref('sharedConnections/'+home))])
  if (!members?.ownerUid||!connections) return
  const context=await contextFor(room,members,connections),worldRef=db.ref('sharedWorlds/'+home)
  await worldRef.transaction(world=>{
    if (!world) return null
    const activeUsers=activePlayers(world,connections,context.members)
    const uid=activeUsers.values().next().value
    if (!uid) return
    const next=evolveWorld(world,uid,{type:'tick',session:world.players[uid].session},{...context,activeUsers})
    return next===world?undefined:next
  },undefined,false)
})
