import {test} from 'node:test'
import assert from 'node:assert/strict'
import {wardrobeOptions,TOY_DETAILS} from '../src/catWardrobeModel.js'
import {createCatBehavior} from '../src/catBehavior.js'
import {defaultRoomLayout} from '../src/roomCatalog.js'
import {requestToyPlay,pendingToyPlay,acknowledgeToyPlay} from '../src/toyPlay.js'
test('wardrobe combines earned, owned and Pass items without unlocking purchases',()=>{
 const data={pet:{careCount:5,accessory:'bow'},shop:{owned:{accScarf:0}}}
 const accessories=wardrobeOptions('accessory',data)
 assert.ok(accessories.find(i=>i.value==='bow').selected)
 assert.ok(accessories.find(i=>i.value==='scarf').open)
 assert.equal(accessories.find(i=>i.value==='glasses').open,false)
 assert.equal(accessories.find(i=>i.value==='crown').open,false)
 assert.ok(accessories.find(i=>i.value==='none').open)
 assert.equal(new Set(accessories.map(i=>i.value)).size,accessories.length)
 assert.equal(wardrobeOptions('toy',data).filter(i=>i.open).length,2)
 assert.equal(Object.keys(TOY_DETAILS).length,5)
})
test('toy intent waits for the house, replaces older requests and acknowledges only itself',()=>{
 const first=requestToyPlay('ball'),second=requestToyPlay('mouse')
 acknowledgeToyPlay(first.token);assert.equal(pendingToyPlay().toy,'mouse')
 acknowledgeToyPlay(second.token);assert.equal(pendingToyPlay(),null)
})
test('every toy gets an eight-second interaction and stops for care, editing and navigation',()=>{
 for(const toy of Object.keys(TOY_DETAILS)){
  const cat=createCatBehavior(),p={room:'home',layout:{items:defaultRoomLayout('home')},pet:{toy},now:Date.now(),preferences:{motion:true}}
  cat.update(p,0);assert.ok(cat.playToy(toy))
  for(let i=0;i<100;i++)cat.update(p,.05)
  assert.equal(cat.state.toyInteraction.toy,toy);assert.ok(cat.state.toyInteraction.time>4.9)
  p.command={id:1,type:'reaction',action:'pet'};cat.update(p,.05)
  assert.equal(cat.state.toyInteraction,null);assert.equal(cat.state.mode,'pet')
  cat.playToy(toy);p.editing=true;cat.update(p,.05);assert.equal(cat.state.toyInteraction,null)
 }
})
