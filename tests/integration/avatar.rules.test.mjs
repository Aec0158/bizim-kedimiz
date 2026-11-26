import {after,before,beforeEach,test} from 'node:test'
import {readFile} from 'node:fs/promises'
import {assertFails,assertSucceeds,initializeTestEnvironment} from '@firebase/rules-unit-testing'
import {AVATAR_OPTIONS,REQUIRED_FIELDS,avatarChoices,defaultAvatar,withAvatarGender} from '../../functions/world/appearance.js'
import {avatarRecord} from '../../src/characterModel.js'

let env
const path='rooms/AVATARS001'
const owner='owner-user',partner='partner-user'
const stamp={'.sv':'timestamp'}
const db=uid=>env.authenticatedContext(uid).database()
const look=(changes={})=>({...defaultAvatar(),...changes})
const record=(changes={},version=1)=>({...look(changes),version,updatedAt:stamp})
before(async()=>{env=await initializeTestEnvironment({projectId:'avatar-rules-tests',database:{host:'127.0.0.1',
 port:Number(process.env.FIREBASE_DATABASE_EMULATOR_HOST?.split(':').pop()||9000),
 rules:await readFile(new URL('../../database.rules.json',import.meta.url),'utf8')}})})
beforeEach(async()=>{
 await env.clearDatabase()
 await env.withSecurityRulesDisabled(c=>c.database().ref(path).set({members:{ownerUid:owner,partnerUid:partner},
  profiles:{[owner]:{name:'Ahmet'},[partner]:{name:'Eda'}},pet:{hunger:84,joy:91,energy:76,updatedAt:Date.now()}}))
})
after(async()=>{await env?.cleanup()})

test('a member saves their own character and the partner reads it',async()=>{
 await assertSucceeds(db(owner).ref(`${path}/avatars/${owner}`).set(record({hair:'curls',glasses:'round'})))
 const seen=(await assertSucceeds(db(partner).ref(`${path}/avatars/${owner}`).once('value'))).val()
 if(seen.hair!=='curls'||seen.glasses!=='round'||seen.version!==1||typeof seen.updatedAt!=='number')throw new Error('Partner did not read the saved look: '+JSON.stringify(seen))
 await assertSucceeds(db(owner).ref(`${path}/avatars/${owner}`).once('value'))
 await assertFails(db(owner).ref(`${path}/avatars`).once('value'))
 await assertFails(db('outsider').ref(`${path}/avatars`).once('value'))
 await assertFails(db('outsider').ref(`${path}/avatars/${owner}`).once('value'))
 await assertFails(env.unauthenticatedContext().database().ref(`${path}/avatars`).once('value'))
})

test('only the owner of an entry writes it; outsiders and partners cannot',async()=>{
 await assertFails(db(partner).ref(`${path}/avatars/${owner}`).set(record()))
 await assertFails(db('outsider').ref(`${path}/avatars/outsider`).set(record()))
 await assertFails(env.unauthenticatedContext().database().ref(`${path}/avatars/${owner}`).set(record()))
 await assertSucceeds(db(partner).ref(`${path}/avatars/${partner}`).set(record({},1)))
 await assertSucceeds(db(owner).ref(`${path}/avatars/${owner}`).set(record({},1)))
 await assertFails(db(partner).ref(`${path}/avatars/${owner}`).remove())
 await assertSucceeds(db(owner).ref(`${path}/avatars/${owner}`).remove())
})

test('an avatar is shared only while its owner remains a member of the home',async()=>{
 await assertSucceeds(db(partner).ref(`${path}/avatars/${partner}`).set(record()))
 await assertSucceeds(db(owner).ref(`${path}/avatars/${partner}`).once('value'))
 await assertSucceeds(db(owner).ref(`${path}/members/partnerUid`).remove())
 await assertFails(db(owner).ref(`${path}/avatars/${partner}`).once('value'))
 await assertFails(db(partner).ref(`${path}/avatars/${partner}`).once('value'))
})

test('every field must be one of the allowed ids and the whole look is required',async()=>{
 const own=db(owner).ref(`${path}/avatars/${owner}`)
 let version=0
 for(const [field,choices] of Object.entries(AVATAR_OPTIONS)){
  for(const [id] of choices){
   const gender=field==='gender'?id:avatarChoices(field,'female').some(([option])=>option===id)?'female':'male'
   const look={...withAvatarGender(defaultAvatar(),gender),[field]:id}
   await assertSucceeds(own.set(avatarRecord(look,version++,stamp)))
  }
  await env.withSecurityRulesDisabled(c=>c.database().ref(`${path}/avatars/${owner}`).remove())
  await assertFails(own.set(record({[field]:'neon'})))
  await assertFails(own.set(record({[field]:42})))
  const missing=record();delete missing[field]
  // The first version's fields are required; everything added since is optional.
  // (gender and beard come as a pair; a record has both or, from the very first version, neither.)
  if([...REQUIRED_FIELDS,'gender','beard'].includes(field))await assertFails(own.set(missing))
  else{
   await assertSucceeds(own.set(missing))
   await env.withSecurityRulesDisabled(c=>c.database().ref(`${path}/avatars/${owner}`).remove())
  }
 }
 await assertFails(own.set({...record(),script:'<b>'}))
 await assertFails(own.set(look()))
})

test('existing records remain writable and the gender-specific catalog is enforced',async()=>{
 const own=db(owner).ref(`${path}/avatars/${owner}`)
 const {gender,beard,...legacy}=record({hair:'bun'})
 await assertSucceeds(own.set(legacy))
 await assertFails(own.set({...legacy,gender,version:2}))
 await assertFails(own.set(record({gender:'male',hair:'braid'},2)))
 await assertFails(own.set(record({gender:'female',beard:'full'},2)))
 const male=withAvatarGender(defaultAvatar(),'male')
 await assertSucceeds(own.set(avatarRecord({...male,beard:'mustache',hair:'buzz',accessory:'watch'},1,stamp)))
 const saved=(await db(partner).ref(`${path}/avatars/${owner}`).once('value')).val()
 if(saved.gender!=='male'||saved.beard!=='mustache')throw new Error('The partner did not receive the selected appearance.')
})

test('the richer wardrobe: optional new fields, gender-only choices and first-version records',async()=>{
 const own=db(owner).ref(`${path}/avatars/${owner}`)
 // A record saved by the first version (single accessory, none of the new fields) is still accepted.
 const first={gender:'female',beard:'none',skin:'peach',eyes:'hazel',hair:'bob',hairColor:'golden',brows:'soft',face:'smile',top:'cardigan',
  topColor:'lilac',bottom:'skirt',shoes:'berry',pajamas:'none',glasses:'round',hat:'beanie',accessory:'earrings',version:1,updatedAt:stamp}
 await assertSucceeds(own.set(first))
 await assertFails(own.set({...first,accessory:'crown',version:2}))
 await assertSucceeds(own.set({...first,accessory:'watch',version:2}))
 // New choices for both genders.
 const female=look({hair:'pigtails',top:'dress',topPattern:'dots',bottom:'leggings',shoeStyle:'flats',hat:'none',headband:'catears',
  lips:'berry',makeup:'lashes',build:'slim',height:'tall',head:'oval',eyeShape:'sparkle',freckles:'many',ears:'stars',back:'catpack'})
 await assertSucceeds(own.set(avatarRecord(female,2,stamp)))
 const male=withAvatarGender(defaultAvatar(),'male')
 await assertSucceeds(own.set(avatarRecord({...male,beard:'handlebar',beardColor:'gray',hair:'mohawk',top:'polo',bottom:'bermuda',outer:'apron'},3,stamp)))
 const saved=(await db(partner).ref(`${path}/avatars/${owner}`).once('value')).val()
 if(saved.beard!=='handlebar'||saved.outer!=='apron'||saved.hair!=='mohawk')throw new Error('The partner did not receive the new look: '+JSON.stringify(saved))
 // Each gender keeps its own catalogue, also for the fields added later.
 await assertFails(own.set(record({...female,beardColor:'gray'},5)))
 await assertFails(own.set(record({...female,hair:'mohawk'},5)))
 await assertFails(own.set(record({...male,top:'dress'},5)))
 await assertFails(own.set(record({...male,shoeStyle:'flats'},5)))
 await assertFails(own.set(record({...male,bottom:'leggings'},5)))
 await assertFails(own.set(record({...female,ears:'gold'},5)))
 await assertFails(own.set(record({...female,mood:'happy'},5)))
 await assertSucceeds(own.set(record({...female,beardColor:'same'},5)))
})

test('the version only grows, is a whole number and updatedAt is the server time',async()=>{
 const own=db(owner).ref(`${path}/avatars/${owner}`)
 await assertFails(own.set(record({},0)))
 await assertFails(own.set(record({},1.5)))
 await assertFails(own.set(record({},'2')))
 await assertFails(own.set({...record(),updatedAt:123}))
 await assertSucceeds(own.set(record({},1)))
 await assertFails(own.set(record({hair:'bun'},1)))
 await assertSucceeds(own.set(record({hair:'bun'},2)))
 await assertFails(own.child('hair').set('bob'))
 await assertFails(own.set(record({hair:'bob'},1)))
 await assertSucceeds(own.set(avatarRecord(look({hair:'bob'}),2,stamp)))
 const saved=(await own.once('value')).val()
 if(saved.version!==3||saved.hair!=='bob')throw new Error('Version bump was not stored: '+JSON.stringify(saved))
})

test('a new room cannot be created with avatars inside it',async()=>{
 const id='AVATARS002'
 await assertFails(db(owner).ref().update({[`userRooms/${owner}`]:id,[`rooms/${id}`]:{members:{ownerUid:owner},profiles:{[owner]:{name:'Ahmet'}},
  pet:{hunger:84,joy:91,energy:76,updatedAt:Date.now()},avatars:{[owner]:record()}}}))
 await assertSucceeds(db(owner).ref().update({[`userRooms/${owner}`]:id,[`rooms/${id}`]:{members:{ownerUid:owner},profiles:{[owner]:{name:'Ahmet'}},
  pet:{hunger:84,joy:91,energy:76,updatedAt:Date.now()}}}))
 await assertSucceeds(db(owner).ref(`rooms/${id}/avatars/${owner}`).set(record()))
})

test('only the signed-in avatar can publish or delete its live route',async()=>{
 const entry=`${path}/homeActors/${owner}/-TestSession12345678`
 const point={room:'sleep',x:1.25,z:-.75,t:Date.now(),rotation:0}
 const state={updatedAt:stamp,track:[point],action:{pose:'dance_step',start:point.t,until:point.t+6400}}
 await assertSucceeds(db(owner).ref(entry).set(state))
 await assertSucceeds(db(partner).ref(`${path}/homeActors/${owner}`).once('value'))
 await assertFails(db('outsider').ref(`${path}/homeActors/${owner}`).once('value'))
 await assertFails(db(partner).ref(entry).set(state))
 await assertFails(db(partner).ref(entry).remove())
 await assertFails(db(owner).ref(entry).set({...state,track:[{...point,room:'yard'}]}))
 await assertFails(db(owner).ref(entry).set({...state,track:[{...point,x:50}]}))
 await assertFails(db(owner).ref(entry).set({...state,updatedAt:10}))
 await assertFails(db(owner).ref(entry).set({...state,action:{...state.action,pose:'unknown'}}))
 await assertSucceeds(db(owner).ref(entry).remove())
})
