import test from 'node:test'
import assert from 'node:assert/strict'
import {AVATAR_OPTIONS,AVATAR_FIELDS,CHARACTER_TABS,FIELD_TITLES,avatarRecord,characterPlayers,characterSpots,defaultAvatar,lookOf,
 randomAvatar,readDraft,sameLook,avatarChoices,withAvatarGender,validAvatar,withWaves,WAVE_MS,writeDraft} from '../src/characterModel.js'
import {HOME_ROOMS,isOpen,worldLayouts} from '../functions/world/navigation.js'

test('every look field is offered once in the editor tabs with a Turkish title',()=>{
 const listed=CHARACTER_TABS.flatMap(([, ,fields])=>fields)
 assert.deepEqual([...listed].sort(),AVATAR_FIELDS.filter(field=>field!=='gender').sort())
 assert.equal(new Set(listed).size,listed.length)
 for(const field of listed)assert.ok(FIELD_TITLES[field],field)
 // The shared-home flow picks a hair style right after opening, so hair is the first tab.
 assert.deepEqual(CHARACTER_TABS[0][2],['hair','hairColor','beard'])
})

test('records hold the whole look, a growing version and the save time',()=>{
 const look={...defaultAvatar(),hair:'curls'}
 const first=avatarRecord(look,0,123)
 assert.equal(first.version,1)
 assert.equal(first.updatedAt,123)
 assert.deepEqual(lookOf(first),look)
 assert.equal(avatarRecord(look,first.version).version,2)
 assert.throws(()=>avatarRecord({...look,hair:'mohawk'}))
 assert.equal(lookOf({...first,hat:'crown'}),null)
 assert.equal(lookOf(null),null)
 assert.ok(!('extra' in avatarRecord({...look,extra:1},0)))
})

test('gender filters styles and keeps shared choices while reading older looks',()=>{
 const female={...defaultAvatar(),hair:'braid',top:'cardigan',bottom:'skirt',skin:'bronze',accessory:'ribbon'}
 const male=withAvatarGender(female,'male')
 assert.deepEqual(male,{...female,gender:'male',hair:'quiff',top:'jacket',bottom:'cargo',accessory:'watch'})
 assert.equal(avatarChoices('beard','female').length,1)
 assert.ok(validAvatar({...male,beard:'full'}))
 assert.ok(!validAvatar({...female,beard:'full'}))
 assert.ok(!validAvatar({...male,hair:'braid'}))
 const {gender,beard,...legacy}=defaultAvatar()
 assert.deepEqual(lookOf({...legacy,hair:'bun'}),{...defaultAvatar(),hair:'bun'})
 assert.ok(!validAvatar({...legacy,gender}))
 for(const gender of ['female','male'])assert.equal(randomAvatar(Math.random,gender).gender,gender)
})

test('welcome screen drafts are kept for the account that chose them',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}
 const look={...defaultAvatar(),hair:'curls'}
 writeDraft('deniz',look,storage)
 assert.deepEqual(readDraft('deniz',storage),look)
 assert.equal(readDraft('ada',storage),null)
 assert.equal(readDraft('demo',storage),null)
 writeDraft('deniz',null,storage)
 assert.equal(readDraft('deniz',storage),null)
})

test('random looks are always valid and mostly everyday clothes',()=>{
 let pajamas=0
 for(let seed=1;seed<400;seed++){
  let state=seed
  const random=()=>((state=(state*16807)%2147483647)/2147483647)
  const look=randomAvatar(random)
  assert.ok(validAvatar(look),JSON.stringify(look))
  if(look.pajamas!=='none')pajamas++
 }
 assert.ok(pajamas<120,'pajamas stay occasional: '+pajamas)
 assert.ok(sameLook(defaultAvatar(),defaultAvatar()))
 assert.ok(!sameLook(defaultAvatar(),{...defaultAvatar(),hat:'cap'}))
})

test('two characters get separate open floor spots in every room',()=>{
 const layouts=worldLayouts()
 for(const room of HOME_ROOMS){
  const spots=characterSpots(room,layouts,2)
  assert.equal(spots.length,2,room)
  assert.ok(Math.hypot(spots[0].x-spots[1].x,spots[0].z-spots[1].z)>=1.7,room)
  for(const spot of spots){
   assert.ok(isOpen(spot,room,layouts),`${room} ${JSON.stringify(spot)} is clear of furniture`)
   assert.ok(Math.abs(spot.rotation)<1.2,'they face the room camera')
  }
  assert.deepEqual(characterSpots(room,layouts,2),spots,'spots are stable')
 }
})

test('players: owner left, partner right, preview only for yourself, missing looks skipped',()=>{
 const layouts=worldLayouts()
 const avatars={a:avatarRecord({...defaultAvatar(),hair:'bun'},0),b:avatarRecord({...defaultAvatar(),hair:'curls'},4)}
 const both=characterPlayers({avatars,order:['a','b'],room:'home',layouts,self:'b',preview:null})
 assert.deepEqual(Object.keys(both).sort(),['a','b'])
 assert.ok(both.a.x<both.b.x)
 assert.equal(both.b.appearanceVersion,5)
 assert.equal(both.a.look.hair,'bun')
 assert.equal(both.a.look.skinPaint,'#f2c5a7')
 assert.equal(both.a.room,'home')
 const previewed=characterPlayers({avatars,order:['a','b'],room:'home',layouts,self:'b',preview:{...defaultAvatar(),hair:'sweep'}})
 assert.equal(previewed.b.look.hair,'sweep')
 assert.equal(previewed.a.look.hair,'bun')
 const alone=characterPlayers({avatars:{b:avatars.b},order:['a','b'],room:'sleep',layouts,self:'a',preview:null})
 assert.deepEqual(Object.keys(alone),['b'])
 assert.deepEqual(characterPlayers({avatars:{},order:['a','b'],room:'home',layouts,self:'a',preview:null}),{})
 const creating=characterPlayers({avatars:{},order:['a'],room:'home',layouts,self:'a',preview:defaultAvatar()})
 assert.deepEqual(Object.keys(creating),['a'])
})

test('a fresh save waves for a few seconds',()=>{
 const players={a:{state:'idle'},b:{state:'idle'}}
 const waving=withWaves(players,{a:1000},1500)
 assert.equal(waving.a.state,'wave')
 assert.equal(waving.a.poseTime,.5)
 assert.equal(waving.b.state,'idle')
 assert.equal(withWaves(players,{a:1000},1000+WAVE_MS),players)
 assert.equal(withWaves(players,{},5),players)
})

test('rules generator lists exactly the editor ids',async()=>{
 const rules=JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../database.rules.json',import.meta.url),'utf8'))
 const node=rules.rules.rooms.$roomId.avatars.$uid
 for(const [field,choices] of Object.entries(AVATAR_OPTIONS)){
  for(const [id] of choices)assert.ok(node[field]['.validate'].includes(`'${id}'`),field+' '+id)
 }
 assert.match(node['.write'],/auth\.uid == \$uid/)
 assert.match(rules.rules.rooms.$roomId['.write'],/!newData\.child\('avatars'\)\.exists\(\)/)
})
