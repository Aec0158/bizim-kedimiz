import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCatBehavior} from '../src/catBehavior.js'
import {ROOM_ORIGINS,ROOM_PORTALS,portalRoutes} from '../src/houseNavigation.js'
import {defaultRoomLayout,productById,bounds} from '../src/roomCatalog.js'

function journey(target,dt){
 let elapsed=0,changed=0
 const cat=createCatBehavior(),now=Date.UTC(2026,10,16,12),props={room:'home',layout:{items:defaultRoomLayout('home')},pet:{hunger:80,joy:80,energy:80,updatedAt:now},now,preferences:{motion:false},onRoomChange:room=>{changed++;props.room=room;props.layout={items:defaultRoomLayout(room)}}}
 cat.update(props,0);props.command={id:1,type:'travel',room:target}
 do{
  cat.update(props,dt);elapsed+=dt
  // Every sampled floor position stays outside solid furniture in that room.
  for(const item of Object.values(props.layout.items))if(productById(item.product).solid&&cat.state.room===props.room){const b=bounds(item);assert.ok(Math.abs(cat.state.x-item.x)>=b.w/2+.3||Math.abs(cat.state.z-item.z)>=b.d/2+.3,`${target}/${item.product}`)}
 }while(cat.state.journey&&elapsed<10)
 return {elapsed,changed,cat}
}
test('room journeys stay animated, collision-safe and finish within 0.5 seconds at different frame rates',()=>{
 for(const target of ['feed','sleep','bath'])for(const dt of [1/60,1/30,.1]){const result=journey(target,dt);assert.equal(result.changed,1);assert.equal(result.cat.state.room,target);assert.equal(result.cat.state.journey,null);assert.ok(result.elapsed>0&&result.elapsed<=.5,`${target} ${dt}: ${result.elapsed}`)}
})

test('explicit navigation opens immediately and enters through the destination door with the same cat',()=>{
 const cat=createCatBehavior(),id=cat.state.id,now=Date.now();let changes=0
 const props={room:'home',layout:{items:defaultRoomLayout('home')},pet:{hunger:80,energy:80,joy:80,updatedAt:now},now,preferences:{motion:false},onRoomChange:room=>{changes++;props.room=room;props.layout={items:defaultRoomLayout(room)}}}
 cat.update(props,0);props.command={id:1,type:'navigate',room:'feed'};cat.update(props,0)
 assert.equal(changes,1);assert.equal(cat.state.journey.stage,'waiting')
 cat.update(props,0);assert.equal(cat.state.journey.stage,'enter');assert.ok(cat.state.x< -4)
 for(let i=0;i<10;i++)cat.update(props,.025)
 assert.equal(cat.state.journey,null);assert.equal(cat.state.id,id);assert.equal(cat.state.room,'feed')
})

const ROOM_IDS=Object.keys(ROOM_ORIGINS)
const layouts=Object.fromEntries(ROOM_IDS.map(room=>[room,{items:defaultRoomLayout(room)}]))

function walkThrough(from,target,dt=1/30,motion=true){
 const now=Date.UTC(2026,10,16,12),cat=createCatBehavior(from,{walkThrough:true})
 const changes=[],busy=[],frames=[]
 const props={
  room:from,layout:layouts[from],preparedLayouts:layouts,
  pet:{hunger:80,joy:80,energy:80,updatedAt:now},now,motion,preferences:{motion:false},
  onTravel(value){busy.push(value)},
  onRoomChange(room){changes.push(room);props.room=room;props.layout=layouts[room]}
 }
 cat.update(props,0)
 props.command={id:1,type:'navigate',room:target}
 let elapsed=0
 do{
  const {room,x,z,journey}=cat.update(props,dt)
  elapsed+=dt
  frames.push({room,x,z,journey:journey&&{...journey},elapsed})
 }while(cat.state.journey&&elapsed<12)
 return {cat,changes,busy,frames,elapsed}
}

for(const from of ROOM_IDS)for(const target of ROOM_IDS.filter(r=>r!==from)){
 test(`${from} → ${target} walks continuously across every shared doorway`,()=>{
  const r=walkThrough(from,target)
  assert.deepEqual(r.changes,[target])
  assert.deepEqual(r.busy,[true,false])
  assert.equal(r.cat.state.room,target)
  assert.equal(r.cat.state.journey,null)
  const candidates=portalRoutes(from,target)
  assert.ok(r.elapsed>=1&&r.elapsed<=12)
  let previous={room:from,x:0,z:2.4},crossings=[]
  const world=({room,x,z})=>[x+ROOM_ORIGINS[room][0],z+ROOM_ORIGINS[room][1]]
  for(const frame of r.frames){
   const [ax,az]=world(previous),[bx,bz]=world(frame)
   assert.ok(Math.hypot(bx-ax,bz-az)<=4/30+.001,`world-space jump: ${ax},${az} to ${bx},${bz}`)
   for(const item of Object.values(layouts[frame.room].items)){
    if(!productById(item.product).solid)continue
    const b=bounds(item)
    assert.ok(Math.abs(frame.x-item.x)>=b.w/2+.28||Math.abs(frame.z-item.z)>=b.d/2+.28,`collision: ${frame.room}/${item.product}`)
   }
   if(frame.room!==previous.room){
    const portal=ROOM_PORTALS[previous.room].find(portal=>portal.to===frame.room)
    assert.ok(portal,`No shared wall: ${previous.room} → ${frame.room}`)
    assert.equal(frame.journey.stage,'enter')
    assert.equal(frame.journey.door,portal.key)
    assert.deepEqual({x:frame.x,z:frame.z},portal.entry)
    assert.deepEqual(world(frame),world({room:previous.room,...portal.exit}))
    assert.ok(Math.hypot(previous.x-portal.exit.x,previous.z-portal.exit.z)<.41)
    crossings.push(portal)
   }
   previous=frame
  }
  assert.ok(candidates.some(candidate=>candidate.length===crossings.length&&candidate.every((portal,index)=>portal===crossings[index])))
 })
}

test('reduced motion still walks through an intermediate room before reaching the destination',()=>{
 const r=walkThrough('home','bath',1/30,false)
 assert.deepEqual(r.changes,['bath'])
 const visited=[...new Set(r.frames.map(frame=>frame.room))]
 assert.equal(visited.length,3)
 assert.equal(visited[0],'home')
 assert.match(visited[1],/^(feed|sleep)$/)
 assert.equal(visited[2],'bath')
 assert.equal(r.frames[0].journey.stage,'approach')
 assert.equal(r.cat.state.journey,null)
})

test('diagonal travel uses the shorter of the two doorway routes from the current position',()=>{
 for(const [x,z,next] of [[0,-4,'feed'],[-4,0,'sleep']]){
  const cat=createCatBehavior('home',{walkThrough:true})
  const empty=Object.fromEntries(ROOM_IDS.map(id=>[id,{items:{}}]))
  cat.update({room:'home',layout:empty.home,preparedLayouts:empty,pet:{},now:Date.now(),preferences:{motion:false}},0)
  Object.assign(cat.state,{x,z})
  assert.equal(cat.travel('bath'),true)
  assert.equal(cat.state.journey.to,next)
 }
})
