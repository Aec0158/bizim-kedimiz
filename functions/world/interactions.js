import { dimensions } from '../shared/roomCatalog.js'
import { approachPoints, closestRoute, distance, facing, furnitureBase, poseAt, routeTo, timedRoute } from './navigation.js'

export const SOCIAL_ACTIONS = {
  wave:{label:'El salla',pose:'wave',duration:2800},
  hug:{label:'Sarıl',pose:'hug',duration:3800},
  hands:{label:'El ele tutuş',pose:'hands',duration:5000},
  sit:{label:'Yan yana otur',pose:'sitting',duration:18000},
  pet:{label:"Birlikte Misket'i sev",pose:'petting',duration:4000},
  sleep:{label:'Birlikte uyu',pose:'sleeping',duration:20000},
  dance:{label:'Dans et',pose:'dance',duration:6800},
  photo:{label:'Birlikte fotoğraf çekil',pose:'photo',duration:28000},
}

export const GESTURES = {
  wave:SOCIAL_ACTIONS.wave,
  dance:{label:'Ritim tut',pose:'dance',duration:6400},
  dance_step:{label:'Yan adım dansı',pose:'dance_step',duration:6400},
  dance_spin:{label:'Dönerek dans et',pose:'dance_spin',duration:6400},
}

const OBJECT_ACTIONS = {
  // Contact points measured on the rendered cushions, as fractions of the catalog dimensions.
  sofa:{kind:'seat',pose:'sitting',count:2,surface:.542,depth:.30},
  chair:{kind:'seat',pose:'sitting',count:1,surface:.542,depth:.30},
  bench:{kind:'seat',pose:'sitting',count:2,surface:1,depth:.24},
  pouf:{kind:'seat',pose:'sitting',count:1,surface:1,depth:.19},
  bed:{kind:'bed',pose:'sleeping',count:2,surface:.628,depth:.06},
  food:{kind:'feed',pose:'kneeling',duration:1600},
  water:{kind:'water',pose:'kneeling',duration:1600},
  litter:{kind:'litter',pose:'kneeling',duration:1600},
  cabinet:{kind:'wardrobe',pose:'reach',duration:1700},
  fridge:{kind:'fridge',pose:'reach',duration:1700},
  tv:{kind:'tv',pose:'reach',duration:2100},
  basket:{kind:'basket',pose:'kneeling',duration:2000},
  window:{kind:'window',pose:'reach',duration:2000},
  bath:{kind:'bath',pose:'wash',duration:4600},
  vanity:{kind:'wash',pose:'wash',duration:3700},
}
export const CARE_KINDS = new Set(['feed','water','litter','pet'])

export function hasObjectAction(product) {
  const base=furnitureBase({product})
  return Object.hasOwn(OBJECT_ACTIONS,base)
}

export function standingPoint(actor,now) {
  const point=poseAt(actor,now)
  if (actor?.action?.anchor?.y && actor.action.start<=now && actor.action.until>=now) {
    return {...actor.track.at(-1),rotation:point.rotation}
  }
  return point
}

function anchorsForItem(item, room, definition) {
  const size=dimensions(item)
  const rotation=(item.rotation||0)*Math.PI/180, sin=Math.sin(rotation),cos=Math.cos(rotation)
  const sleeper=definition.kind==='bed'
  const slotWidth=size.w*item.scale
  const approachDistance=size.d*item.scale/2+.58
  return Array.from({length:definition.count},(_,slot)=>{
    const side=definition.count===2?(slot===0?-1:1):0
    const across=side * slotWidth * .21
    const along=definition.depth*size.d*item.scale
    const anchor={room,x:item.x+across*cos+along*sin,z:item.z-across*sin+along*cos,
      y:(item.y||0)+size.h*item.scale*definition.surface, rotation, furniture:true}
    const front={room,x:item.x+across*cos+approachDistance*sin,z:item.z-across*sin+approachDistance*cos}
    const alternate=sleeper?{
      room,x:item.x+side*(slotWidth/2+.58)*cos,z:item.z-side*(slotWidth/2+.58)*sin,
    }:null
    return {slot,anchor,approaches:[front,...(alternate?[alternate]:[]),...approachPoints(item,room,.68)]}
  })
}

function chooseSlot(world, uid, itemId, room, slot, now) {
  return !Object.entries(world.players||{}).some(([id,actor])=>
    id!==uid && actor.action?.room===room && actor.action.item===itemId &&
    actor.action.slot===slot && actor.action.until>now)
}

export function objectInteraction(world,uid,itemId,context,now) {
  const actor=world.players[uid], from=standingPoint(actor,now), room=from.room
  const item=Object.hasOwn(context.layouts[room].items,itemId)?context.layouts[room].items[itemId]:null
  const definition=OBJECT_ACTIONS[furnitureBase(item)]
  if (!item||!definition) return null
  const choices=definition.count?anchorsForItem(item,room,definition):[{approaches:approachPoints(item,room,.69)}]
  for (const alternative of choices) {
    if (alternative.slot!==undefined&&!chooseSlot(world,uid,itemId,room,alternative.slot,now)) continue
    const route=closestRoute(from,alternative.approaches,context.layouts)
    if (!route) continue
    const track=timedRoute(from,route.steps,now),last=track.at(-1)
    const action={kind:definition.kind,pose:definition.pose,item:itemId,room,start:last.t,
      until:last.t+(definition.duration||120000)}
    if (alternative.anchor) {
      action.anchor=alternative.anchor
      action.slot=alternative.slot
    } else {
      action.anchor={x:last.x,z:last.z,y:0,rotation:facing(last,item)}
    }
    return {track,action}
  }
  return null
}

export function misketApproaches(point, radius=1.3) {
  return Array.from({length:8},(_,index)=>{
    const angle=index*Math.PI/4
    return {room:point.room,x:point.x+Math.cos(angle)*radius,z:point.z+Math.sin(angle)*radius}
  })
}

export function approachMisket(world, uid, context, now, attempts = 0) {
  const actor=world.players[uid],from=standingPoint(actor,now),cat=poseAt(world.cat,now+450)
  if (!cat || from.room!==cat.room) return null
  const route=closestRoute(from,misketApproaches(cat),context.layouts)
  if (!route) return null
  const track=timedRoute(from,route.steps,now),end=track.at(-1)
  return {track,action:{kind:'pet',pose:'petting',room:cat.room,start:end.t,until:end.t+2500,
    attempts,anchor:{x:end.x,z:end.z,y:0,rotation:facing(end,cat)}}}
}

function pairOnFloor(a,b,room,layouts,kind,cat) {
  const middle=cat&&kind==='pet'?cat:{x:(a.x+b.x)/2,z:(a.z+b.z)/2}
  const separated=kind==='hug'||kind==='hands'?1.12:1.44
  for (const [dx,dz] of [[1,0],[0,1],[.707,.707],[-.707,.707]]) {
    for (const [ox,oz] of [[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8],[1.6,0],[-1.6,0]]) {
      const left={room,x:middle.x+ox-dx*separated/2,z:middle.z+oz-dz*separated/2}
      const right={room,x:middle.x+ox+dx*separated/2,z:middle.z+oz+dz*separated/2}
      if (kind==='pet' && (distance(left,cat)<.94||distance(right,cat)<.94)) continue
      const routes=[routeTo(a,left,layouts),routeTo(b,right,layouts)]
      if (routes.every(Boolean)) return {routes,anchors:[left,right]}
    }
  }
  return null
}

function pairOnFurniture(a,b,room,layouts,kind) {
  const products=kind==='sleep'?['bed']:['sofa','bench']
  const entry=Object.entries(layouts[room].items).find(([,item])=>products.includes(furnitureBase(item)))
  if (!entry) return null
  const [itemId,item]=entry, definition=OBJECT_ACTIONS[furnitureBase(item)]
  const seats=anchorsForItem(item,room,definition)
  const matches=seats.map((seat,index)=>closestRoute(index===0?a:b,seat.approaches,layouts))
  if (matches.some(result=>!result)) return null
  return {routes:matches.map(result=>result.steps),anchors:seats.map(seat=>seat.anchor),itemId}
}

export function pairedInteraction(world, invitation, context, now) {
  const {from,to,kind,room,id}=invitation
  const a=standingPoint(world.players[from],now),b=standingPoint(world.players[to],now)
  const cat=poseAt(world.cat,now)
  if (!a || !b || a.room!==room || b.room!==room || !context.activeUsers.has(from) ||
      !context.activeUsers.has(to) || (kind==='pet'&&cat?.room!==room)) return null
  let arrangement
  if (kind==='sleep') arrangement=pairOnFurniture(a,b,'sleep',context.layouts,kind)
  else if (kind==='sit') arrangement=pairOnFurniture(a,b,room,context.layouts,kind) ||
    pairOnFloor(a,b,room,context.layouts,kind,cat)
  else arrangement=pairOnFloor(a,b,room,context.layouts,kind,cat)
  if (!arrangement) return null
  const tracks=arrangement.routes.map((route,index)=>timedRoute(index===0?a:b,route,now))
  const starts=Math.max(...tracks.map(track=>track.at(-1).t))+150
  const ends=starts+SOCIAL_ACTIONS[kind].duration, changes={}
  const sideBySide=facing(arrangement.anchors[0],arrangement.anchors[1])+Math.PI/2
  for (const [index,uid] of [from,to].entries()) {
    const anchor={...arrangement.anchors[index]}
    const other=arrangement.anchors[1-index]
    if (!arrangement.itemId) {
      anchor.rotation=kind==='pet'?facing(anchor,cat):['sit','photo','hands'].includes(kind)?sideBySide:facing(anchor,other)
    }
    const action={kind,pose:SOCIAL_ACTIONS[kind].pose,start:starts,until:ends,pair:id,room:anchor.room,anchor}
    if (kind==='hands') action.hand=1-index
    if (arrangement.itemId) Object.assign(action,{item:arrangement.itemId,slot:index})
    changes[uid]={track:tracks[index],action}
  }
  return {changes,pair:{id,kind,from,to,start:starts,until:ends},cat:kind==='pet'?cat:null}
}
