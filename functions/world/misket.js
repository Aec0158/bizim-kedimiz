import { calculateNeed } from '../shared/domain.js'
import { bowlHasFood, waterNeedsChanging } from '../shared/houseCare.js'
import { catEmotion } from '../shared/catEmotion.js'
import { approachPoints, closestRoute, distance, facing, furnitureBase, freeFloor, HOME_ROOMS, poseAt, stationary, timedRoute } from './navigation.js'

const CAT_SPEED = 2.12
const SECOND = 1000
const hash = (seed,salt) => {
  let value = seed ^ 0x6ef372fe
  for (const letter of salt) value = Math.imul(value ^ letter.charCodeAt(0),0x45d9f3b)
  return (value >>> 0) / 4294967296
}
const visitTime=(now,cycle)=>now+(24+hash(Math.floor(now/SECOND)+cycle,'visit-time')*36)*SECOND

function byFurniture(layouts, products, orderedRooms = HOME_ROOMS) {
  return orderedRooms.flatMap(room => Object.values(layouts[room].items)
    .filter(item=>products.includes(furnitureBase(item))).flatMap(item=>approachPoints(item,room,.52)))
}

function beside(person, offset = 1.35) {
  return [[offset,0],[-offset,0],[0,offset],[0,-offset]].map(([x,z])=>
    ({room:person.room,x:person.x+x,z:person.z+z}))
}

function chooseBehavior(cat, start, world, context, now) {
  const {layouts,pet,houseCare,personality,activeUsers} = context
  const hunger=calculateNeed(pet,'hunger',now),energy=calculateNeed(pet,'energy',now),joy=calculateNeed(pet,'joy',now)
  const fed=bowlHasFood(pet,now)
  const players=Object.entries(world.players||{}).filter(([uid])=>activeUsers.has(uid))
  const nearby=players.map(([,actor])=>poseAt(actor,now)).filter(person=>person?.room===start.room)
    .sort((a,b)=>distance(a,start)-distance(b,start))
  const person=nearby[0]
  const recentCare=Math.max(pet?.updatedAt||now,...Object.values(pet?.actions||{}).filter(Number.isFinite))
  const hoursSincePet=Math.max(0,now-(pet.actions?.pet||0))/(3600*SECOND)
  const affection=Math.max(0,1-hoursSincePet/12)*8
  const trust=personality.affection + personality.sociability/4 + affection -
    Math.min(20,Math.max(0,now-recentCare)/(12*60*60*SECOND))
  const hour=Math.floor((now/3600000+3)%24)
  const seed=(cat.cycle||0)+Math.floor(now/SECOND)
  if (cat.visitAt<=now && hunger>=27 && energy>=24) {
    const idle=players.filter(([,actor])=>now-(actor.commandAt??actor.track[0].t)>=8000)
      .map(([,actor])=>poseAt(actor,now)).filter(point=>point?.state==='idle'||point?.state==='sitting')
    const person=idle[Math.floor(hash(seed,'visit-person')*idle.length)]
    if (person) {
      const visit=closestRoute(start,beside(person),layouts,{cat:true})
      if (visit) return {kind:'visit',pose:'attention',duration:7,steps:visit.steps,face:person}
    }
  }
  const wanderRoom=HOME_ROOMS[Math.floor(hash(seed,'room')*HOME_ROOMS.length)]
  const wander=freeFloor({x:hash(seed,'x')*6-3,z:hash(seed,'z')*6-3},wanderRoom,layouts,{cat:true})
  const signatures=context.signatures||[]
  const signature=signatures[Math.floor(hash(seed,'signature')*signatures.length)]
  const options=[
    ...(signature?[{kind:'signature',pose:'signature',score:46+hash(seed,'surprise')*24,duration:signature.length,cooldown:23,targets:[start],signature}]:[]),
    {kind:'wander',pose:'idle',score:29,duration:5,cooldown:16,targets:wander?[{...wander,room:wanderRoom}]:[]},
    {kind:'rest',pose:'sleep',score:energy<24?99:31+(45-energy)*1.12,duration:38,cooldown:70,targets:byFurniture(layouts,['cushion','bed'],['sleep','home'])},
    {kind:'food',pose:fed?'eat':'attention',score:fed?93:hunger<27?87:41+(52-hunger)*.6,duration:fed?7:6,cooldown:fed?16:48,targets:byFurniture(layouts,['food'],['feed','home'])},
    {kind:'drink',pose:'drink',score:waterNeedsChanging(houseCare?.water,now)?0:42,duration:6,cooldown:130,targets:byFurniture(layouts,['water'],['feed','home'])},
    {kind:'groom',pose:'groom',score:45,duration:9,cooldown:45,targets:[start]},
    {kind:'stretch',pose:'stretch',score:46,duration:5,cooldown:50,targets:[start]},
    {kind:'yawn',pose:'sleepy',score:energy<43?52:34,duration:4,cooldown:53,targets:[start]},
    {kind:'window',pose:'curious',score:49+personality.curiosity*.14,duration:14,cooldown:70,targets:byFurniture(layouts,['window'])},
    {kind:'sun',pose:'sit',score:hour>=8&&hour<17?57:0,duration:17,cooldown:79,targets:byFurniture(layouts,['window'])},
    {kind:'toy',pose:'play',score:43+Math.max(0,56-joy)*.49+personality.playfulness*.18,duration:9,cooldown:62,targets:[start]},
    {kind:'attention',pose:'attention',score:person&&trust>=52?52+(trust-52)*.4+Math.max(0,62-joy)*.5:0,duration:7,cooldown:47,targets:person?beside(person):[]},
    {kind:'lap',pose:'pet',score:person?.state==='sitting'&&trust>=67?75:0,duration:12,cooldown:90,targets:person?beside(person):[]},
    {kind:'perch',pose:'sit',score:51,duration:11,cooldown:68,targets:byFurniture(layouts,['sofa','chair','bench','cushion'],[start.room])},
    {kind:'hide',pose:'sit',score:person&&trust<50?80:joy<30?68:22,duration:15,cooldown:77,targets:byFurniture(layouts,['shelf','bed'],['sleep','home'])},
    {kind:'inspect',pose:'curious',score:42+personality.curiosity*.27,duration:8,cooldown:53,targets:byFurniture(layouts,['plant','basket','scratchingPost'],[start.room])},
  ]
  const ranked=options.filter(option=>option.score>0 && option.targets.length &&
    (cat.recent?.[option.kind]??0)+option.cooldown*SECOND<now).map(option=>{
    const repeat=option.kind===cat.action?.kind?34:0
    return {...option,weight:option.score+hash(seed,option.kind)*18-repeat}
  }).sort((a,b)=>b.weight-a.weight)
  for (const option of ranked) {
    const destination=closestRoute(start,option.targets,layouts,{cat:true})
    if (destination) return {...option,steps:destination.steps}
  }
  return {kind:'idle',pose:'idle',duration:8,steps:[]}
}

export function initialMisket(layouts, now) {
  const floor=freeFloor({x:.8,z:1.5},'sleep',layouts,{cat:true}) || {x:0,z:0}
  return {track:stationary({...floor,room:'sleep'},now),nextAt:now,cycle:0,visitAt:visitTime(now,0)}
}

export function decideMisket(world, context, now) {
  if (!context.activeUsers.size || world.cat.nextAt>now) return world.cat
  let start=poseAt(world.cat,now)
  const safe=freeFloor(start,start.room,context.layouts,{cat:true})
  if (!safe) return {...world.cat,nextAt:now+5*SECOND}
  start={...start,...safe}
  const choice=chooseBehavior(world.cat,start,world,context,now)
  const track=timedRoute(start,choice.steps,now,CAT_SPEED)
  const arrived=track.at(-1).t
  const linger=choice.signature?choice.duration:choice.duration+Math.floor(hash(Math.floor(now/SECOND),choice.kind)*5)
  let pose=choice.pose
  if (pose==='eat'&&!bowlHasFood(context.pet,arrived)) pose='attention'
  const until=arrived+linger*SECOND
  const end=track.at(-1),cycle=(world.cat.cycle||0)+1
  const anchor=choice.face?{x:end.x,z:end.z,rotation:facing(end,choice.face)}:null
  return {track,action:{kind:choice.kind,pose,start:arrived,until,...(anchor?{anchor}:{}),...(choice.signature?{signature:choice.signature.id}:{})},nextAt:until+3*SECOND,
    visitAt:choice.kind==='visit'||!world.cat.visitAt?visitTime(until,cycle):world.cat.visitAt,
    cycle,recent:{...world.cat.recent,[choice.kind]:arrived}}
}

export function catForScene(actor, now, pet) {
  const point=poseAt(actor,now)
  if (!point) return null
  let mode=point.moving?'walk':point.state==='idle'?'idle':point.state
  if (mode==='eat'&&!bowlHasFood(pet,now)) mode='attention'
  const emotion=catEmotion(pet,now,mode).id
  const thought=mode==='attention'&&emotion==='hungry'?'Mama?':
    mode==='attention'?'Miyav…':''
  const state={...point,id:'shared-misket',mode,emotion,thought,route:point.moving?[{x:point.x,z:point.z}]:[],
    journey:null,shared:true,elapsed:Math.max(0,(now-point.at)/1000)}
  if(mode==='signature'&&actor.action?.signature)state.performance={id:actor.action.signature,token:String(actor.action.start),character:pet?.character||'misket',duration:(actor.action.until-actor.action.start)/1000}
  if (mode==='sleep') state.restUntil=actor.action.until
  if (mode==='play') state.toyInteraction={toy:pet?.toy||'yarn',token:String(point.at),time:state.elapsed,duration:8}
  return state
}
