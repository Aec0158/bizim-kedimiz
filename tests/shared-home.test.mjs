import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaultAvatar,validAvatar} from '../functions/world/appearance.js'
import {careEffect} from '../functions/world/effects.js'
import {activeDoors,distance,facing,poseAt,routeTo,timedRoute,WALK_SPEED,worldLayouts} from '../functions/world/navigation.js'
import {disconnectActor,evolveWorld,validateCommand,worldFrame} from '../functions/world/simulation.js'
import {decideMisket} from '../functions/world/misket.js'
import {sampleHomeActor} from '../src/homeActors.js'
import {ROOM_ORIGINS} from '../functions/shared/houseNavigation.js'

const BASE=1700000000000
const owner='owner',peer='partner'
const sessions={
 [owner]:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
 [peer]:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
}

function context({now=BASE,layouts=worldLayouts(),active=[owner,peer],pet={}}={}){
 return {now,layouts,layoutVersion:'0:0:0:0',owner,members:new Set([owner,peer]),activeUsers:new Set(active),
  personality:{affection:54,sociability:54,activity:50,curiosity:56,playfulness:58},pet,houseCare:{}}
}
const command=(uid,type,seq=1,data={})=>({type,session:sessions[uid],seq,...data})
const run=(world,uid,type,seq,data,at)=>evolveWorld(world,uid,command(uid,type,seq,data),context({now:at}))
const joined=()=>{
 const first=run(null,owner,'join',0,{},BASE)
 return run(first,peer,'join',0,{},BASE+50)
}

test('the server and Godot have identical physical doorway geometry',()=>{
 assert.deepEqual(readFileSync('functions/shared/house_plan.json'),readFileSync('godot/house_plan.json'))
})

test('both avatars spawn separately and a partner joining does not move the first one',()=>{
 let world=run(null,owner,'join',0,{},BASE)
 assert.equal(poseAt(world.players[owner],BASE).room,'sleep')
 world=run(world,owner,'door',1,{room:'home'},BASE+100)
 const waypoint=world.players[owner].track.at(-1)
 assert.equal(waypoint.room,'home')
 const next=run(world,peer,'join',0,{},waypoint.t+50)
 assert.deepEqual(next.players[owner],world.players[owner])
 assert.equal(poseAt(next.players[peer],waypoint.t+50).room,'sleep')
 const siblings=joined()
 assert.ok(distance(poseAt(siblings.players[owner],BASE+100),poseAt(siblings.players[peer],BASE+100))>=1.6)
})

test('a character saved in the normal home is available on the first shared session',()=>{
 const startingAppearance={look:{...defaultAvatar(),hair:'curls'},version:4}
 const world=evolveWorld(null,owner,command(owner,'join',0),{...context(),startingAppearance})
 assert.deepEqual(world.players[owner].look,startingAppearance.look)
 assert.equal(world.players[owner].appearanceVersion,4)
})

test('navigation sweeps around furniture, opens door thresholds and keeps the same speed at any sampling rate',()=>{
 const layouts=worldLayouts(),start={room:'home',x:0,z:2.6},goal={room:'bath',x:.4,z:1.4}
 const route=routeTo(start,goal,layouts)
 assert.ok(route?.length>4)
 const track=timedRoute(start,route,BASE)
 assert.equal(track.at(-1).room,'bath')
 const threshold=track.findIndex((point,index)=>index>0&&point.room!==track[index-1].room)
 assert.ok(threshold>0)
 const world=(p)=>[p.x+ROOM_ORIGINS[p.room][0],p.z+ROOM_ORIGINS[p.room][1]]
 assert.deepEqual(world(track[threshold]),world(track[threshold-1]))
 assert.ok(activeDoors({track},track[threshold].t).includes(track[threshold].door))
 for(let i=1;i<track.length;i++){
  const a=world(track[i-1]),b=world(track[i]),speed=1000*Math.hypot(a[0]-b[0],a[1]-b[1])/(track[i].t-track[i-1].t)
  assert.ok(speed<=WALK_SPEED+.002)
 }
 assert.equal(poseAt({track},track.at(-1).t-500).moving,true)
 assert.equal(poseAt({track},track.at(-1).t+100).moving,false)
 const blocked=layouts.home.items[Object.keys(layouts.home.items).find(key=>layouts.home.items[key].product==='sofa')]
 assert.equal(routeTo(start,{room:'home',x:blocked.x,z:blocked.z},layouts),null)
 assert.equal(routeTo(start,goal,layouts,{adjacent:true}),null)
})

test('arriving at the same door makes space for the player already in the room',()=>{
 let world=joined()
 world=run(world,owner,'door',1,{room:'home'},BASE+100)
 const settled=world.players[owner].track.at(-1)
 world=run(world,peer,'door',1,{room:'home'},settled.t+50)
 const arriving=world.players[peer].track.at(-1)
 assert.equal(arriving.room,'home')
 assert.ok(distance(settled,arriving)>=1.51)
})

test('new taps replace the uncompleted route while replayed commands do not move the avatar',()=>{
 let world=joined()
 world=run(world,owner,'move',1,{room:'sleep',point:{x:2.5,z:3.2}},BASE+200)
 const t=BASE+640, before=poseAt(world.players[owner],t)
 const target={x:-1.3,z:2.1}
 const next=run(world,owner,'move',2,{room:'sleep',point:target},t)
 assert.ok(distance(before,poseAt(next.players[owner],t))<.001)
 assert.ok(distance(poseAt(next.players[owner],BASE+10000),target)<.002)
 const replay=run(next,owner,'move',1,{room:'sleep',point:{x:2.5,z:3.2}},t+110)
 assert.deepEqual(replay.players[owner].track,next.players[owner].track)
 assert.throws(()=>validateCommand(command(owner,'move',3,{room:'yard',point:target})),/zemininde/)
 assert.throws(()=>evolveWorld(next,'stranger',command(owner,'join'),context()),{code:'permission-denied'})
})

test('two independent occupants use different bed anchors',()=>{
 let world=joined()
 const layouts=worldLayouts()
 const id=Object.keys(layouts.sleep.items).find(key=>layouts.sleep.items[key].product==='bed')
 world=run(world,owner,'object',1,{item:id},BASE+150)
 world=run(world,peer,'object',1,{item:id},BASE+200)
 const first=world.players[owner].action,second=world.players[peer].action
 assert.equal(first.kind,'bed')
 assert.equal(second.kind,'bed')
 assert.notEqual(first.slot,second.slot)
 assert.ok(distance(first.anchor,second.anchor)>.9)
 assert.equal(poseAt(world.players[owner],first.start+650).state,'sleeping')
})

test('partner consent schedules one rendezvous and disconnect cancels the pair without changing rooms',()=>{
 let world=joined()
 world=run(world,owner,'invite',1,{peer,kind:'hug'},BASE+150)
 assert.equal(world.invite.to,peer)
 assert.equal(world.pair,undefined)
 const invitation=world.invite.id
 world=run(world,peer,'reply',1,{invitation,accept:true},BASE+220)
 assert.ok(world.pair)
 const start=world.pair.start
 assert.equal(world.players[owner].action.start,start)
 assert.equal(world.players[peer].action.start,start)
 assert.equal(poseAt(world.players[owner],start+700).state,'hug')
 const end=disconnectActor(world,peer,sessions[peer],start+1000)
 assert.equal(end.pair,undefined)
 assert.ok(end.players[peer].parked)
 assert.equal(poseAt(end.players[peer],start+1100).room,'sleep')
 assert.equal(worldFrame(end,owner,new Set([owner]),start+1100,{}).players[peer],undefined)
 const rejoin=evolveWorld(end,peer,command(peer,'join'),context({now:start+1300}))
 assert.equal(rejoin.players[peer].parked,undefined)
 assert.ok(distance(poseAt(rejoin.players[peer],start+1300),poseAt(end.players[peer],start+1300))<.001)
})

test('shared cat does not create food, and observations share its timed behavior',()=>{
 const pet={hunger:4,energy:85,joy:63,updatedAt:BASE}
 let world=evolveWorld(null,owner,command(owner,'join'),context({pet}))
 world=evolveWorld(world,peer,command(peer,'join'),context({pet,now:BASE+60}))
 const at=world.cat.action.start+1000
 assert.equal(world.cat.action.kind,'food')
 assert.equal(poseAt(world.cat,at).state,'attention')
 const both=new Set([owner,peer])
 assert.deepEqual(worldFrame(world,owner,both,at,pet).cat,worldFrame(world,peer,both,at,pet).cat)
})

test('care consumes exactly one selected portion and repeated completion cannot grant a second reward',()=>{
 const room={members:{ownerUid:owner,partnerUid:peer},profiles:{[owner]:{name:'Ahmet'}},
  pet:{hunger:42,joy:70,energy:77,updatedAt:BASE},
  pantry:{starterGranted:{by:owner,at:BASE},stock:{dryTavuk:120}}}
 const event={id:'feed-check',uid:owner,kind:'feed',at:BASE+1500}
 const once=careEffect(room,event)
 assert.equal(once.pet.careCount,1)
 assert.equal(once.pantry.stock.dryTavuk,60)
 assert.strictEqual(careEffect(once,event),once)
 assert.equal(careEffect(room,{...event,uid:'other'}),null)
})

test('appearance selection is bounded and belongs to the authenticated avatar only',()=>{
 const world=joined(),look={...defaultAvatar(),hair:'curls',eyes:'blue',accessory:'scarf'}
 assert.equal(validAvatar(look),true)
 assert.equal(validAvatar({...look,hat:'https://example.com'}),false)
 const changed=run(world,owner,'appearance',1,{look},BASE+200)
 assert.deepEqual(changed.players[owner].look,look)
 assert.notDeepEqual(changed.players[peer].look,look)
 assert.equal(changed.players[owner].appearanceVersion,2)
})

test('controlling the personal avatar leaves Misket’s route unchanged',()=>{
 const boot={...context(),startRoom:'home'}
 const world=evolveWorld(null,owner,command(owner,'join',0),boot)
 const moved=evolveWorld(world,owner,command(owner,'move',1,{room:'home',point:{x:1,z:2}}),{...boot,now:BASE+100})
 assert.equal(poseAt(moved.players[owner],BASE+100).room,'home')
 assert.notDeepEqual(moved.players[owner].track,world.players[owner].track)
 assert.deepEqual(moved.cat,world.cat)
 assert.deepEqual(moved.effects,undefined)
})

test('Misket picks both standard behaviors and signatures through autonomous ticks',()=>{
 const boot={...context(),startRoom:'home',signatures:[{id:'signature-example',length:4}]}
 let world=evolveWorld(null,owner,command(owner,'join',0),boot)
 const seen=new Set()
 for(let i=0;i<22;i++){
  const now=world.cat.action.start+50
  const frame=worldFrame(world,owner,boot.activeUsers,now,boot.pet)
  seen.add(frame.cat.mode)
  if(frame.cat.mode==='signature')assert.equal(frame.cat.performance.id,'signature-example')
  world=evolveWorld(world,owner,command(owner,'tick',0),{...boot,now:world.cat.nextAt+1})
  assert.equal(world.effects,undefined)
 }
 assert.ok(seen.has('signature')&&seen.size>2)
})

test('manual care is requested only when the player reaches each bowl or litter box',()=>{
 for(const [room,product,kind] of [['feed','food','feed'],['feed','water','water'],['bath','litter','litter']]){
  const boot={...context(),startRoom:room}
  const original=evolveWorld(null,owner,command(owner,'join',0),boot)
  const item=Object.entries(boot.layouts[room].items).find(([,value])=>value.product===product)[0]
  const at=BASE+100
  const planned=evolveWorld(original,owner,command(owner,'object',1,{item}),{...boot,now:at})
  const action=planned.players[owner].action
  assert.equal(action.kind,kind)
  assert.equal(planned.effects,undefined)
  const arrived=evolveWorld(planned,owner,command(owner,'tick',0),{...boot,now:action.start+10})
  assert.equal(arrived.effects[owner].kind,kind)
  assert.deepEqual(arrived.cat,planned.cat)
 }
})

test('online peers sample their own exact floor coordinates and active dance from the same clock',()=>{
 const world=joined()
 const start={room:'feed',x:1.25,z:2.3,rotation:0,t:BASE}
 const end={...start,x:2.25,z:3.3,t:BASE+2000}
 const appearance={look:defaultAvatar(),appearanceVersion:1}
 const sessions=[{updatedAt:BASE,track:[start,end]}]
 const middle=sampleHomeActor(sessions,appearance,BASE+1000).player
 assert.equal(middle.room,'feed')
 assert.equal(middle.x,1.75)
 assert.equal(middle.z,2.8)
 const dancing=run(world,owner,'gesture',1,{kind:'dance_step'},BASE+400).players[owner]
 sessions[0]={...dancing,updatedAt:BASE+400}
 assert.equal(sampleHomeActor(sessions,appearance,BASE+500).player.state,'dance_step')
 assert.equal(sampleHomeActor(sessions,appearance,BASE+91000),null)
 assert.equal(sampleHomeActor([],appearance,BASE+500),null)
})

test('Misket walks through rooms to visit an idle player and faces them',()=>{
 const world=joined()
 const at=BASE+40000
 const spot={x:-.25,z:1.25,room:'sleep',rotation:0,t:BASE}
 world.players[owner].track=[spot]
 world.cat.track=[{x:0,z:2,room:'home',rotation:0,t:BASE}]
 world.cat.nextAt=at
 world.cat.visitAt=at
 const happy={hunger:90,energy:90,joy:90,updatedAt:BASE}
 const settings=context({now:at,active:[owner],pet:happy})
 const cat=decideMisket(world,settings,at)
 assert.equal(cat.action.kind,'visit')
 const near=poseAt(cat,cat.action.start+500)
 assert.equal(near.room,'sleep')
 assert.ok(distance(near,spot)<1.5)
 assert.equal(near.rotation,facing(near,spot))
 assert.ok(cat.visitAt>cat.action.until)
 world.players[owner].commandAt=at-200
 assert.notEqual(decideMisket(world,settings,at).action.kind,'visit')
})

test('when petting starts, Misket turns to face the arriving character',()=>{
 let world=joined()
 world.cat={...world.cat,nextAt:BASE+100000,track:[{room:'sleep',x:0,z:2,rotation:0,t:BASE}]}
 world=run(world,owner,'cat',1,{},BASE+400)
 const player=world.players[owner],at=player.action.start+100
 world=run(world,owner,'tick',0,{},at)
 assert.equal(world.cat.action.kind,'petting')
 const cat=poseAt(world.cat,at)
 assert.equal(cat.rotation,facing(cat,player.track.at(-1)))
})
