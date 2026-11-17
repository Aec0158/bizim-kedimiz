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
