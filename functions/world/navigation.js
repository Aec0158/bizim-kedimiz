import { findWalkPath, bounds, productById, resolveLayout } from '../shared/roomCatalog.js'
import { ROOM_ORIGINS, ROOM_PORTALS, portalRoutes } from '../shared/houseNavigation.js'

export const HOME_ROOMS = Object.freeze(Object.keys(ROOM_ORIGINS))
export const WALK_SPEED = 3.25
export const FLOOR_LIMIT = 5.5
const PLAYER_CLEARANCE = .44
const CAT_CLEARANCE = .25
const TURN_MS = 180
const DOOR_OPEN_MS = 360
const round = value => Math.round(value * 10000) / 10000
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
export const facing = (a,b) => Math.atan2(b.x-a.x,b.z-a.z)
export const validRoom = room => typeof room === 'string' && HOME_ROOMS.includes(room)

export function worldLayouts(saved = {}) {
  return Object.fromEntries(HOME_ROOMS.map(room => [room, resolveLayout(room, saved?.[room], {}, {})]))
}

export function floorPoint(point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z) ||
      Math.abs(point.x) > FLOOR_LIMIT || Math.abs(point.z) > FLOOR_LIMIT) return null
  return {x:round(point.x), z:round(point.z)}
}

export function isOpen(point, room, layouts, cat = false) {
  return !!floorPoint(point) && findWalkPath(point, point, layouts[room].items, {
    exact:true, padding:cat ? CAT_CLEARANCE : PLAYER_CLEARANCE, fixtures:!cat,
  }).length > 0
}

export function freeFloor(point, room, layouts, {cat = false, away = null, radius = 0} = {}) {
  const usable = candidate=>(!away||distance(away,candidate)>=radius) && isOpen(candidate,room,layouts,cat)
  if (usable(point)) return point
  const spots = []
  for (let z=-5.25;z<=5.25;z+=.5) {
    for (let x=-5.25;x<=5.25;x+=.5) spots.push({x,z})
  }
  return spots.sort((a,b)=>distance(a,point)-distance(b,point)).find(usable)
}

function walking(from, to, room, layouts, cat) {
  return findWalkPath(from,to,layouts[room].items,{
    exact:true,padding:cat ? CAT_CLEARANCE : PLAYER_CLEARANCE, fixtures:!cat,
  }).map(point=>({...point,room}))
}

function portalSteps(start, portals, layouts, cat) {
  const steps = []
  let current = start
  for (const portal of portals) {
    const room = current.room
    const route = walking(current,portal.approach,room,layouts,cat)
    if (!route.length || !isOpen(portal.arrival,portal.to,layouts,cat)) return null
    steps.push(...route,
      {...portal.approach,room,door:portal.key,hold:DOOR_OPEN_MS},
      {...portal.exit,room,door:portal.key},
      {...portal.entry,room:portal.to,door:portal.key},
      {...portal.arrival,room:portal.to,door:portal.key})
    current = steps.at(-1)
  }
  return steps
}

function insideThreshold(start,layouts,cat) {
  if (floorPoint(start)) return []
  const gate = ROOM_PORTALS[start.room].find(portal=>distance(start,portal.exit)<.75)
  if (!gate || !isOpen(gate.approach,start.room,layouts,cat)) return null
  return [{...gate.approach,room:start.room,door:gate.key}]
}

export function routeTo(start, target, layouts, {cat = false, adjacent = false} = {}) {
  if (!validRoom(start.room) || !validRoom(target.room)) return null
  if (target.x !== undefined && !floorPoint(target)) return null
  const threshold = insideThreshold(start,layouts,cat)
  if (!threshold) return null
  const source = threshold.at(-1) || start
  const possible = start.room===target.room ? [[]] : portalRoutes(start.room,target.room)
  let best=null,bestDistance=Infinity
  for (const portals of possible) {
    if (adjacent && portals.length!==1) continue
    const steps = portalSteps(source,portals,layouts,cat)
    if (!steps) continue
    const entry = steps.at(-1) || source
    const targetPoint = target.x !== undefined ? target :
      freeFloor({x:entry.x*.67,z:entry.z*.67},target.room,layouts,{cat})
    if (!targetPoint) continue
    const end = walking(entry,targetPoint,target.room,layouts,cat)
    if (!end.length) continue
    const route = [...threshold,...steps,...end]
    const length = route.reduce((total,point,index)=>total+worldDistance(index ? route[index-1] : start,point),0)
    if (length < bestDistance && route.length <= 48) {best=route;bestDistance=length}
  }
  return best
}

function worldDistance(a,b) {
  const [ax,az]=ROOM_ORIGINS[a.room],[bx,bz]=ROOM_ORIGINS[b.room]
  return Math.hypot(a.x+ax-b.x-bx,a.z+az-b.z-bz)
}

export function stationary(point, now, direction = point.rotation || 0) {
  return [{room:point.room,x:round(point.x),z:round(point.z),t:now,rotation:direction}]
}

export function timedRoute(start, steps, now, speed = WALK_SPEED) {
  const track=stationary(start,now)
  let time=now
  const first=steps.find(point=>point.room===start.room && distance(start,point)>.01)
  if (first) {
    time+=TURN_MS
    track.push({...track[0],t:time,rotation:facing(start,first),turn:true})
  }
  for (const step of steps) {
    const previous=track.at(-1)
    const length=worldDistance(previous,step)
    if (length<=.0001 && !step.door && previous.room===step.room) continue
    time+=Math.max(1,Math.ceil(length/speed*1000),step.hold || 0)
    const direction=length>.0001 && previous.room===step.room ? facing(previous,step) : previous.rotation
    const point={room:step.room,x:round(step.x),z:round(step.z),t:time,rotation:direction}
    if (step.door) point.door=step.door
    track.push(point)
  }
  return track
}

export function poseAt(actor, now) {
  if (!actor?.track?.length) return null
  const track=actor.track, last=track.at(-1)
  const current=track.findIndex(point=>point.t>now)
  if (current>0) {
    const a=track[current-1],b=track[current],k=Math.max(0,(now-a.t)/(b.t-a.t))
    if (a.room!==b.room) return {...a,moving:false,state:'room_transition'}
    const difference=Math.atan2(Math.sin(b.rotation-a.rotation),Math.cos(b.rotation-a.rotation))
    const walk=distance(a,b)>.0001
    return {room:a.room,x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,
      rotation:b.turn?a.rotation+difference*k:b.rotation,moving:walk,
      state:b.turn?'turning':b.door?'room_transition':actor.action?'approaching':'walking',
      door:b.door || a.door,at:a.t}
  }
  const action=actor.action
  const active=action && action.start<=now && (!action.until || action.until>now)
  if (active) {
    const anchor=action.anchor
    const t=anchor?Math.min(1,(now-action.start)/540):0
    const blend=t*t*(3-2*t)
    const position=anchor?{
      x:last.x+(anchor.x-last.x)*blend,y:(anchor.y||0)*blend,z:last.z+(anchor.z-last.z)*blend,
      rotation:anchor.rotation ?? last.rotation,
      ...(anchor.furniture?{support:anchor.y}:{}),
    }:{}
    return {...last,...position,moving:false,at:action.start,hand:action.hand??1,state:action.pose||'interacting'}
  }
  const state=actor.blocked?'blocked':action&&now<action.start?'waiting':'idle'
  return {...(current===0?track[0]:last),moving:false,state,at:last.t}
}

export function activeDoors(actor,now) {
  const track=actor?.track || []
  return [...new Set(track.filter((point,index)=>point.door && point.t>=now-650 &&
    (track[index-1]?.t??point.t)<=now+300).map(point=>point.door))]
}

export function furnitureBase(item) {
  const product=productById(item?.product)
  return product?.base || product?.id || ''
}

export function approachPoints(item,room,offset=.64){
  const b=bounds(item)
  if (item.wall==='back') return [{room,x:item.x,z:-4.7}]
  if (item.wall==='left') return [{room,x:-4.7,z:item.z}]
  return [
    {room,x:item.x,z:item.z+b.d/2+offset},
    {room,x:item.x+b.w/2+offset,z:item.z},
    {room,x:item.x-b.w/2-offset,z:item.z},
    {room,x:item.x,z:item.z-b.d/2-offset},
  ]
}

export function closestRoute(start, candidates, layouts, options) {
  const ordered=candidates.filter(floorPoint).sort((a,b)=>
    Number(a.room!==start.room)-Number(b.room!==start.room) || distance(a,start)-distance(b,start))
  for (const target of ordered) {
    const steps=routeTo(start,target,layouts,options)
    if (steps) return {target,steps}
  }
  return null
}
