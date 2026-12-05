import { defaultAvatar, validAvatar } from './appearance.js'
import { activeDoors, distance, facing, floorPoint, freeFloor, poseAt, routeTo, stationary, timedRoute, validRoom } from './navigation.js'
import { approachMisket, CARE_KINDS, GESTURES, objectInteraction, pairedInteraction, SOCIAL_ACTIONS, standingPoint } from './interactions.js'
import { catForScene, decideMisket, initialMisket } from './misket.js'

export const WORLD_VERSION = 2
const INVITE_MS = 18000
const COMMANDS = new Set(['join','tick','move','door','room','object','cat','toy','appearance','invite','reply','cancel','gesture'])
const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/
export const validIdentifier = value => typeof value==='string' && IDENTIFIER.test(value)
export const validSession = value => typeof value==='string' && /^[a-f0-9-]{28,48}$/.test(value)
export const hasConnection = (presence,uid,session) => Object.values(presence?.[uid]?.[session]||{}).some(connected=>connected===true)

export class WorldError extends Error {
  constructor(code,message) { super(message);this.code=code }
}

export function validateCommand(input) {
  if (!input || typeof input!=='object' || !COMMANDS.has(input.type) ||
      !validSession(input.session) || JSON.stringify(input).length>1600) {
    throw new WorldError('invalid-argument','Ev komutunu kontrol et.')
  }
  if (!['join','tick'].includes(input.type) && (!Number.isSafeInteger(input.seq) || input.seq<1 || input.seq>2000000000)) {
    throw new WorldError('invalid-argument','Hareket sırası geçersiz.')
  }
  if (input.type==='move' && (!validRoom(input.room) || !floorPoint(input.point))) {
    throw new WorldError('invalid-argument','Odanın zemininde bir noktaya dokun.')
  }
  if (['door','room'].includes(input.type) && !validRoom(input.room)) throw new WorldError('invalid-argument','Oda bulunamadı.')
  if (input.type==='object' && !validIdentifier(input.item)) throw new WorldError('invalid-argument','Eşya bulunamadı.')
  if (input.type==='appearance' && !validAvatar(input.look)) throw new WorldError('invalid-argument','Karakter seçimini kontrol et.')
  if (input.type==='gesture' && (!Object.hasOwn(GESTURES,input.kind) ||
      (input.rotation!==undefined&&(!Number.isFinite(input.rotation)||Math.abs(input.rotation)>Math.PI)))) {
    throw new WorldError('invalid-argument','Hareket bulunamadı.')
  }
  if (input.type==='invite' && (!validIdentifier(input.peer) || !Object.hasOwn(SOCIAL_ACTIONS,input.kind))) {
    throw new WorldError('invalid-argument','Etkileşim bulunamadı.')
  }
  if (input.type==='reply' && (!validIdentifier(input.invitation) || typeof input.accept!=='boolean')) {
    throw new WorldError('invalid-argument','İstek yanıtı geçersiz.')
  }
}

function newWorld(context,now) {
  return {version:WORLD_VERSION,revision:0,layoutVersion:context.layoutVersion,cat:initialMisket(context.layouts,now)}
}

function tell(world,uid,kind,message) {
  world.notices??={}
  world.notices[uid]={id:`${world.revision+1}-${kind}`,kind,message}
}

function stop(actor,now,point = standingPoint(actor,now)) {
  actor.track=stationary(point,now)
  delete actor.action
  delete actor.goal
  delete actor.blocked
}

function setRoute(actor,route) {
  delete actor.action
  delete actor.goal
  delete actor.blocked
  Object.assign(actor,route)
}

function cancelPair(world,now,reason) {
  if (!world.pair) return
  const pair=world.pair
  for (const uid of [pair.from,pair.to]) {
    const actor=world.players?.[uid]
    if (actor?.action?.pair===pair.id) stop(actor,now)
    if (reason && actor) tell(world,uid,'cancelled',reason)
  }
  delete world.pair
}

function join(world,uid,session,context,now) {
  world.players??={}
  const previous=world.players[uid]
  if (previous?.session===session) {
    delete previous.parked
    return previous
  }
  if (previous) {
    if (world.pair?.from===uid||world.pair?.to===uid) cancelPair(world,now)
    if (world.invite?.from===uid||world.invite?.to===uid) delete world.invite
  }
  const partner=uid!==context.owner
  const occupied=Object.entries(world.players).find(([id,player])=>id!==uid&&!player.parked)?.[1]
  const peer=poseAt(occupied,now)
  const room=validRoom(context.startRoom)?context.startRoom:'sleep'
  const point=freeFloor({x:partner?1.5:-1.5,z:2.2},room,context.layouts,{
    away:peer?.room===room?peer:null,radius:1.6,
  })
  if (!point) throw new WorldError('failed-precondition','Yatak odasında başlangıç alanı bulunamadı.')
  const saved=world.appearances?.[uid]||context.startingAppearance
  const actor={session,seq:0,track:stationary({...point,room},now,Math.PI),
    look:validAvatar(saved?.look)?saved.look:defaultAvatar(partner),appearanceVersion:saved?.version||1}
  world.players[uid]=actor
  return actor
}

function noPath(world,uid,now,message='Bu noktaya açık bir yol yok.') {
  const actor=world.players[uid]
  stop(actor,now)
  actor.blocked=true
  tell(world,uid,'blocked',message)
}

function move(world,uid,command,context,now) {
  const actor=world.players[uid],start=standingPoint(actor,now)
  let target=command.type==='move'?{...floorPoint(command.point),room:command.room}:{room:command.room}
  if (command.type==='move' && start.room!==target.room) throw new WorldError('failed-precondition','Bulunduğun odanın zeminini seç.')
  const options={adjacent:command.type==='door'}
  let steps=routeTo(start,target,context.layouts,options)
  if (!steps) return noPath(world,uid,now)
  const end=steps.at(-1)
  const partner=Object.entries(world.players).find(([id])=>id!==uid&&context.activeUsers.has(id))?.[1]
  const occupied=partner?.track?.at(-1)
  if (occupied?.room===end.room && distance(occupied,end)<1.52) {
    const space=freeFloor(end,end.room,context.layouts,{away:occupied,radius:1.52})
    const alternate=space&&routeTo(start,{...space,room:end.room},context.layouts,options)
    if (alternate) {
      target={...space,room:end.room}
      steps=alternate
    }
  }
  setRoute(actor,{track:timedRoute(start,steps,now),goal:target})
}

function invite(world,uid,command,context,now) {
  const actor=world.players[uid], peer=world.players[command.peer]
  const from=standingPoint(actor,now),to=poseAt(peer,now)
  if (uid===command.peer || !peer || !context.activeUsers.has(command.peer) || from.room!==to?.room) {
    return tell(world,uid,'unavailable','Partnerinle aynı odada buluş.')
  }
  if (world.pair || world.invite) return tell(world,uid,'waiting','Evde bir etkileşim isteği var.')
  if (command.kind==='wave') {
    const definition=SOCIAL_ACTIONS.wave
    const point={...from,rotation:facing(from,to)}
    setRoute(actor,{track:stationary(point,now),action:{kind:'wave',pose:'wave',room:from.room,start:now,until:now+definition.duration}})
    return
  }
  if (command.kind==='pet' && poseAt(world.cat,now).room!==from.room) {
    return tell(world,uid,'unavailable',"Birlikte sevmek için Misket'in odasında buluşun.")
  }
  world.invite={id:'invite-'+(world.revision+1),from:uid,to:command.peer,kind:command.kind,room:from.room,until:now+INVITE_MS}
}

function reply(world,uid,command,context,now) {
  const event=world.invite
  if (!event || event.to!==uid || event.id!==command.invitation || event.until<=now) {
    return tell(world,uid,'expired','Bu etkileşim isteği sona erdi.')
  }
  delete world.invite
  if (!command.accept) {
    return tell(world,event.from,'declined','Partnerin bu isteği geçti.')
  }
  const planned=pairedInteraction(world,event,context,now)
  if (!planned) {
    for (const member of [event.from,event.to]) tell(world,member,'blocked','Buluşmak için odada açık bir yer bulamadık.')
    return
  }
  for (const [member,route] of Object.entries(planned.changes)) setRoute(world.players[member],route)
  world.pair=planned.pair
  if (planned.cat) {
    world.cat={...world.cat,track:stationary(planned.cat,now),nextAt:planned.pair.until+2000,
      action:{kind:'company',pose:'sit',start:now,until:planned.pair.until}}
  }
}

function pruneMembership(world, context, now) {
  for (const group of ['players','appearances','notices','effects']) {
    for (const uid of Object.keys(world[group]||{})) if (!context.members.has(uid)) delete world[group][uid]
  }
  if (world.pair && (![world.pair.from,world.pair.to].every(uid=>context.activeUsers.has(uid))||world.pair.until<=now)) {
    cancelPair(world,now)
  }
  if (world.invite) {
    const invitation=world.invite
    if (invitation.until<=now || [invitation.from,invitation.to].some(uid=>
      !context.activeUsers.has(uid)||poseAt(world.players?.[uid],now)?.room!==invitation.room)) {
      delete world.invite
      if (context.activeUsers.has(invitation.from)) tell(world,invitation.from,'expired','Etkileşim isteği sona erdi.')
    }
  }
  for (const [uid,actor] of Object.entries(world.players||{})) {
    if (!context.activeUsers.has(uid) && !actor.parked) {
      stop(actor,now)
      actor.parked=true
    }
  }
}

function adaptLayout(world,context,now) {
  if (world.layoutVersion===context.layoutVersion) return
  world.layoutVersion=context.layoutVersion
  cancelPair(world,now,'Eşyaların yeri değişti.')
  for (const [uid,actor] of Object.entries(world.players||{})) {
    const from=standingPoint(actor,now)
    const goal=actor.goal
    if (!goal && !actor.action && actor.parked) continue
    if (actor.action) stop(actor,now,from)
    const safe=freeFloor(from,from.room,context.layouts)
    if (!safe) {noPath(world,uid,now);continue}
    const start={...from,...safe}
    const path=goal&&routeTo(start,goal,context.layouts)
    if (path) setRoute(actor,{track:timedRoute(start,path,now),goal})
    else stop(actor,now,start)
  }
  const spot=poseAt(world.cat,now)
  world.cat={...world.cat,track:stationary(spot,now),nextAt:now}
  delete world.cat.action
}

function arrive(world,uid,actor,context,now) {
  const action=actor.action
  if (!action || action.start>now || actor.parked) return
  if (action.until<=now) {
    stop(actor,now)
    return
  }
  if (action.applied) return
  if (action.kind==='pet') {
    const cat=poseAt(world.cat,now),end=actor.track.at(-1)
    if (cat.room!==end.room || distance(cat,end)>2.5) {
      const retry=!action.pair && action.attempts<2 && approachMisket(world,uid,context,now,action.attempts+1)
      if (retry) setRoute(actor,retry)
      else noPath(world,uid,now,'Misket biraz uzaklaştı.')
      return
    }
    world.cat={...world.cat,track:stationary(cat,now,facing(cat,end)),nextAt:action.until+2000,
      action:{kind:'petting',pose:'pet',start:now,until:action.until}}
  }
  action.applied=true
  if (CARE_KINDS.has(action.kind) && (!action.pair || world.pair?.from===uid)) {
    world.effects??={}
    if (!world.effects[uid]) world.effects[uid]={id:actor.session+'-'+actor.seq,uid,kind:action.kind,at:now}
  }
  if (['tv','basket','window'].includes(action.kind)) {
    world.objects??={}
    const key=action.room+':'+action.item
    world.objects[key]=!world.objects[key]
  }
  if (['wardrobe','fridge','bath','wash'].includes(action.kind)) tell(world,uid,action.kind,'')
}

export function evolveWorld(previous, uid, command, context) {
  const now=context.now
  if (!context.members.has(uid)) throw new WorldError('permission-denied','Bu ortak evin üyesi değilsin.')
  const world=previous?.version===WORLD_VERSION?structuredClone(previous):newWorld(context,now)
  pruneMembership(world,context,now)
  adaptLayout(world,context,now)
  if (command.type==='join') join(world,uid,command.session,context,now)
  const actor=world.players?.[uid]
  if (!actor || actor.session!==command.session || !context.activeUsers.has(uid)) {
    throw new WorldError('failed-precondition','Eve yeniden bağlan.')
  }
  for (const [member,player] of Object.entries(world.players||{})) arrive(world,member,player,context,now)
  if (!['join','tick'].includes(command.type) && command.seq>actor.seq) {
    if (actor.commandAt && now-actor.commandAt<65) throw new WorldError('resource-exhausted','Bir an bekleyip tekrar dokun.')
    actor.seq=command.seq
    actor.commandAt=now
    const movement=['move','door','room','object','cat','cancel','gesture'].includes(command.type)
    if (movement) {
      if (world.pair?.from===uid||world.pair?.to===uid) cancelPair(world,now,'Buluşma sona erdi.')
      if (world.invite?.from===uid||world.invite?.to===uid) delete world.invite
    }
    if (['move','door','room'].includes(command.type)) move(world,uid,command,context,now)
    if (command.type==='object') {
      const route=objectInteraction(world,uid,command.item,context,now)
      if (route) setRoute(actor,route)
      else noPath(world,uid,now,'Bu eşyaya şu anda yaklaşamıyorsun.')
    }
    if (command.type==='cat') {
      const route=approachMisket(world,uid,context,now)
      if (route) setRoute(actor,route)
      else noPath(world,uid,now,"Misket'e giden yol kapalı.")
    }
    if (command.type==='toy') {
      const player=poseAt(actor,now),cat=poseAt(world.cat,now)
      if (player.room===cat.room&&distance(player,cat)<3.4) {
        world.cat={...world.cat,track:stationary(cat,now),nextAt:now+11000,
          action:{kind:'toy',pose:'play',start:now,until:now+8000}}
      } else tell(world,uid,'unavailable',"Oynamak için Misket'e biraz yaklaş.")
    }
    if (command.type==='invite') invite(world,uid,command,context,now)
    if (command.type==='reply') reply(world,uid,command,context,now)
    if (command.type==='gesture') {
      const {pose,duration}=GESTURES[command.kind]
      const point=standingPoint(actor,now)
      setRoute(actor,{track:stationary(point,now,command.rotation??point.rotation),
        action:{kind:command.kind,pose,start:now,until:now+duration}})
    }
    if (command.type==='cancel') stop(actor,now)
    if (command.type==='appearance') {
      actor.look=command.look
      actor.appearanceVersion++
      world.appearances??={}
      world.appearances[uid]={look:actor.look,version:actor.appearanceVersion}
    }
  }
  world.cat=decideMisket(world,context,now)
  if (previous && JSON.stringify(world)===JSON.stringify(previous)) return previous
  world.revision++
  return world
}

export function disconnectActor(world, uid, session, now) {
  if (world?.players?.[uid]?.session!==session || world.players[uid].parked) return world
  const next=structuredClone(world)
  if (next.pair?.from===uid||next.pair?.to===uid) cancelPair(next,now)
  if (next.invite?.from===uid||next.invite?.to===uid) delete next.invite
  stop(next.players[uid],now)
  next.players[uid].parked=true
  next.revision++
  return next
}

export function nextWorldWake(world,now) {
  if (!world) return now+5000
  const events=[world.cat?.nextAt,world.invite?.until,world.pair?.until]
  for (const actor of Object.values(world.players||{})) {
    if (actor.parked || !actor.action) continue
    events.push(actor.action.applied?actor.action.until:actor.action.start)
  }
  if (Object.keys(world.effects||{}).length) events.push(now)
  return Math.min(now+12000,...events.filter(Number.isFinite))
}

export function worldFrame(world, uid, activeUsers, now, pet) {
  if (!world?.players?.[uid]) return null
  const players={}
  const doors=activeDoors(world.cat,now)
  for (const [id,actor] of Object.entries(world.players)) {
    if ((actor.parked||!activeUsers.has(id)) && id!==uid) continue
    players[id]={...poseAt(actor,now),look:actor.look,appearanceVersion:actor.appearanceVersion,
      traveling:actor.track[0].room!==actor.track.at(-1).room && now<actor.track.at(-1).t}
    doors.push(...activeDoors(actor,now))
  }
  return {uid,players,cat:catForScene(world.cat,now,pet),doors:[...new Set(doors)],objects:world.objects||{}}
}

export function predictMovement(world, uid, command, context) {
  if (!world?.players?.[uid] || !['move','door','room','object','cat'].includes(command.type)) return world
  const candidate=structuredClone(world)
  const actor=candidate.players[uid]
  if (command.type==='object'||command.type==='cat') {
    const route=command.type==='object'?objectInteraction(candidate,uid,command.item,context,context.now):
      approachMisket(candidate,uid,context,context.now)
    if (route) setRoute(actor,route)
  } else move(candidate,uid,command,context,context.now)
  return candidate
}
