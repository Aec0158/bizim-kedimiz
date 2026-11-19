import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCatBehavior} from '../src/catBehavior.js'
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

// 3D house (GodotHouse): rooms are one building, so the cat walks through the shared doorway at a natural
// pace while the camera glides; the Salon↔bedroom/kitchen doorways keep the cat continuous in world space.
const OFFSET={home:[0,0],sleep:[-12,0],feed:[0,-12],bath:[-12,-12]}  // room origins in room units (6 m = 12 units)
function walkThrough(from,target,dt=1/30){
 const now=Date.UTC(2026,10,16,12),cat=createCatBehavior(from,{walkThrough:true});let changed=0,elapsed=0,exitAt=null,last=null,biggest=0
 const props={room:from,layout:{items:defaultRoomLayout(from)},pet:{hunger:80,joy:80,energy:80,updatedAt:now},now,preferences:{motion:false},onRoomChange:room=>{changed++;exitAt=elapsed;props.room=room;props.layout={items:defaultRoomLayout(room)}}}
 cat.update(props,0);props.command={id:1,type:'navigate',room:target}
 do{cat.update(props,dt);elapsed+=dt
  const world=[cat.state.x+OFFSET[cat.state.room][0],cat.state.z+OFFSET[cat.state.room][1]]
  if(last)biggest=Math.max(biggest,Math.hypot(world[0]-last[0],world[1]-last[1]));last=world
 }while(cat.state.journey&&elapsed<5)
 return {cat,changed,elapsed,exitAt,biggest}
}
test('walk-through journeys cross the shared doorway without a jump and at a visible pace',()=>{
 for(const [from,target] of [['home','sleep'],['sleep','home'],['home','feed'],['feed','home']]){
  const r=walkThrough(from,target)
  assert.equal(r.changed,1);assert.equal(r.cat.state.room,target);assert.equal(r.cat.state.journey,null)
  assert.ok(r.exitAt>=.25&&r.exitAt<=.9,`${from}->${target} exit ${r.exitAt}`)
  assert.ok(r.elapsed>.5&&r.elapsed<=1.8,`${from}->${target} total ${r.elapsed}`)
  // At most one frame of running (12 units/s at 30 fps) plus the doorway threshold gap.
  assert.ok(r.biggest<.7,`${from}->${target} jump ${r.biggest}`)
 }
})
test('walk-through navigation without a shared doorway still switches (bathroom) and taps fall back',()=>{
 const r=walkThrough('home','bath');assert.equal(r.changed,1);assert.equal(r.cat.state.room,'bath');assert.equal(r.cat.state.journey,null)
 const cat=createCatBehavior('sleep',{walkThrough:true}),props={room:'sleep',layout:{items:defaultRoomLayout('sleep')},pet:{hunger:80,joy:80,energy:80,updatedAt:Date.now()},now:Date.now(),preferences:{motion:false},onRoomChange(){}}
 cat.update(props,0);assert.equal(cat.go('feed'),false);assert.equal(cat.state.journey,null)
 assert.equal(cat.go('home'),true);assert.equal(cat.state.journey.stage,'exit');assert.equal(cat.state.message,'')
})
