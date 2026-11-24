import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCatBehavior} from '../src/catBehavior.js'
import {catAnimations,COMMON_CAT_ANIMATIONS} from '../src/catAnimationSets.js'
import data from '../src/catAnimationSets.json' with {type:'json'}
import {defaultRoomLayout} from '../src/roomCatalog.js'
const props=character=>({room:'home',layout:{items:defaultRoomLayout('home')},pet:{character,hunger:15,energy:15,joy:15,updatedAt:Date.now()},now:Date.now(),preferences:{motion:true},animationsReady:true})
test('all 20 selected cats autonomously play their three unique performances and five shared behaviours',()=>{
 const ids=new Set()
 for(const character of Object.keys(data.sets)){
  const cat=createCatBehavior(),p=props(character),special=new Set(),common=new Set()
  for(let i=0;i<1800;i++){
   const state=cat.update(p,.05)
   if(state.performance){special.add(state.performance.id);ids.add(state.performance.id)}
   common.add(state.route.length?'walk':state.mode)
  }
  assert.deepEqual([...special].sort(),catAnimations(character).map(v=>v.id).sort(),character)
  for(const animation of COMMON_CAT_ANIMATIONS)assert.ok(common.has(animation.mode),`${character}: ${animation.mode}`)
 }
 assert.equal(ids.size,60)
})
test('warmup, disabled motion, editing and care do not start or retain autonomous performances',()=>{
 const cat=createCatBehavior(),p=props('cat_ottoman_mevlevi')
 p.animationsReady=false
 for(let i=0;i<200;i++)assert.equal(cat.update(p,.05).performance,null)
 p.animationsReady=true
 for(let i=0;i<30;i++)cat.update(p,.05)
 assert.ok(cat.state.performance)
 p.command={id:1,type:'reaction',action:'pet'}
 cat.update(p,.05);assert.equal(cat.state.performance,null);assert.equal(cat.state.mode,'pet')
 p.command=null;p.preferences.motion=false
 for(let i=0;i<500;i++)assert.equal(cat.update(p,.05).performance,null)
 p.preferences.motion=true;p.editing=true
 for(let i=0;i<100;i++)assert.equal(cat.update(p,.05).performance,null)
})

test('preview requests retain the chosen performance index and last for the full repertoire',async()=>{
 const {tryOnCat,catPreviewSnapshot,playCatSignature,endTryOn,TRY_ON_MS}=await import('../src/catPreview.js')
 const now=Date.now()
 tryOnCat('cat_sakura',{now,signature:true,signatureVariant:2})
 assert.equal(catPreviewSnapshot().signatureVariant,2)
 assert.equal(catPreviewSnapshot().until,now+TRY_ON_MS)
 assert.ok(TRY_ON_MS>=45000)
 playCatSignature(now+1,1)
 assert.equal(catPreviewSnapshot().signatureVariant,1)
 endTryOn()
})
