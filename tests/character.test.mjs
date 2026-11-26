import test from 'node:test'
import assert from 'node:assert/strict'
import {AVATAR_OPTIONS,AVATAR_FIELDS,AVATAR_PRESETS,CHARACTER_TABS,FIELD_TITLES,SWATCH_FIELDS,applyPreset,avatarPalette,avatarRecord,characterPlayers,
 characterSpots,chooseOption,defaultAvatar,lookOf,randomAvatar,readDraft,sameLook,avatarChoices,withAvatarGender,validAvatar,withWaves,WAVE_MS,writeDraft} from '../src/characterModel.js'
import {HOME_ROOMS,isOpen,worldLayouts} from '../functions/world/navigation.js'

test('every look field is offered once in the editor tabs with a Turkish title',()=>{
 const listed=CHARACTER_TABS.flatMap(([, ,fields])=>fields)
 assert.deepEqual([...listed].sort(),AVATAR_FIELDS.filter(field=>field!=='gender').sort())
 assert.equal(new Set(listed).size,listed.length)
 for(const field of listed)assert.ok(FIELD_TITLES[field],field)
 // The shared-home flow picks a hair style right after opening, so hair is the first tab.
 assert.deepEqual(CHARACTER_TABS[0][2],['hair','hairColor','hairAccent'])
 assert.deepEqual(CHARACTER_TABS.map(([id])=>id),['hair','face','body','grooming','outfit','extras','presets'])
})

test('the catalog is rich for both genders and labels are unique inside each editor section',()=>{
 const count=(field,gender)=>avatarChoices(field,gender).filter(([id])=>id!=='none').length
 for(const gender of ['female','male']){
  assert.ok(count('hair',gender)>=12,`${gender} hair ${count('hair',gender)}`)
  assert.ok(count('top',gender)>=9,`${gender} tops`)
  assert.ok(count('bottom',gender)>=8,`${gender} bottoms`)
  assert.ok(count('hat',gender)>=6&&count('glasses',gender)>=4,`${gender} hats and glasses`)
  assert.ok(AVATAR_PRESETS[gender].length>=4,`${gender} presets`)
  for(const [, ,fields] of CHARACTER_TABS){
   const chips=fields.filter(field=>!SWATCH_FIELDS.includes(field)).flatMap(field=>avatarChoices(field,gender).map(([,label])=>label))
   assert.equal(new Set(chips).size,chips.length,`${gender}: ${chips.filter((label,i)=>chips.indexOf(label)!==i)}`)
  }
 }
 assert.ok(count('beard','male')>=6)
 assert.equal(count('beard','female'),0)
 assert.ok(AVATAR_OPTIONS.hairColor.length>=14&&AVATAR_OPTIONS.eyes.length>=8&&AVATAR_OPTIONS.skin.length>=8)
 for(const [field,choices] of Object.entries(AVATAR_OPTIONS))for(const [,label,color] of choices){
  assert.ok(label,field)
  if(SWATCH_FIELDS.includes(field)&&color)assert.match(color,/^#[0-9a-f]{6}$/,field)
 }
})

test('presets dress the member but keep their body, face and gender',()=>{
 for(const gender of ['female','male']){
  const base={...withAvatarGender(defaultAvatar(),gender),skin:'deep',eyes:'violet',face:'grin',build:'sturdy',height:'tall'}
  for(const [id,label,preset] of AVATAR_PRESETS[gender]){
   const look=applyPreset(base,preset)
   assert.ok(validAvatar(look),`${gender} ${id}`)
   assert.ok(label)
   for(const field of ['gender','skin','eyes','face','build','height'])assert.equal(look[field],base[field],`${id} keeps ${field}`)
   for(const [field,value] of Object.entries(preset))assert.equal(look[field],value,`${id} sets ${field}`)
  }
 }
 const dressed=applyPreset({...defaultAvatar(),glasses:'sun',back:'tote'},AVATAR_PRESETS.female[4][2])
 assert.equal(dressed.glasses,'none','a preset replaces the earlier accessories')
 assert.equal(dressed.back,'none')
})

test('a hat and a headband never share the head',()=>{
 const look={...defaultAvatar(),headband:'catears'}
 assert.deepEqual(chooseOption(look,'hat','beret'),{...look,hat:'beret',headband:'none'})
 assert.deepEqual(chooseOption({...look,hat:'cap',headband:'none'},'headband','flowers'),{...look,hat:'none',headband:'flowers'})
 assert.equal(chooseOption(look,'hat','none').headband,'catears')
 assert.equal(chooseOption(look,'glasses','sun').headband,'catears')
})

test('first-version records load with the new defaults and keep their single accessory',()=>{
 const first={gender:'male',beard:'full',skin:'umber',eyes:'blue',hair:'quiff',hairColor:'black',brows:'arched',face:'calm',top:'jacket',topColor:'sky',
  bottom:'cargo',shoes:'moss',pajamas:'none',glasses:'oval',hat:'none',accessory:'watch',version:3,updatedAt:5}
 const look=lookOf(first)
 assert.ok(look&&!('accessory' in look))
 assert.equal(look.wrist,'watch')
 for(const field of ['build','height','head','faceShape','eyeShape','eyeSize','nose','cheeks','freckles','mole','beardColor','lips','makeup',
  'hairAccent','topPattern','outer','bottomColor','shoeStyle','hatColor','headband','ears','neck','back'])assert.equal(look[field],defaultAvatar()[field],field)
 assert.ok(validAvatar(look))
 for(const [accessory,field,id] of [['scarf','neck','scarf'],['pendant','neck','pendant'],['earrings','ears','studs'],['ribbon','headband','ribbon'],['none','neck','none']]){
  const {gender,beard,...legacy}=defaultAvatar()
  for(const extra of Object.keys(legacy))if(!['skin','eyes','hair','hairColor','brows','face','top','topColor','bottom','shoes','pajamas','glasses','hat'].includes(extra))delete legacy[extra]
  assert.equal(lookOf({...legacy,accessory})[field],id,accessory)
 }
 // A newer slot wins over the old accessory; unknown or out-of-catalog values are rejected.
 assert.equal(lookOf({...first,accessory:'scarf',neck:'bowtie'}).neck,'bowtie')
 assert.equal(lookOf({...first,accessory:'crown'}),null)
 assert.equal(lookOf({...first,build:'giant'}),null)
 const {skin,...noSkin}=first
 assert.equal(lookOf(noSkin),null,'the original fields stay required')
 assert.equal(avatarPalette({...first,accessory:'scarf'}).neck,'scarf','the shared world draws old looks too')
 assert.equal(avatarPalette({...defaultAvatar(),bottomColor:'navy'}).bottomColorPaint,'#4d5d7e')
 assert.ok(!('bottomColorPaint' in avatarPalette(defaultAvatar())),'auto colours leave the rig its own')
})

test('records hold the whole look, a growing version and the save time',()=>{
 const look={...defaultAvatar(),hair:'curls'}
 const first=avatarRecord(look,0,123)
 assert.equal(first.version,1)
 assert.equal(first.updatedAt,123)
 assert.deepEqual(lookOf(first),look)
 assert.equal(avatarRecord(look,first.version).version,2)
 assert.throws(()=>avatarRecord({...look,hair:'mohawk'}))
 assert.equal(lookOf({...first,hat:'tiara'}),null)
 assert.equal(lookOf(null),null)
 assert.ok(!('extra' in avatarRecord({...look,extra:1},0)))
})

test('gender filters styles and keeps shared choices while reading older looks',()=>{
 const female={...defaultAvatar(),hair:'ponytail',top:'dress',bottom:'longskirt',shoeStyle:'flats',skin:'bronze',headband:'ribbon',lips:'rose'}
 const male=withAvatarGender(female,'male')
 assert.deepEqual(male,{...female,gender:'male',hair:'quiff',top:'jacket',bottom:'cargo',shoeStyle:'sneakers'})
 assert.equal(withAvatarGender({...male,beard:'goatee',beardColor:'gray'},'female').beard,'none')
 assert.equal(withAvatarGender({...male,beard:'goatee',beardColor:'gray'},'female').beardColor,'same')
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
  assert.ok(look.hat==='none'||look.headband==='none','one thing on the head')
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
 assert.ok(node.accessory['.validate'].includes(`'earrings'`),'first-version records keep their accessory')
 assert.ok(!node['.validate'].includes(`'build'`),'fields added later are optional')
})

test('both renderers draw every style choice',async()=>{
 const {readFile}=await import('node:fs/promises')
 const rig=await readFile(new URL('../godot/player_avatar.gd',import.meta.url),'utf8')
 const portrait=await readFile(new URL('../src/CharacterPortrait.jsx',import.meta.url),'utf8')
 // The first choice is each field's default drawing; trousers that differ only by their colour
 // need no code of their own.
 const plain={bottom:['linen','chinos']},missing=[]
 for(const [field,choices] of Object.entries(AVATAR_OPTIONS)){
  if(field==='gender'||SWATCH_FIELDS.includes(field))continue
  for(const [id] of choices.slice(1)){
   if(plain[field]?.includes(id))continue
   if(!rig.includes(`"${id}"`))missing.push(`player_avatar.gd ${field}=${id}`)
   if(!portrait.includes(`'${id}'`)&&!portrait.includes(`${id}:`))missing.push(`CharacterPortrait ${field}=${id}`)
  }
 }
 assert.deepEqual(missing,[])
})
