import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaultRoomLayout,placementIssue,newPlacement,item,findWalkPath,resolveLayout,MAX_ITEMS} from '../src/roomCatalog.js'
test('outside and invalid walking targets never append a point beyond the room',()=>{
 for(const target of [{x:0,z:9},{x:-8,z:0},{x:Infinity,z:0},{x:0,z:NaN}])assert.deepEqual(findWalkPath({x:0,z:0},target,{}),[])
 assert.ok(findWalkPath({x:0,z:0},{x:0,z:-5.723},{}).length>0)
})
test('all default rooms have valid placements and preserve a deliberately empty saved room',()=>{
 for(const room of ['home','sleep','feed','bath']){const items=defaultRoomLayout(room);for(const [id,v] of Object.entries(items))assert.equal(placementIssue(v,items,room,id),'',`${room}/${v.product}`)}
 assert.deepEqual(resolveLayout('home',{revision:1,look:{wall:'#ffffff'}}).items,{})
})
test('floor and wall placement rejects overlap, door blocking and bounds overflow',()=>{
 const items={'0':item('sofa',0,0)}
 assert.match(placementIssue(item('bed',0,0),items,'home','1'),/başka bir eşya/)
 assert.match(placementIssue(item('chair',0,-5),{},'home','1'),/Kapıya/)
 assert.match(placementIssue(item('painting',0,-5.72,{y:2,wall:'back'}),{},'home','1'),/Kapı/)
 assert.match(placementIssue(item('window',-5.72,5.3,{wall:'left'}),{},'home','1'),/duvarın/)
 assert.equal(placementIssue(item('rug',0,0),items,'home','1'),'')
})
test('catalog chooses a valid free slot and refuses to exceed the bounded room capacity',()=>{
 const items=defaultRoomLayout('home'),placed=newPlacement('painting',items,'home','classic-wave');assert.equal(placementIssue(placed.value,items,'home',placed.id),'');assert.equal(placed.value.art,'classic-wave')
 const full=Object.fromEntries(Array.from({length:MAX_ITEMS},(_,i)=>[String(i),item('rug',0,0)]));assert.throws(()=>newPlacement('plant',full,'home'),/32/)
})
test('catalog can add while a lazy 3D renderer has not supplied a cat position yet',()=>{
 const items=defaultRoomLayout('home'),placed=newPlacement('cactus',items,'home',undefined,{}, {cat:null,checkDoors:true})
 assert.equal(placementIssue(placed.value,items,'home',placed.id),'')
 const bed=newPlacement('bed',{},'sleep',undefined,{}, {cat:null,checkDoors:true})
 assert.ok(Math.abs(bed.value.x)>(3.2*bed.value.scale)/2+.4||Math.abs(bed.value.z-2.4)>(4.4*bed.value.scale)/2+.4)
})
test('cat routes around moved furniture rather than crossing it',()=>{
 const objects={'0':item('bed',0,0)},path=findWalkPath({x:-4,z:0},{x:4,z:0},objects);assert.ok(path.length>0);assert.ok(Math.hypot(path.at(-1).x-4,path.at(-1).z)<.1)
 for(const point of path)assert.equal(Math.abs(point.x)<1.6+.31&&Math.abs(point.z)<2.2+.31,false)
 assert.ok(path.some(p=>Math.abs(p.z)>2.5))
})
test('portrait classic paintings keep their natural frame proportions',async()=>{
 const {dimensions}=await import('../src/roomCatalog.js');const portrait=dimensions(item('painting',0,0,{art:'classic-mona'}));assert.ok(portrait.h>portrait.w);const placed=newPlacement('painting',defaultRoomLayout('home'),'home','classic-mona');assert.equal(placementIssue(placed.value,defaultRoomLayout('home'),'home',placed.id),'')
})
test('adding furniture avoids a cat standing on the preferred placement and preserves door access',async()=>{
 const {layoutIssue,doorAccessIssue,PRODUCTS}=await import('../src/roomCatalog.js')
 for(const room of ['home','sleep','feed','bath'])for(const {id:product} of PRODUCTS){
  const items=defaultRoomLayout(room),cat={x:0,z:1},next=newPlacement(product,items,room,undefined,{}, {cat,checkDoors:true}),all={...items,[next.id]:next.value};assert.equal(layoutIssue(all,room,cat),'',`${room}/${product}`);assert.equal(doorAccessIssue(all,room,cat),'',`${room}/${product}`)
 }
})
test('a new solid object cannot cover existing food, water or litter even though those are walkable',()=>{
 for(const product of ['food','water','litter']){const items={'0':item(product,0,1)};assert.match(placementIssue(item('chair',0,1),items,'home','1'),/başka/);const next=newPlacement('chair',items,'home');const all={...items,[next.id]:next.value};for(const [id,v] of Object.entries(all))assert.equal(placementIssue(v,all,'home',id),'')}
})
test('every starter room includes one editable warm wall light',async()=>{
 const {assetDescriptor}=await import('../src/illustratedAssets.js')
 for(const room of ['home','sleep','feed','bath']){
  const entries=Object.entries(defaultRoomLayout(room)).filter(([,value])=>value.product==='stringLights')
  assert.equal(entries.length,1,room)
  const [id,value]=entries[0]
  assert.equal(value.wall,'left')
  assert.equal(assetDescriptor(id,value,room).interaction,'light')
 }
})

test('legacy floor and wall furniture is relocated locally around the shared doors',async()=>{
 const {layoutIssue,doorAccessIssue}=await import('../src/roomCatalog.js')
 const items=Object.freeze({
  3:Object.freeze(item('chair',5,0,{color:'#7d9d92'})),
  8:Object.freeze(item('painting',2,-5.72,{y:3.35,art:'prince-sleep'})),
  9:Object.freeze(item('plant',-4,3))
 })
 const snapshot={revision:14,items}
 const resolved=resolveLayout('sleep',snapshot)
 assert.equal(resolved.revision,14)
 assert.deepEqual(Object.keys(resolved.items),Object.keys(items))
 assert.notEqual(resolved.items[3].x,items[3].x)
 assert.notEqual(resolved.items[8].x,items[8].x)
 assert.equal(resolved.items[3].scale,items[3].scale)
 assert.equal(resolved.items[8].art,items[8].art)
 assert.equal(resolved.items[9],items[9])
 assert.equal(layoutIssue(resolved.items,'sleep'),'')
 assert.equal(doorAccessIssue(resolved.items,'sleep'),'')
 assert.equal(snapshot.items[3].x,5)
 assert.equal(snapshot.items[8].x,2)
})
