import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeView,project,unproject,wallPoint,snapPosition,compareDepth,historyChange,historyStep,polygonContains} from '../src/isometric.js'
import {resolveLayout,defaultLook,item,placementIssue,findWalkPath} from '../src/roomCatalog.js'
import {createCatBehavior} from '../src/catBehavior.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`)
test('isometric round trips preserve world positions at phone and desktop sizes, zoom and height',()=>{
 for(const [w,h] of [[360,460],[390,468],[412,540],[1000,680]])for(const zoom of [1,1.25])for(const p of [{x:0,z:0,y:0},{x:-4.25,z:3.75,y:0},{x:2,z:-3,y:1.8}]){const view=makeView(w,h,zoom),actual=unproject(project(p,view),view,p.y);near(actual.x,p.x);near(actual.z,p.z)}
})
test('wall projections recover hanging height without storing screen pixels',()=>{
 const view=makeView(390,430);for(const p of [{x:-5.72,z:3.2,y:2.3,wall:'left'},{x:2.8,z:-5.72,y:3.1,wall:'back'}]){const actual=wallPoint(project(p,view),view,p.wall);near(actual.x,p.x);near(actual.y,p.y);near(actual.z,p.z)}
 assert.deepEqual(snapPosition({x:.37,z:-1.13} ),{x:.25,z:-1.25})
})
test('depth uses room feet and footprint precedence, and carpets remain beneath furniture and cat',()=>{
 const back={id:'back',x:0,z:-3,w:2,d:1,layer:1},front={id:'front',x:0,z:2,w:.6,d:.6,layer:1},rug={id:'rug',x:5,z:5,w:3,d:3,layer:0};assert.ok(compareDepth(back,front)<0);assert.ok(compareDepth(front,back)>0);assert.ok(compareDepth(rug,back)<0)
 assert.equal(polygonContains({x:2,y:2},[{x:0,y:0},{x:4,y:0},{x:4,y:4},{x:0,y:4}]),true)
})
test('one drag is one history checkpoint, redo restores the final position, branching clears redo',()=>{
 const a={items:{'0':item('chair',0,0)}},b={items:{'0':item('chair',1,0)}},c={items:{'0':item('chair',2,0)}}
 let h=historyChange({undo:[],redo:[]},a,b);h=historyChange(h,b,c,false);assert.equal(h.undo.length,1);h=historyStep(h,c,'undo');assert.equal(h.current.items['0'].x,0);h=historyStep(h,h.current,'redo');assert.equal(h.current.items['0'].x,2);h=historyStep(h,h.current,'undo');h=historyChange(h,h.current,b);assert.equal(h.redo.length,0)
})
test('legacy saved room transforms, art and empty saved layouts survive presentation redesign',()=>{
 const saved={revision:8,items:{'7':item('painting',-5.72,3,{wall:'left',y:2.9,art:'classic-mona',scale:.75})},look:{...defaultLook('home'),wallpaper:'plain'}};const before=JSON.stringify(saved),actual=resolveLayout('home',saved);assert.equal(actual.items['7'].art,'classic-mona');assert.equal(actual.items['7'].y,2.9);assert.equal(actual.revision,8);assert.equal(JSON.stringify(saved),before);assert.deepEqual(resolveLayout('home',{...saved,items:{}}).items,{})
})
test('bounded furniture collisions and paths remain valid under quarter turns and rug layering',()=>{
 const items={'0':item('sofa',0,0,{rotation:90})};assert.match(placementIssue(item('chair',0,0),items,'home','1'),/başka/);assert.equal(placementIssue(item('rug',0,0),items,'home','2'),'');const path=findWalkPath({x:-4,z:0},{x:4,z:0},items);assert.ok(path.length);for(const p of path)assert.ok(!(Math.abs(p.x)<.7+.31&&Math.abs(p.z)<1.5+.31))
})
test('cat keeps a stable identity, follows reachable ground and reacts to confirmed care changes',()=>{
 const behavior=createCatBehavior('home'),pet={hunger:80,energy:80,updatedAt:Date.now(),actions:{}},p={room:'home',pet,now:Date.now(),preferences:{motion:false},layout:{items:{'0':item('bed',0,0)},look:defaultLook('home')},onReaction(){},onTravel(){}};behavior.update(p,.02);const id=behavior.state.id;behavior.moveTo({x:4,z:0});for(let i=0;i<500;i++){behavior.update(p,.03);assert.ok(!(Math.abs(behavior.state.x)<1.6+.2&&Math.abs(behavior.state.z)<2.2+.2))}assert.equal(behavior.state.id,id);behavior.update({...p,pet:{...pet,actions:{pet:Date.now()+1800000}}},.03);assert.equal(behavior.state.mode,'pet')
})
test('all door journeys retain one cat, walk before changing rooms and enter through the return door',()=>{
 const behavior=createCatBehavior('home'),id=behavior.state.id;let area='home',busy=false,changes=0
 const p=()=>({room:area,pet:{hunger:80,energy:80,updatedAt:Date.now(),actions:{}},now:Date.now(),preferences:{motion:false},layout:resolveLayout(area),onReaction(){},onTravel(v){busy=v},onRoomChange(next){area=next;changes++}})
 behavior.update(p(),.02)
 for(const target of ['sleep','home','feed','home','bath','home']){const before=changes;behavior.travel(target);assert.equal(busy,true);assert.equal(changes,before);let steps=0;while((busy||area!==target)&&steps++<1400)behavior.update(p(),.025);assert.ok(steps<1400,`journey to ${target} finishes`);assert.equal(area,target);assert.equal(behavior.state.id,id);assert.equal(behavior.state.journey,null);assert.equal(changes,before+1)}
})
test('scene objects retain placement IDs instead of being overwritten by product catalog IDs',async()=>{
 const {assetDescriptor}=await import('../src/illustratedAssets.js');const a=assetDescriptor('15',item('cactus',0,1),'home'),b=assetDescriptor('16',item('cactus',2,1),'home');assert.equal(a.id,'15');assert.equal(b.id,'16');assert.equal(a.assetId,'cactus');assert.equal(a.roomId,'home');assert.equal(a.renderAnchor,'floor-center');assert.equal(assetDescriptor('3',item('painting',-3,-5.72),'home').renderAnchor,'wall-center')
})
test('toy basket interaction walks to a reachable place and plays the selected toy without changing care stats',()=>{
 const behavior=createCatBehavior('home'),now=Date.now(),pet={hunger:80,energy:80,updatedAt:now,actions:{}},props={room:'home',pet,now,preferences:{motion:false},layout:{items:{'0':item('basket',2,0)},look:defaultLook('home')},onReaction(){},onTravel(){},personality:{activity:80,playfulness:70}};behavior.update(props,.01);const before=JSON.stringify(pet),id=behavior.state.id;props.command={id:1,type:'furniture',product:'basket',active:true};behavior.update(props,.01);assert.equal(behavior.state.mode,'seekToy');for(let i=0;i<300&&behavior.state.route.length;i++)behavior.update(props,.02);assert.equal(behavior.state.mode,'play');assert.equal(behavior.state.toyInteraction.toy,'yarn');assert.equal(behavior.state.toyInteraction.duration,8);assert.equal(behavior.state.id,id);assert.equal(JSON.stringify(pet),before)
})
