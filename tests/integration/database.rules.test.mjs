import { after, before, beforeEach, test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { answerSlot } from '../../src/security.js'
import { careForPet } from '../../src/domain.js'
let env
const path = 'rooms/TESTROOM01'
const owner = 'owner-user', partner = 'partner-user'
const pet = () => ({ hunger: 84, joy: 91, energy: 76, updatedAt: Date.now() })
const db = uid => env.authenticatedContext(uid).database()
// Every room starts with a granted starter kit here; the pantry tests below reset it when needed.
const seedPantry = () => ({ starterGranted: { by: owner, at: 1 }, stock: { dryTavuk: 1500, wetTavukPate: 510, waterKaynak: 10000, litterBentonit: 10000, snackCubuk: 5 } })
// One food / water / litter portion out of the Kiler, written with the matching care action.
const feedUse = (left = 1440, variety = 'dryTavuk') => ({ [`pantry/stock/${variety}`]: left, 'pantry/use/food': { variety, at: { '.sv': 'timestamp' } } })
const houseUse = (kind, left) => ({ [`pantry/stock/${kind === 'water' ? 'waterKaynak' : 'litterBentonit'}`]: left, [`pantry/use/${kind}`]: { variety: kind === 'water' ? 'waterKaynak' : 'litterBentonit', at: { '.sv': 'timestamp' } } })
before(async () => { env = await initializeTestEnvironment({ projectId: 'bizim-kedimiz', database: { host: '127.0.0.1', port: Number(process.env.FIREBASE_DATABASE_EMULATOR_HOST?.split(':').pop()||9000), rules: await readFile(new URL('../../database.rules.json', import.meta.url), 'utf8') } }) })
beforeEach(async () => { await env.clearDatabase(); await env.withSecurityRulesDisabled(async c => c.database().ref(path).set({ members: { ownerUid: owner, partnerUid: partner }, profiles: { [owner]: { name: 'Ahmet' }, [partner]: { name: 'Eda' } }, pet: pet(), pantry: seedPantry() })) })
after(async () => { await env?.cleanup() })
test('root reads and outsider reads are denied; member pet read works', async () => {
 await assertFails(db(owner).ref(path).once('value'))
 await assertFails(db('outsider').ref(`${path}/pet`).once('value'))
 await assertFails(env.unauthenticatedContext().database().ref(`${path}/pet`).once('value'))
 await assertSucceeds(db(owner).ref(`${path}/pet`).once('value'))
})
test('shared world state is server-owned and connection markers belong to the member who wrote them', async () => {
 const session='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
 await env.withSecurityRulesDisabled(c=>c.database().ref('sharedWorlds/TESTROOM01').set({version:2,revision:1}))
 await assertSucceeds(db(owner).ref('sharedWorlds/TESTROOM01').once('value'))
 await assertSucceeds(db(partner).ref('sharedWorlds/TESTROOM01').once('value'))
 await assertFails(db('outsider').ref('sharedWorlds/TESTROOM01').once('value'))
 await assertFails(db(owner).ref('sharedWorlds/TESTROOM01/revision').set(7))
 await assertFails(db(owner).ref(path+'/lifeCareReceipts/'+owner).set({id:'spoof'}))
 const marker='sharedConnections/TESTROOM01/'+owner+'/'+session+'/'+session
 await assertSucceeds(db(owner).ref(marker).set(true))
 await assertFails(db(partner).ref(marker).remove())
 await assertFails(db(owner).ref(marker).set({seenAt:100}))
 await assertFails(db('outsider').ref('sharedConnections/TESTROOM01').once('value'))
 await assertSucceeds(db(owner).ref(marker).remove())
})
test('answers remain unreadable until reader answers', async () => {
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${owner}`).set({ name: 'Ahmet', answer: 'Gizli', at: Date.now() }))
 await assertFails(db(partner).ref(`${path}/dailyAnswers`).once('value'))
 await assertFails(db(partner).ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${owner}`).once('value'))
 await assertSucceeds(db(owner).ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${owner}`).once('value'))
 await assertSucceeds(db(owner).ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${partner}`).once('value'))
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${partner}`).set({ name: 'Eda', answer: 'Hazır', at: Date.now() }))
 await assertSucceeds(db(partner).ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${owner}`).once('value'))
})
test('only owner approves a recent request and can revoke', async () => {
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/members/partnerUid`).remove())
 await assertFails(db(partner).ref(`${path}/members/partnerUid`).set(partner))
 await assertSucceeds(db(partner).ref(`${path}/joinRequests/pending`).set({ uid: partner, name: 'Eda', at: { '.sv': 'timestamp' } }))
 await assertSucceeds(db(owner).ref(`${path}/members/partnerUid`).set(partner))
 await assertSucceeds(db(owner).ref(`${path}/members/partnerUid`).remove())
 await assertFails(db(partner).ref(`${path}/pet`).once('value'))
})
test('expired request cannot be approved', async () => {
 await env.withSecurityRulesDisabled(c => c.database().ref(path).update({ 'members/partnerUid': null, [`joinRequests/pending`]: { uid: partner, name: 'Eda', at: Date.now() - 700000 } }))
 await assertFails(db(owner).ref(`${path}/members/partnerUid`).set(partner))
})
test('new room requires atomic user registry and no assigned partner', async () => {
 const uid = 'new-owner', room = 'NEWROOM001', nextRoom = 'NEXTROOM01'
 const value = { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' } }, pet: pet() }
 await assertFails(db(uid).ref(`rooms/${room}`).set(value))
 await assertFails(db(uid).ref().update({ [`userRooms/${uid}`]: room, [`rooms/${room}`]: { ...value, members: { ownerUid: uid, partnerUid: partner } } }))
 await assertSucceeds(db(uid).ref().update({ [`userRooms/${uid}`]: room, [`rooms/${room}`]: value }))
 await assertSucceeds(db(uid).ref().update({ [`userRooms/${uid}`]: nextRoom, [`rooms/${nextRoom}`]: value }))
 await assertSucceeds(db(uid).ref('userRooms/new-owner').remove())
})
test('owner and partner can repair their room registry but outsiders cannot claim a room', async () => {
 await assertSucceeds(db(owner).ref(`userRooms/${owner}`).set('TESTROOM01'))
 await assertSucceeds(db(owner).ref(`userRooms/${owner}`).set('TESTROOM01'))
 await assertSucceeds(db(partner).ref(`userRooms/${partner}`).set('TESTROOM01'))
 await assertFails(db('outsider').ref('userRooms/outsider').set('TESTROOM01'))
 await assertFails(db('outsider').ref(`userRooms/${owner}`).set('TESTROOM01'))
 await env.withSecurityRulesDisabled(c => c.database().ref('rooms/NEXTROOM01').set({ members: { ownerUid: owner }, pet: pet() }))
 await assertSucceeds(db(owner).ref(`userRooms/${owner}`).set('NEXTROOM01'))
 await assertSucceeds(db(owner).ref(`userRooms/${owner}`).remove())
 await assertSucceeds(db(partner).ref(`userRooms/${partner}`).remove())
})
test('raw stats, cooldown reset, fake log and locked cosmetics fail', async () => {
 await assertFails(db(owner).ref(`${path}/pet/hunger`).set(100))
 await assertFails(db(owner).ref(`${path}/pet/actions/feed`).set(0))
 await assertFails(db(owner).ref(`${path}/pet/decor`).set('castle'))
 await assertFails(db(owner).ref(`${path}/careLog/fake`).set({ id: 'fake', actor: 'Ahmet', actorUid: owner, action: 'feed', at: Date.now() }))
 await assertSucceeds(db(owner).ref(`${path}/pet/name`).set('Misket'))
})
test('legitimate care accepted but replay rejected', async () => {
 const current = (await db(owner).ref(`${path}/pet`).once('value')).val()
 const next = { ...careForPet(current, 'feed', Date.now()), lastActor: owner }
 const id = String(next.careCount)
 const event = { id, actor: 'Ahmet', actorUid: owner, action: 'feed', at: next.updatedAt }
 await assertFails(db(owner).ref(`${path}/pet`).set(next))
 await assertFails(db(owner).ref(path).update({ pet: next, [`careLog/${id}`]: event }), 'a feed needs one food portion')
 await assertSucceeds(db(owner).ref(path).update({ pet: next, [`careLog/${id}`]: event, ...feedUse() }))
 await assertFails(db(owner).ref(path).update({ pet: next, [`careLog/${id}`]: event, ...feedUse(1380) }))
 await assertFails(db(owner).ref(`${path}/careLog/${id}`).set(event))
 await assertFails(db(partner).ref(`${path}/careLog/${id}x`).set({ ...event, actorUid: partner, actor: 'Eda' }))
})

test('note author can edit/delete; partner cannot and forged names fail', async () => {
 const msg = { text: 'Not', sender: 'Ahmet', senderUid: owner, at: { '.sv': 'timestamp' } }
 const changes = { [`messages/0`]: msg, [`messageTimes/${owner}`]: { '.sv': 'timestamp' } }
 await assertSucceeds(db(owner).ref(path).update(changes))
 await assertFails(db(partner).ref(`${path}/messages/0`).update({ text: 'Sahte' }))
 await assertFails(db(partner).ref(`${path}/messages/0`).remove())
 await assertFails(db(owner).ref(`${path}/messages/0`).update({ sender: 'Eda' }))
 await assertSucceeds(db(owner).ref(`${path}/messages/0`).update({ text: 'Yeni' }))
 await assertSucceeds(db(owner).ref(`${path}/messages/0`).remove())
})

test('answer writes require atomic server timestamp and enforce cooldown', async () => {
 const answer = { name: 'Ahmet', answer: 'Birlikte', at: { '.sv': 'timestamp' } }
 await assertFails(db(owner).ref(`${path}/dailyAnswers/${answerSlot(Date.now())}/${owner}`).set(answer))
 await assertSucceeds(db(owner).ref(path).update({ [`dailyAnswers/${answerSlot(Date.now())}/${owner}`]: answer, [`answerTimes/${owner}`]: { '.sv': 'timestamp' } }))
 await assertFails(db(owner).ref(path).update({ [`dailyAnswers/${(Number(answerSlot(Date.now())) + 1) % 366}/${owner}`]: answer, [`answerTimes/${owner}`]: { '.sv': 'timestamp' } }))
})

test('collection caps reject oversized bucket lists', async () => {
 const items = Object.fromEntries(Array.from({ length: 101 }, (_, i) => [String(i), { id: String(i), text: 'Hayal', addedBy: 'Ahmet', createdAt: Date.now(), done: false }]))
 await assertFails(db(owner).ref(`${path}/bucketList`).set(items))
})

test('extra profiles, forged counters, and out-of-range message slots are denied', async () => {
 const uid = 'new-owner', room = 'NEWROOM002'
 await assertFails(db(uid).ref().update({ [`userRooms/${uid}`]: room, [`rooms/${room}`]: { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' }, [partner]: { name: 'Sahte' } }, pet: pet() } }))
 await assertFails(db(owner).ref(`${path}/pet/careCount`).set(30))
 await assertFails(db(owner).ref(path).update({ 'messages/500': { text: 'Not', sender: 'Ahmet', senderUid: owner, at: { '.sv': 'timestamp' } }, [`messageTimes/${owner}`]: { '.sv': 'timestamp' } }))
})

test('cosmetics depend on protected care counter and cannot be forged with a batch', async () => {
 await assertFails(db(owner).ref(`${path}/pet`).update({ careCount: 10, coat: 'silver' }))
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/pet/careCount`).set(10))
 await assertSucceeds(db(owner).ref(`${path}/pet/coat`).set('silver'))
 await assertFails(db(owner).ref(`${path}/pet/decor`).set('castle'))
})

test('two concurrent care updates cannot double spend the same version', async () => {
 const current = (await db(owner).ref(`${path}/pet`).once('value')).val()
 const make = (uid, name) => {
  const next = { ...careForPet(current, 'feed', Date.now()), lastActor: uid }
  return db(uid).ref(path).update({ pet: next, [`careLog/${next.careCount}`]: { id: String(next.careCount), actor: name, actorUid: uid, action: 'feed', at: next.updatedAt }, ...feedUse() })
 }
 const results = await Promise.allSettled([make(owner, 'Ahmet'), make(partner, 'Eda')])
 const { default: assert } = await import('node:assert/strict')
 assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
 const saved = (await db(owner).ref(`${path}/pet`).once('value')).val()
 assert.equal(saved.careCount, 1)
})

test('album is member-only, bounded and deletable only by its author', async () => {
 const photo={uid:owner,image:'data:image/jpeg;base64,/9j/',caption:'Anı',at:{'.sv':'timestamp'}}
 await assertSucceeds(db(owner).ref(`${path}/memories/0`).set(photo))
 await assertSucceeds(db(partner).ref(`${path}/memories/0`).once('value'))
 await assertFails(db('outsider').ref(`${path}/memories`).once('value'))
 await assertFails(db(partner).ref(`${path}/memories/0`).remove())
 await assertFails(db(owner).ref(`${path}/memories/20`).set(photo))
 await assertFails(db(owner).ref(`${path}/memories/1`).set({...photo,image:'data:text/html,attack'}))
 await assertSucceeds(db(owner).ref(`${path}/memories/0`).remove())
})
test('new customization cannot bypass care progression', async () => {
 await assertFails(db(owner).ref(`${path}/pet/accessory`).set('crown'))
 await assertFails(db(owner).ref(`${path}/pet/roomStyle`).set('night'))
 await assertSucceeds(db(owner).ref(`${path}/pet/accessory`).set('none'))
})
test('push preferences are private and room-bound',async()=>{
 await assertSucceeds(db(owner).ref(`pushPreferences/${owner}`).set({room:'TESTROOM01',token:'a'.repeat(40)}))
 await assertFails(db(partner).ref(`pushPreferences/${owner}`).once('value'))
 await assertFails(db('outsider').ref('pushPreferences/outsider').set({room:'TESTROOM01',token:'b'.repeat(40)}))
})

test('account management callables reject unauthenticated callers', async () => {
 const { default: assert } = await import('node:assert/strict')
 for(const name of ['leaveRoom','deleteMyAccount']){
  const result=await fetch(`http://${process.env.FUNCTIONS_EMULATOR_HOST||'127.0.0.1:5001'}/bizim-kedimiz/europe-west1/${name}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data:{room:'TESTROOM01',confirm:'DELETE_ACCOUNT'}})})
  assert.equal(result.status,401)
 }
})

test('house care is shared, timestamped and restricted to members',async()=>{
 const water=`${path}/houseCare/water`,litter=`${path}/houseCare/litter`,care=(uid,kind,value,left)=>db(uid).ref(path).update({[`houseCare/${kind}`]:value,...houseUse(kind,left)})
 await assertFails(db('outsider').ref(path).update({'houseCare/water':{at:{'.sv':'timestamp'},uid:'outsider'},...houseUse('water',9500)}))
 await assertFails(care(owner,'water',{at:{'.sv':'timestamp'},uid:partner},9500))
 await assertFails(care(owner,'water',{at:1,uid:owner},9500))
 await assertFails(care(owner,'water',{at:{'.sv':'timestamp'},uid:owner,extra:true},9500))
 await assertFails(db(owner).ref(water).set({at:{'.sv':'timestamp'},uid:owner}),'water needs one portion from the Kiler')
 await assertSucceeds(care(owner,'water',{at:{'.sv':'timestamp'},uid:owner},9500))
 await assertSucceeds(db(partner).ref(water).once('value'))
 await assertFails(care(partner,'water',{at:{'.sv':'timestamp'},uid:partner},9000))
 await assertFails(db(owner).ref(water).remove())
 await assertFails(db('outsider').ref(water).once('value'))
 await assertSucceeds(care(partner,'litter',{at:{'.sv':'timestamp'},uid:partner},7500))
 await assertFails(db(owner).ref(`${path}/houseCare/food`).set({at:{'.sv':'timestamp'},uid:owner}))
})

test('interior is shared by members and rejects unknown values or forged actors',async()=>{
 const target=`${path}/interior`,value={palette:'sage',floor:'walnut',sofa:'clay',layout:'open',uid:owner,at:{'.sv':'timestamp'}}
 await assertFails(db('outsider').ref(target).set({...value,uid:'outsider'}))
 await assertFails(db(owner).ref(target).set({...value,uid:partner}))
 await assertFails(db(owner).ref(target).set({...value,floor:'invalid'}))
 await assertFails(db(owner).ref(target).set({...value,extra:true}))
 await assertFails(db(owner).ref(target).set({...value,look:{...value.look,wallpaper:'external-pattern'}}))
 await assertSucceeds(db(owner).ref(target).set(value))
 await assertSucceeds(db(partner).ref(target).once('value'))
 await assertSucceeds(db(partner).ref(target).set({...value,uid:partner,palette:'ink'}))
 await assertFails(db('outsider').ref(target).once('value'))
 await assertFails(db(owner).ref(target).remove())
})

test('room layouts are shared, bounded and require a fresh revision',async()=>{
 const {defaultRoomLayout,defaultLook,item,PRODUCTS,wallPointAt}=await import('../../src/roomCatalog.js')
 const target=`${path}/roomLayouts/home`,value={items:defaultRoomLayout('home'),look:defaultLook('home'),revision:1,uid:owner,at:{'.sv':'timestamp'}}
 await assertFails(db('outsider').ref(target).set({...value,uid:'outsider'}))
 await assertFails(db(owner).ref(target).set({...value,uid:partner}))
 await assertFails(db(owner).ref(target).set({...value,at:1}))
 await assertFails(db(owner).ref(target).set({...value,items:'invalid'}))
 await assertFails(db(owner).ref(target).set({...value,items:true}))
 await assertFails(db(owner).ref(target).set({...value,items:{...value.items,'32':value.items['0']}}))
 await assertFails(db(owner).ref(target).set({...value,items:{'0':{...value.items['0'],art:'https://attacker.invalid/image.jpg'}}}))
 await assertFails(db(owner).ref(target).set({...value,items:{'0':{...value.items['0'],extra:true}}}))
 await assertFails(db(owner).ref(target).set({...value,items:{'0':{...value.items['0'],x:100}}}))
 await assertFails(db(owner).ref(target).set({...value,look:{...value.look,wall:'red'}}))
 await assertFails(db(owner).ref(target).set({...value,look:{...value.look,wallpaper:'external-pattern'}}))
 await assertSucceeds(db(owner).ref(target).set(value))
 await assertSucceeds(db(partner).ref(target).once('value'))
 await assertFails(db('outsider').ref(target).once('value'))
 await assertFails(db(partner).ref(target).set({...value,uid:partner}))
 await assertFails(db(owner).ref(target).remove())
 await assertSucceeds(db(partner).ref(target).set({...value,uid:partner,revision:2,items:{}}))
 await assertFails(db(owner).ref(`${path}/roomLayouts/invalid`).set(value))
 let revision=3
 for(const product of ['bench','pouf','tv','basket','scratchingPost','starLamp','stringLights']){await assertSucceeds(db(owner).ref(target).set({...value,revision:revision++,look:{...value.look,wallpaper:'stars'},items:{'0':item(product,0,1)}}))}
 for(const product of ['sideboard','recordPlayer','dresser','bedThrow','kitchenIsland','linenTower']){
  await assertSucceeds(db(owner).ref(target).set({...value,revision:revision++,items:{'0':item(product,0,1)}}))
 }
 for(const [product,wall,x,z] of [['spiceRack','right',5.72,1],['towelRail','front',1,5.72],['painting','front',2,5.72]]){
  await assertSucceeds(db(owner).ref(target).set({...value,revision:revision++,items:{'0':item(product,x,z,{wall,art:'home-citrus'})}}))
 }
 const polyItems=Object.fromEntries(PRODUCTS.filter(p=>p.model).map((p,slot)=>{
  const placement=p.mount==='wall'?wallPointAt('right',1,3):{}
  return [slot,item(p.id,0,1,placement)]
 }))
 polyItems[Object.keys(polyItems).length]=item('painting',2,5.72,{wall:'front',art:'poly-silhouette'})
 await assertSucceeds(db(owner).ref(target).set({...value,revision:revision++,items:polyItems}))
 await assertSucceeds(db(partner).ref(target).once('value'))
 await assertFails(db(owner).ref(target).set({...value,revision,items:{'0':item('painting',1,2,{wall:'front'})}}))
 await assertFails(db(owner).ref(target).set({...value,revision,items:{'0':{...item('stringLights',0,1),wall:'floor',y:0}}}))
 await assertFails(db(owner).ref(target).set({...value,revision,items:{'0':{...item('bench',0,1),product:'unknown'}}}))
 await assertFails(db(owner).ref(target).set({...value,revision,items:{'0':{...item('bench',0,1),wall:'back'}}}))
})

test('gifts require two members, server day/time and bounded input; only recipient acknowledges without editing',async()=>{
 const {giftPeriod,giftSlot}=await import('../../src/sharedLife.js'),at=Date.now(),slot=giftSlot(at),target=`${path}/gifts/owner/${slot}`,gift={sender:owner,recipient:partner,kind:'tea',note:'Birlikte',day:giftPeriod(at),at:{'.sv':'timestamp'}}
 await assertFails(db('outsider').ref(`${path}/gifts`).once('value'));await assertFails(db('outsider').ref(target).set(gift));await assertFails(db(partner).ref(target).set(gift));await assertFails(db(owner).ref(target).set({...gift,note:'x'.repeat(161)}));await assertFails(db(owner).ref(target).set({...gift,recipient:owner}));await assertFails(db(owner).ref(target).set({...gift,day:gift.day+1}));await assertFails(db(owner).ref(target).set({...gift,openedAt:at}));await assertFails(db(owner).ref(target).set({...gift,balance:100}));await assertSucceeds(db(owner).ref(target).set(gift));await assertFails(db(owner).ref(target).set(gift))
 await assertFails(db(owner).ref(`${target}/openedAt`).set({'.sv':'timestamp'}));await assertFails(db(partner).ref(target).update({openedAt:{'.sv':'timestamp'},note:'Değişti'}));await assertSucceeds(db(partner).ref(`${target}/openedAt`).set({'.sv':'timestamp'}));await assertFails(db(partner).ref(`${target}/openedAt`).set({'.sv':'timestamp'}));await assertFails(db(owner).ref(target).remove())
})
test('simultaneous gift submissions commit once and revoked members lose gift access',async()=>{
 const {giftPeriod,giftSlot}=await import('../../src/sharedLife.js'),at=Date.now(),target=`${path}/gifts/owner/${giftSlot(at)}`,gift={sender:owner,recipient:partner,kind:'flower',note:'',day:giftPeriod(at),at:{'.sv':'timestamp'}}
 const outcomes=await Promise.allSettled([db(owner).ref(target).set(gift),db(owner).ref(target).set(gift)]);if(outcomes.filter(v=>v.status==='fulfilled').length!==1)throw new Error('Exactly one gift must commit')
 await assertSucceeds(db(partner).ref(`${path}/gifts`).once('value'));await env.withSecurityRulesDisabled(c=>c.database().ref(`${path}/members/partnerUid`).remove());await assertFails(db(partner).ref(`${path}/gifts`).once('value'));await assertFails(db(owner).ref(target).update({openedAt:{'.sv':'timestamp'}}))
})
test('room creation cannot preseed gift history through its broader root create permission',async()=>{
 const uid='gift-creator',room='GIFTCREATE',value={members:{ownerUid:uid},profiles:{[uid]:{name:'Yeni'}},pet:pet(),gifts:{[uid]:{0:{sender:uid,recipient:partner,kind:'tea',note:'',day:1,at:Date.now()}}}}
 await assertFails(db(uid).ref().update({[`userRooms/${uid}`]:room,[`rooms/${room}`]:value}))
})

test('hug gifts preserve recipient-only acknowledgment and reject forgery',async()=>{
 const {giftPeriod,giftSlot}=await import('../../src/sharedLife.js'),at=Date.now(),target=`${path}/gifts/owner/${giftSlot(at)}`,gift={sender:owner,recipient:partner,kind:'hug',note:'',day:giftPeriod(at),at:{'.sv':'timestamp'}}
 await assertFails(db('outsider').ref(target).set(gift))
 await assertFails(db(partner).ref(target).set(gift))
 await assertFails(db(owner).ref(target).set({...gift,kind:'unknown'}))
 await assertSucceeds(db(owner).ref(target).set(gift))
 await assertFails(db(owner).ref(`${target}/openedAt`).set({'.sv':'timestamp'}))
 await assertFails(db(partner).ref(target).update({openedAt:{'.sv':'timestamp'},kind:'tea'}))
 await assertSucceeds(db(partner).ref(`${target}/openedAt`).set({'.sv':'timestamp'}))
 await assertFails(db(partner).ref(`${target}/openedAt`).remove())
})

test('fourteen-day slot reuse cannot erase an unread surprise',async()=>{
 const {giftPeriod,giftSlot}=await import('../../src/sharedLife.js'),at=Date.now(),target=`${path}/gifts/owner/${giftSlot(at)}`,gift={sender:owner,recipient:partner,kind:'flower',note:'',day:giftPeriod(at),at:{'.sv':'timestamp'}}
 const old={...gift,day:gift.day-14,at:at-14*86400000}
 await env.withSecurityRulesDisabled(c=>c.database().ref(target).set(old))
 await assertFails(db(owner).ref(target).set(gift))
 await assertSucceeds(db(partner).ref(`${target}/openedAt`).set({'.sv':'timestamp'}))
 await assertSucceeds(db(owner).ref(target).set(gift))
})

test('chat presence and reads restrict identity and validate timestamps',async()=>{
 await assertSucceeds(db(owner).ref(`${path}/presence/${owner}`).set({online:true,lastSeen:{'.sv':'timestamp'}}))
 await assertSucceeds(db(owner).ref(`${path}/presence/${owner}`).set({online:false,lastSeen:{'.sv':'timestamp'}}))
 await assertSucceeds(db(partner).ref(`${path}/presence`).once('value'))
 await assertFails(db(partner).ref(`${path}/presence/${owner}`).set({online:true,lastSeen:{'.sv':'timestamp'}}))
 await assertFails(db('outsider').ref(`${path}/presence`).once('value'))
 await assertSucceeds(db(owner).ref(`${path}/reads/${owner}`).set(Date.now()-100))
 await assertFails(db(partner).ref(`${path}/reads/${owner}`).set(Date.now()))
 await assertFails(db(owner).ref(`${path}/reads/${owner}`).set(Date.now()+60000))
})
const mediaMeta=()=>({sender:owner,recipient:partner,token:'test-media',mime:'image/jpeg',size:4,count:1,once:true,ready:false,at:{'.sv':'timestamp'}})
test('chat media validates type size slot and chunk limits',async()=>{
 for(const changes of [{mime:'text/html'},{size:8388609},{count:33}])await assertFails(db(owner).ref(`${path}/mediaIndex/0`).set({...mediaMeta(),...changes}))
 await assertFails(db(owner).ref(`${path}/mediaIndex/18`).set(mediaMeta()))
 await assertSucceeds(db(owner).ref(`${path}/mediaIndex/0`).set(mediaMeta()))
 await assertFails(db(partner).ref(`${path}/media/0/chunks/0`).set('test'))
 await assertFails(db(owner).ref(`${path}/media/0/chunks/0`).set('a'.repeat(262145)))
 await assertFails(db(owner).ref(`${path}/media/0/chunks/1`).set('test'))
 await assertSucceeds(db(owner).ref(`${path}/media/0/chunks/0`).set('test'))
 await assertFails(db('outsider').ref(`${path}/mediaIndex`).once('value'))
})
test('once media recipient claims once, sender cannot read, close deletes permanently',async()=>{
 await assertSucceeds(db(owner).ref(`${path}/mediaIndex/0`).set(mediaMeta()))
 await assertSucceeds(db(owner).ref(`${path}/media/0/chunks/0`).set('test'))
 await assertSucceeds(db(owner).ref(`${path}/mediaIndex/0/ready`).set(true))
 await assertFails(db(owner).ref(`${path}/media/0/chunks`).once('value'))
 await assertFails(db(partner).ref(`${path}/media/0/chunks`).once('value'))
 await assertFails(db(owner).ref(`${path}/mediaIndex/0/openedAt`).set({'.sv':'timestamp'}))
 await assertSucceeds(db(partner).ref(`${path}/mediaIndex/0/openedAt`).set({'.sv':'timestamp'}))
 await assertFails(db(partner).ref(`${path}/mediaIndex/0/openedAt`).set({'.sv':'timestamp'}))
 await assertSucceeds(db(partner).ref(`${path}/media/0/chunks`).once('value'))
 await assertFails(db(owner).ref(`${path}/media/0`).remove())
 await assertSucceeds(db(partner).ref(path).update({'media/0':null,'mediaIndex/0':null}))
 await assertFails(db(partner).ref(`${path}/media/0/chunks`).once('value'))
})
const sv = { '.sv': 'timestamp' }
const buy = (uid, n, item, price, extra = {}) => ({ meta: { count: n + 1, spent: extra.spent ?? price }, [`purchases/${n}`]: { item, price, by: uid, at: sv, source: 'coins' }, ...extra.paths })
test('shop: members buy in order with catalogue prices; ledger is append-only', async () => {
 const shop = `${path}/shop`
 await assertFails(db('outsider').ref(shop).update(buy('outsider', 0, 'velvetSofa', 160, { paths: { 'owned/velvetSofa': 0 } })))
 await assertFails(db(owner).ref(shop).update(buy(owner, 0, 'velvetSofa', 1, { paths: { 'owned/velvetSofa': 0 } })))
 await assertFails(db(owner).ref(shop).update(buy(partner, 0, 'velvetSofa', 160, { paths: { 'owned/velvetSofa': 0 } })))
 await assertFails(db(owner).ref(shop).update(buy(owner, 0, 'goldenCar', 160)))
 await assertFails(db(owner).ref(shop).update(buy(owner, 0, 'velvetSofa', 160, { spent: 0, paths: { 'owned/velvetSofa': 0 } })))
 await assertFails(db(owner).ref(shop).update(buy(owner, 3, 'velvetSofa', 160, { paths: { 'owned/velvetSofa': 3 } })))
 await assertSucceeds(db(owner).ref(shop).update(buy(owner, 0, 'velvetSofa', 160, { paths: { 'owned/velvetSofa': 0 } })))
 await assertFails(db(partner).ref(shop).update(buy(partner, 0, 'moonLamp', 120, { spent: 280, paths: { 'owned/moonLamp': 0 } })), 'slot already used')
 await assertFails(db(partner).ref(shop).update({ meta: { count: 2, spent: 280 }, 'purchases/1': { item: 'velvetSofa', price: 160, by: partner, at: sv, source: 'coins' }, 'owned/velvetSofa': 1 }), 'already owned')
 await assertSucceeds(db(partner).ref(shop).update({ meta: { count: 2, spent: 280 }, 'purchases/1': { item: 'moonLamp', price: 120, by: partner, at: sv, source: 'coins' }, 'owned/moonLamp': 1 }))
 await assertFails(db(owner).ref(`${shop}/purchases/0`).remove())
 await assertFails(db(owner).ref(`${shop}/purchases/0/price`).set(1))
 await assertFails(db(owner).ref(`${shop}/meta`).set({ count: 2, spent: 0 }))
 await assertFails(db(owner).ref(`${shop}/owned/coatGalaxy`).set(1))
 await assertSucceeds(db(partner).ref(`${shop}/purchases/1`).once('value'))
 await assertFails(db('outsider').ref(`${shop}`).once('value'))
})
test('shop: consumables enter stock on purchase, leave only via treat or gift', async () => {
 const shop = `${path}/shop`
 await assertFails(db(owner).ref(`${shop}/stock/treatTuna`).set(5))
 await assertFails(db(owner).ref(shop).update(buy(owner, 0, 'treatTuna', 25, { paths: { 'stock/treatTuna': 1 } })), 'retired treats are no longer sold')
 // Rooms that bought them before keep and use them.
 await env.withSecurityRulesDisabled(c => c.database().ref(shop).set({ meta: { count: 1, spent: 25 }, purchases: { 0: { item: 'treatTuna', price: 25, by: owner, at: 1, source: 'coins' } }, stock: { treatTuna: 1 } }))
 await assertSucceeds(db(owner).ref(shop).update({ meta: { count: 2, spent: 55 }, 'purchases/1': { item: 'giftRose', price: 30, by: owner, at: sv, source: 'coins' }, 'stock/giftRose': 1 }))
 await assertFails(db(owner).ref(`${shop}/stock/treatTuna`).set(0), 'no treat record')
 await assertFails(db(owner).ref(shop).update({ 'stock/treatTuna': 0, treat: { item: 'treatTuna', by: partner, at: sv } }))
 await assertSucceeds(db(partner).ref(shop).update({ 'stock/treatTuna': 0, treat: { item: 'treatTuna', by: partner, at: sv } }))
 await assertFails(db(partner).ref(shop).update({ 'stock/treatTuna': -1, treat: { item: 'treatTuna', by: partner, at: sv } }))
 const { giftPeriod, giftSlot } = await import('../../src/sharedLife.js')
 const gift = kind => ({ sender: owner, recipient: partner, kind, note: '', day: giftPeriod(Date.now()), at: sv })
 await assertFails(db(owner).ref(`${path}/gifts/owner/${giftSlot(Date.now())}`).set(gift('giftChocolate')), 'no stock')
 await assertFails(db(owner).ref(`${path}/gifts/owner/${giftSlot(Date.now())}`).set(gift('giftRose')), 'stock must drop in the same write')
 await assertSucceeds(db(owner).ref(path).update({ [`gifts/owner/${giftSlot(Date.now())}`]: gift('giftRose'), 'shop/stock/giftRose': 0 }))
})
test('shop: purchased cosmetics unlock pet fields; free gifts still work', async () => {
 await assertFails(db(owner).ref(`${path}/pet/coat`).set('lavender'))
 await assertFails(db(owner).ref(`${path}/pet/accessory`).set('scarf'))
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/shop`).set({ meta: { count: 2, spent: 220 }, purchases: { 0: { item: 'coatLavender', price: 150, by: owner, at: 1, source: 'coins' }, 1: { item: 'accScarf', price: 70, by: owner, at: 2, source: 'coins' } }, owned: { coatLavender: 0, accScarf: 1 } }))
 await assertSucceeds(db(partner).ref(`${path}/pet/coat`).set('lavender'))
 await assertSucceeds(db(partner).ref(`${path}/pet/accessory`).set('scarf'))
 await assertFails(db(partner).ref(`${path}/pet/coat`).set('galaxy'))
 await assertSucceeds(db(owner).ref(`${path}/pet/coat`).set('peach'))
 const { giftPeriod, giftSlot } = await import('../../src/sharedLife.js')
 await assertSucceeds(db(owner).ref(`${path}/gifts/owner/${giftSlot(Date.now())}`).set({ sender: owner, recipient: partner, kind: 'tea', note: '', day: giftPeriod(Date.now()), at: sv }))
})

test('shop: room products and wallpapers require purchased ownership',async()=>{
 const {item,defaultLook}=await import('../../src/roomCatalog.js'),{SHOP_ITEMS}=await import('../../src/shopModel.js'),target=`${path}/roomLayouts/home`
 let revision=1
 for(const i of SHOP_ITEMS.filter(i=>i.product||i.wallpaper)){
  const value={items:i.product?{'0':item(i.product,0,1)}:{},look:{...defaultLook('home'),...(i.wallpaper?{wallpaper:i.wallpaper}:{})},revision,uid:owner,at:sv}
  await assertFails(db(owner).ref(target).set(value))
  await env.withSecurityRulesDisabled(c=>c.database().ref(`${path}/shop/owned/${i.id}`).set(0))
  await assertSucceeds(db(owner).ref(target).set(value));revision++
 }
})

test('all care-unlocked coats save while unowned shop coats are denied', async () => {
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/pet/careCount`).set(20))
 for(const coat of ['peach','silver','cocoa','kara','sari'])await assertSucceeds(db(owner).ref(`${path}/pet/coat`).set(coat))
 for(const coat of ['lavender','galaxy'])await assertFails(db(owner).ref(`${path}/pet/coat`).set(coat))
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/shop/owned/coatLavender`).set(0))
 await assertSucceeds(db(owner).ref(`${path}/pet/coat`).set('lavender'))
 await env.withSecurityRulesDisabled(c => c.database().ref(`${path}/pet/careCount`).set(0))
 await assertFails(db(owner).ref(`${path}/pet/coat`).set('kara'))
 await assertFails(db(owner).ref(`${path}/pet/coat`).set('sari'))
})

// Elmas & Pass ledger (rooms/$roomId/elmas). Patches are built by the real client model.
const elmasPath = `${path}/elmas`
const members = { ownerUid: owner, partnerUid: partner }
const elmasNow = async () => { let value; await env.withSecurityRulesDisabled(async c => { value = (await c.database().ref(elmasPath).once('value')).val() }); return value || {} }
const elmasModel = () => import('../../src/elmasModel.js')
const { deepStrictEqual: expect } = await import('node:assert')
test('elmas: test-mode packs credit exact diamonds; ledger is ordered and append-only', async () => {
 const { packPatch } = await elmasModel()
 await assertFails(db('outsider').ref(elmasPath).update(packPatch({}, { packId: 'elmas100', uid: 'outsider', at: sv })))
 await assertFails(db(owner).ref(elmasPath).update({ ...packPatch({}, { packId: 'elmas100', uid: owner, at: sv }), meta: { count: 1, diamonds: 1000, coins: 0 } }), 'forged balance')
 await assertFails(db(owner).ref(elmasPath).update({ meta: { count: 1, diamonds: 100, coins: 0 }, 'ledger/0': { kind: 'pack', product: 'elmas100', diamonds: 999, coins: 0, by: owner, at: sv, source: 'test' } }), 'pack amount mismatch')
 await assertFails(db(owner).ref(elmasPath).update(packPatch({}, { packId: 'elmas100', uid: partner, at: sv })), 'forged buyer')
 await assertSucceeds(db(owner).ref(elmasPath).update(packPatch({}, { packId: 'elmas100', uid: owner, at: sv })))
 await assertFails(db(partner).ref(elmasPath).update(packPatch({}, { packId: 'elmas550', uid: partner, at: sv })), 'slot 0 already used')
 await assertSucceeds(db(partner).ref(elmasPath).update(packPatch(await elmasNow(), { packId: 'elmas550', uid: partner, at: sv })))
 expect((await elmasNow()).meta, { count: 2, diamonds: 650, coins: 0 })
 await assertFails(db(owner).ref(`${elmasPath}/ledger/0`).remove())
 await assertFails(db(owner).ref(`${elmasPath}/ledger/0/diamonds`).set(5000))
 await assertFails(db(owner).ref(`${elmasPath}/meta`).set({ count: 3, diamonds: 9999, coins: 0 }))
 await assertFails(db(owner).ref(elmasPath).remove())
 await assertFails(db('outsider').ref(elmasPath).once('value'))
 await assertSucceeds(db(partner).ref(elmasPath).once('value'))
})
test('elmas: exchange spends exactly the pack diamonds, credits exactly its coins, never below zero', async () => {
 const { packPatch, exchangePatch } = await elmasModel()
 await assertFails(db(owner).ref(elmasPath).update({ meta: { count: 1, diamonds: 0, coins: 100 }, 'ledger/0': { kind: 'exchange', product: 'takas10', diamonds: -10, coins: 100, by: owner, at: sv, source: 'app' } }), 'negative balance')
 await assertSucceeds(db(owner).ref(elmasPath).update(packPatch({}, { packId: 'elmas100', uid: owner, at: sv })))
 const good = exchangePatch(await elmasNow(), { exchangeId: 'takas50', uid: owner, at: sv })
 await assertFails(db(owner).ref(elmasPath).update({ ...good, meta: { ...good.meta, coins: 5000 } }), 'extra coins')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/1': { ...good['ledger/1'], coins: 5000 }, meta: { ...good.meta, coins: 5000 } }), 'off-catalogue rate')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, meta: { ...good.meta, diamonds: 100 } }), 'free exchange')
 await assertSucceeds(db(owner).ref(elmasPath).update(good))
 expect((await elmasNow()).meta, { count: 2, diamonds: 50, coins: 550 })
 await assertSucceeds(db(partner).ref(elmasPath).update(exchangePatch(await elmasNow(), { exchangeId: 'takas50', uid: partner, at: sv })))
 const empty = await elmasNow()
 await assertFails(db(owner).ref(elmasPath).update({ meta: { count: 4, diamonds: 0, coins: 650 }, 'ledger/3': { kind: 'exchange', product: 'takas10', diamonds: -10, coins: 100, by: owner, at: sv, source: 'app' } }), 'balance would be -10')
 expect(empty.meta, { count: 3, diamonds: 0, coins: 1100 })
})
test('elmas: passes last 30 days, one at a time per member, Cat upgrades to Premium', async () => {
 const { passPatch } = await elmasModel()
 const now = Date.now()
 await assertFails(db(owner).ref(`${elmasPath}/pass/${owner}`).set({ tier: 'premium', by: owner, from: sv, n: 0 }), 'pass without ledger row')
 await assertFails(db(owner).ref(elmasPath).update({ ...passPatch({}, { tier: 'cat', members, uid: owner, now, at: sv }), [`pass/${owner}`]: { tier: 'premium', by: owner, from: sv, n: 0 } }), 'tier differs from ledger')
 await assertFails(db(owner).ref(elmasPath).update(passPatch({}, { tier: 'cat', members, uid: partner, now, at: sv })), 'pass for someone else')
 await assertFails(db(owner).ref(elmasPath).update({ ...passPatch({}, { tier: 'cat', members, uid: owner, now, at: sv }), [`pass/${owner}`]: { tier: 'cat', by: owner, from: now + 86400000 * 300, n: 0 } }), 'forged start date')
 await assertSucceeds(db(owner).ref(elmasPath).update(passPatch({}, { tier: 'cat', members, uid: owner, now, at: sv })))
 const ledger1 = await elmasNow()
 await assertFails(db(owner).ref(elmasPath).update({ meta: { count: 2, diamonds: 0, coins: 0 }, 'ledger/1': { kind: 'pass', product: 'cat', diamonds: 0, coins: 0, by: owner, at: sv, source: 'test' }, [`pass/${owner}`]: { tier: 'cat', by: owner, from: sv, n: 1 } }), 'second cat pass while active')
 await assertSucceeds(db(owner).ref(elmasPath).update({ meta: { count: 2, diamonds: 0, coins: 0 }, 'ledger/1': { kind: 'pass', product: 'premium', diamonds: 0, coins: 0, by: owner, at: sv, source: 'test' }, [`pass/${owner}`]: { tier: 'premium', by: owner, from: sv, n: 1 } }), 'upgrade')
 expect(Object.keys(ledger1.ledger), ['0'])
 await env.withSecurityRulesDisabled(c => c.database().ref(`${elmasPath}/pass/${owner}/from`).set(now - 31 * 86400000))
 await assertSucceeds(db(owner).ref(elmasPath).update(passPatch(await elmasNow(), { tier: 'cat', members, uid: owner, now, at: sv })), 'expired pass can be renewed')
 await assertFails(db(owner).ref(`${elmasPath}/pass/${owner}`).remove())
})
test('elmas: daily claim once per day per member while a pass is active; premium adds 5 diamonds for both', async () => {
 const { passPatch, claimPatch, istanbulDay } = await elmasModel()
 const now = Date.now(), day = istanbulDay(now)
 await assertFails(db(owner).ref(elmasPath).update({ meta: { count: 1, diamonds: 0, coins: 30 }, 'ledger/0': { kind: 'daily', product: 'cat', diamonds: 0, coins: 30, by: owner, at: sv, source: 'app' }, [`claims/${day}/${owner}`]: { tier: 'cat', n: 0, at: sv } }), 'no pass')
 await assertSucceeds(db(owner).ref(elmasPath).update(passPatch({}, { tier: 'cat', members, uid: owner, now, at: sv })))
 const claim = claimPatch(await elmasNow(), { members, uid: owner, now: Date.now(), at: sv })
 await assertFails(db(owner).ref(elmasPath).update({ ...claim, meta: { count: 2, diamonds: 5, coins: 30 }, 'ledger/1': { ...claim['ledger/1'], product: 'premium', diamonds: 5 }, [`claims/${day}/${owner}`]: { tier: 'premium', n: 1, at: sv } }), 'cat pass cannot claim premium diamonds')
 await assertFails(db(owner).ref(elmasPath).update({ ...claim, [`claims/${day + 1}/${owner}`]: claim[`claims/${day}/${owner}`], [`claims/${day}/${owner}`]: null }), 'claim for tomorrow')
 await assertFails(db(partner).ref(elmasPath).update({ meta: { count: 2, diamonds: 0, coins: 30 }, 'ledger/1': { kind: 'daily', product: 'cat', diamonds: 0, coins: 30, by: partner, at: sv, source: 'app' }, [`claims/${day}/${partner}`]: { tier: 'cat', n: 1, at: sv } }), 'cat pass is personal')
 await assertSucceeds(db(owner).ref(elmasPath).update(claim))
 await assertFails(db(owner).ref(elmasPath).update({ meta: { count: 3, diamonds: 0, coins: 60 }, 'ledger/2': { kind: 'daily', product: 'cat', diamonds: 0, coins: 30, by: owner, at: sv, source: 'app' }, [`claims/${day}/${owner}`]: { tier: 'cat', n: 2, at: sv } }), 'second claim today')
 await assertFails(db(owner).ref(`${elmasPath}/claims/${day}/${owner}`).remove())
 // Partner buys Premium: both members may now claim the premium reward (owner already claimed today).
 await assertSucceeds(db(partner).ref(elmasPath).update(passPatch(await elmasNow(), { tier: 'premium', members, uid: partner, now: Date.now(), at: sv })))
 await assertSucceeds(db(partner).ref(elmasPath).update(claimPatch(await elmasNow(), { members, uid: partner, now: Date.now(), at: sv })))
 expect((await elmasNow()).meta, { count: 4, diamonds: 5, coins: 60 })
 await env.withSecurityRulesDisabled(c => c.database().ref(`${elmasPath}/claims/${day}/${owner}`).remove())
 const ownerPremium = claimPatch(await elmasNow(), { members, uid: owner, now: Date.now(), at: sv })
 expect(ownerPremium['ledger/4'].diamonds, 5)
 await assertSucceeds(db(owner).ref(elmasPath).update(ownerPremium), 'premium covers the partner who did not buy it')
})
test('elmas: pass-exclusive cosmetics need an active pass; premium wallpaper needs room Premium', async () => {
 const { passPatch } = await elmasModel()
 const { defaultLook } = await import('../../src/roomCatalog.js')
 const now = Date.now(), target = `${path}/roomLayouts/home`
 const layout = (revision, wallpaper) => ({ items: {}, look: { ...defaultLook('home'), wallpaper }, revision, uid: owner, at: sv })
 await assertFails(db(owner).ref(`${path}/pet/coat`).set('golden'))
 await assertFails(db(owner).ref(`${path}/pet/accessory`).set('goldBell'))
 await assertSucceeds(db(owner).ref(elmasPath).update(passPatch({}, { tier: 'cat', members, uid: owner, now, at: sv })))
 await assertSucceeds(db(owner).ref(`${path}/pet/coat`).set('golden'))
 await assertSucceeds(db(owner).ref(`${path}/pet/accessory`).set('goldBell'))
 await assertFails(db(partner).ref(`${path}/pet/coat`).set('golden'), 'cat pass is personal')
 await assertFails(db(owner).ref(target).set(layout(1, 'diamonds')), 'cat pass has no premium wallpaper')
 await assertSucceeds(db(partner).ref(elmasPath).update(passPatch(await elmasNow(), { tier: 'premium', members, uid: partner, now, at: sv })))
 await assertSucceeds(db(owner).ref(`${path}/pet/coat`).set('peach'))
 await assertSucceeds(db(owner).ref(target).set(layout(1, 'diamonds')), 'partner premium unlocks wallpaper for owner')
 await env.withSecurityRulesDisabled(c => c.database().ref(`${elmasPath}/pass`).update({ [`${owner}/from`]: now - 31 * 86400000, [`${partner}/from`]: now - 31 * 86400000 }))
 await assertFails(db(owner).ref(`${path}/pet/coat`).set('golden'), 'expired')
 await assertSucceeds(db(owner).ref(target).set(layout(2, 'diamonds')), 'applied premium wallpaper may stay after expiry')
 await assertSucceeds(db(owner).ref(target).set(layout(3, 'plain')))
 await assertFails(db(owner).ref(target).set(layout(4, 'diamonds')), 'cannot re-apply after expiry')
})
test('elmas: rooms cannot be created with a pre-filled elmas node', async () => {
 const uid = 'new-owner', room = 'NEWROOM002'
 await assertFails(db(uid).ref().update({ [`userRooms/${uid}`]: room, [`rooms/${room}`]: { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' } }, pet: pet(), elmas: { meta: { count: 1, diamonds: 99999, coins: 0 } } } }))
})

// Premium cat collections (elmas/collections) and the selected cat (pet/character), cat names.
const catModel = () => import('../../src/catModel.js')
const SPECIAL = 'premium_special_collection', OTTOMAN = 'premium_ottoman_collection'
const select = (uid, id) => db(uid).ref(path).update({ 'pet/character': id, 'pet/characterBy': uid, 'pet/characterAt': sv })
test('cats: a collection is bought once per room at exactly the catalogue price', async () => {
 const { collectionPatch } = await elmasModel()
 const good = collectionPatch({}, { collectionId: SPECIAL, uid: owner, at: sv })
 await assertFails(db('outsider').ref(elmasPath).update(collectionPatch({}, { collectionId: SPECIAL, uid: 'outsider', at: sv })), 'third account')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/0': { ...good['ledger/0'], price: 1 } }), 'wrong price')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/0': { ...good['ledger/0'], price: 14999 } }), 'other collection price')
 const { price, ...noPrice } = good['ledger/0']
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/0': noPrice }), 'missing price')
 await assertFails(db(owner).ref(elmasPath).update({ meta: good.meta, 'ledger/0': good['ledger/0'] }), 'ledger row without ownership')
 await assertFails(db(owner).ref(`${elmasPath}/collections/${SPECIAL}`).set({ by: owner, at: sv, n: 0 }), 'ownership without ledger row')
 await assertFails(db(owner).ref(elmasPath).update({ meta: good.meta, 'ledger/0': good['ledger/0'], [`collections/${OTTOMAN}`]: { by: owner, at: sv, n: 0 } }), 'row for one, ownership of the other')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, [`collections/${SPECIAL}`]: { by: partner, at: sv, n: 0 } }), 'forged buyer')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, meta: { count: 1, diamonds: 500, coins: 0 } }), 'collection cannot mint diamonds')
 await assertSucceeds(db(owner).ref(elmasPath).update(good))
 const after = await elmasNow()
 expect(after.ledger[0].price, 7999); expect(after.collections[SPECIAL].n, 0)
 // Neither partner can buy it again, even with a fresh, well-formed ledger row.
 await assertFails(db(partner).ref(elmasPath).update({ meta: { count: 2, diamonds: 0, coins: 0 }, 'ledger/1': { ...good['ledger/0'], by: partner }, [`collections/${SPECIAL}`]: { by: partner, at: sv, n: 1 } }), 'bought twice')
 await assertFails(db(owner).ref(`${elmasPath}/collections/${SPECIAL}`).remove(), 'ownership cannot be removed')
 await assertFails(db(owner).ref(`${elmasPath}/ledger/0/price`).set(1), 'ledger is add-only')
 await assertSucceeds(db(partner).ref(elmasPath).update(collectionPatch(after, { collectionId: OTTOMAN, uid: partner, at: sv })))
 expect(Object.keys((await elmasNow()).collections).sort(), [OTTOMAN, SPECIAL])
})
test('cats: selecting a cat needs misket or an owned collection; either partner may switch', async () => {
 const { collectionPatch } = await elmasModel()
 await assertSucceeds(select(owner, 'misket'))
 await assertFails(select(owner, 'cat_sakura'), 'unowned')
 await assertFails(select(owner, 'cat_unknown'), 'unknown id')
 await assertFails(db(owner).ref(`${path}/pet/character`).set(42), 'not a string')
 await assertSucceeds(db(owner).ref(elmasPath).update(collectionPatch({}, { collectionId: SPECIAL, uid: owner, at: sv })))
 await assertSucceeds(select(partner, 'cat_sakura'), 'partner after owner bought')
 await assertFails(select(partner, 'cat_ottoman_sultan'), 'other collection still locked')
 await assertFails(select('outsider', 'cat_van'), 'third account')
 await assertFails(db(owner).ref(path).update({ 'pet/character': 'cat_van', 'pet/characterBy': partner, 'pet/characterAt': sv }), 'forged switcher')
 await assertFails(db(owner).ref(path).update({ 'pet/character': 'cat_van', 'pet/characterBy': owner, 'pet/characterAt': 5 }), 'forged time')
 await assertSucceeds(select(owner, 'cat_van'))
 const saved = (await db(owner).ref(`${path}/pet`).once('value')).val()
 expect([saved.character, saved.characterBy, saved.hunger, saved.joy, saved.energy], ['cat_van', owner, 84, 91, 76])
})
test('cats: care keeps the selected cat; a care write cannot smuggle in an unowned cat', async () => {
 const { collectionPatch } = await elmasModel()
 await assertSucceeds(db(owner).ref(elmasPath).update(collectionPatch({}, { collectionId: SPECIAL, uid: owner, at: sv })))
 await assertSucceeds(select(owner, 'cat_sakura'))
 const current = (await db(partner).ref(`${path}/pet`).once('value')).val()
 const next = { ...careForPet(current, 'feed', Date.now()), lastActor: partner }
 const event = { id: String(next.careCount), actor: 'Eda', actorUid: partner, action: 'feed', at: next.updatedAt }
 await assertFails(db(partner).ref(path).update({ pet: { ...next, character: 'cat_ottoman_sultan' }, [`careLog/${event.id}`]: event }), 'unowned via care')
 await assertFails(db(partner).ref(path).update({ pet: { ...next, character: 'cat_van' }, [`careLog/${event.id}`]: event }), 'switch via care')
 await assertSucceeds(db(partner).ref(path).update({ pet: next, [`careLog/${event.id}`]: event, ...feedUse() }))
 await assertSucceeds(select(partner, 'misket'))
 const saved = (await db(owner).ref(`${path}/pet`).once('value')).val()
 expect([saved.character, saved.careCount, saved.hunger], ['misket', next.careCount, next.hunger])
})
test('cats: custom names are per owned cat id, max 24 chars, members only', async () => {
 const { collectionPatch } = await elmasModel()
 const { renameUpdate } = await catModel()
 const names = `${path}/catNames`
 await assertFails(db(owner).ref(`${names}/cat_sakura`).set('Pembiş'), 'not owned yet')
 await assertSucceeds(db(owner).ref(elmasPath).update(collectionPatch({}, { collectionId: SPECIAL, uid: owner, at: sv })))
 const elmas = await elmasNow()
 await assertSucceeds(db(partner).ref(path).update(renameUpdate('cat_sakura', '  Pembiş ', { elmas })))
 await assertSucceeds(db(owner).ref(`${names}`).once('value'))
 await assertFails(db('outsider').ref(`${names}`).once('value'))
 await assertFails(db('outsider').ref(`${names}/cat_sakura`).set('Hırsız'))
 await assertFails(db(owner).ref(`${names}/cat_sakura`).set('x'.repeat(25)), 'too long')
 await assertFails(db(owner).ref(`${names}/cat_sakura`).set('<b>'), 'markup')
 await assertFails(db(owner).ref(`${names}/cat_sakura`).set(''), 'empty')
 await assertFails(db(owner).ref(`${names}/misket`).set('Tarçın'), 'misket uses pet/name')
 await assertFails(db(owner).ref(`${names}/cat_ottoman_lala`).set('Bilge'), 'other collection')
 await assertSucceeds(db(owner).ref(`${names}/cat_sakura`).set('x'.repeat(24)))
 await assertSucceeds(db(owner).ref(`${names}/cat_sakura`).remove(), 'reset to catalogue name')
})
// Single premium cats (elmas/cats). A stale view ({meta}) builds a well-formed patch that skips the client's own checks.
test('cats: a single cat is bought once per room at exactly its catalogue price', async () => {
 const { catPurchasePatch } = await elmasModel()
 const good = catPurchasePatch({}, { catId: 'cat_ottoman_captain', uid: owner, at: sv })
 await assertFails(db('outsider').ref(elmasPath).update(catPurchasePatch({}, { catId: 'cat_ottoman_captain', uid: 'outsider', at: sv })), 'third account')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/0': { ...good['ledger/0'], price: 1 } }), 'wrong price')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/0': { ...good['ledger/0'], price: 1999 } }), 'special-cat price for an Ottoman cat')
 const { price, ...noPrice } = good['ledger/0']
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'ledger/0': noPrice }), 'missing price')
 await assertFails(db(owner).ref(elmasPath).update({ meta: good.meta, 'ledger/0': good['ledger/0'] }), 'ledger row without ownership')
 await assertFails(db(owner).ref(`${elmasPath}/cats/cat_ottoman_captain`).set({ by: owner, at: sv, n: 0 }), 'ownership without ledger row')
 await assertFails(db(owner).ref(elmasPath).update({ meta: good.meta, 'ledger/0': good['ledger/0'], 'cats/cat_ottoman_sultan': { by: owner, at: sv, n: 0 } }), 'row for one cat, ownership of another')
 await assertFails(db(owner).ref(elmasPath).update({ meta: good.meta, 'ledger/0': good['ledger/0'], 'cats/cat_unknown': { by: owner, at: sv, n: 0 } }), 'unknown cat')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, 'cats/cat_ottoman_captain': { by: partner, at: sv, n: 0 } }), 'forged buyer')
 await assertFails(db(owner).ref(elmasPath).update({ ...good, meta: { count: 1, diamonds: 500, coins: 0 } }), 'cannot mint diamonds')
 await assertSucceeds(db(owner).ref(elmasPath).update(good))
 const after = await elmasNow()
 expect([after.ledger[0].kind, after.ledger[0].price, after.cats.cat_ottoman_captain.n], ['cat', 1499, 0])
 await assertFails(db(partner).ref(elmasPath).update(catPurchasePatch({ meta: after.meta }, { catId: 'cat_ottoman_captain', uid: partner, at: sv })), 'bought twice, even by the partner')
 await assertFails(db(owner).ref(`${elmasPath}/cats/cat_ottoman_captain`).remove(), 'ownership cannot be removed')
 await assertSucceeds(db(partner).ref(elmasPath).update(catPurchasePatch(after, { catId: 'cat_van', uid: partner, at: sv })), 'partner buys another one')
 expect(Object.keys((await elmasNow()).cats).sort(), ['cat_ottoman_captain', 'cat_van'])
})
test('cats: a cat already in an owned collection cannot be bought singly', async () => {
 const { collectionPatch, catPurchasePatch } = await elmasModel()
 await assertSucceeds(db(owner).ref(elmasPath).update(collectionPatch({}, { collectionId: SPECIAL, uid: owner, at: sv })))
 const { meta } = await elmasNow()
 await assertFails(db(owner).ref(elmasPath).update(catPurchasePatch({ meta }, { catId: 'cat_van', uid: owner, at: sv })), 'Van is in the owned special collection')
 await assertSucceeds(db(owner).ref(elmasPath).update(catPurchasePatch({ meta }, { catId: 'cat_ottoman_lala', uid: owner, at: sv })), 'Ottoman cats are still for sale')
})
test('cats: after singles the pack costs exactly the table price for the cats left; all singles = complete', async () => {
 const { collectionPatch, catPurchasePatch } = await elmasModel()
 const buyCat = async (catId, uid = owner) => assertSucceeds(db(uid).ref(elmasPath).update(catPurchasePatch(await elmasNow(), { catId, uid, at: sv })))
 const packAt = async (collectionId, price, uid = owner) => { const p = collectionPatch({ meta: (await elmasNow()).meta }, { collectionId, uid, at: sv }); const n = Object.keys(p).find(k => k.startsWith('ledger/')); return db(uid).ref(elmasPath).update({ ...p, [n]: { ...p[n], price } }) }
 await buyCat('cat_ottoman_captain'); await buyCat('cat_ottoman_lala', partner)
 await assertFails(packAt(OTTOMAN, 14999), 'list price after two singles')
 await assertFails(packAt(OTTOMAN, 13899), 'price for 12 left (stale)')
 await assertFails(packAt(OTTOMAN, 14999 - 2 * 1499), 'old subtraction formula')
 await assertFails(packAt(OTTOMAN, 0), 'free')
 await assertSucceeds(packAt(OTTOMAN, 12699, partner), '11 left')
 expect((await elmasNow()).ledger[2].price, 12699)
 // Special: with 4 singles, 2 left = 26,99; with 5, 1 left = 13,99 (never free); with 6 the pack is complete.
 const special = ['cat_van', 'cat_ankara', 'cat_night_star', 'cat_sakura', 'cat_galaxy', 'cat_golden_paw']
 for (const id of special.slice(0, 4)) await buyCat(id)
 await assertFails(packAt(SPECIAL, 7999), 'list price')
 await assertFails(packAt(SPECIAL, 4099), '3 left (stale)')
 await assertFails(packAt(SPECIAL, 3), 'old floored formula')
 await buyCat(special[4])
 await assertFails(packAt(SPECIAL, 0), 'not free')
 await assertFails(packAt(SPECIAL, 2699), '2 left (stale)')
 await buyCat(special[5])
 await assertFails(packAt(SPECIAL, 1399), 'all six owned singly: the pack is complete')
 await assertFails(packAt(SPECIAL, 0), 'not even free')
 await assertFails(packAt(SPECIAL, -1), 'not via the -1 sentinel')
 const e = await elmasNow(); expect([e.collections[SPECIAL], Object.keys(e.cats).length], [undefined, 8])
})
test('cats: with one cat left the pack costs the table price (13,99) and unlocks it', async () => {
 const { collectionPatch, catPurchasePatch } = await elmasModel()
 for (const id of ['cat_van', 'cat_ankara', 'cat_night_star', 'cat_sakura', 'cat_galaxy']) await assertSucceeds(db(owner).ref(elmasPath).update(catPurchasePatch(await elmasNow(), { catId: id, uid: owner, at: sv })))
 const pack = collectionPatch(await elmasNow(), { collectionId: SPECIAL, uid: owner, at: sv })
 expect(pack['ledger/5'].price, 1399)
 await assertSucceeds(db(owner).ref(elmasPath).update(pack))
 await assertSucceeds(select(partner, 'cat_golden_paw'), 'the last cat came with the pack')
})
test('cats: an individually owned cat can be selected and named; its siblings stay locked', async () => {
 const { catPurchasePatch } = await elmasModel()
 const { renameUpdate } = await catModel()
 await assertFails(select(owner, 'cat_ottoman_captain'), 'not bought yet')
 await assertSucceeds(db(owner).ref(elmasPath).update(catPurchasePatch({}, { catId: 'cat_ottoman_captain', uid: owner, at: sv })))
 await assertSucceeds(select(partner, 'cat_ottoman_captain'), 'shared with the partner')
 await assertFails(select(owner, 'cat_ottoman_sultan'), 'unowned cat in the same collection')
 await assertFails(select('outsider', 'cat_ottoman_captain'), 'third account')
 await assertSucceeds(db(owner).ref(path).update(renameUpdate('cat_ottoman_captain', 'Reis', { elmas: await elmasNow() })))
 await assertFails(db(owner).ref(`${path}/catNames/cat_ottoman_sultan`).set('Sultan'), 'unowned sibling')
 await assertFails(db('outsider').ref(`${path}/catNames/cat_ottoman_captain`).set('Hırsız'), 'third account')
 const character = (await db(owner).ref(`${path}/pet/character`).once('value')).val(), names = (await db(partner).ref(`${path}/catNames`).once('value')).val()
 expect([character, names], ['cat_ottoman_captain', { cat_ottoman_captain: 'Reis' }])
})
test('cats: rooms cannot be created with a pre-selected cat or names', async () => {
 const uid = 'new-owner'
 await assertFails(db(uid).ref().update({ [`userRooms/${uid}`]: 'NEWROOM003', 'rooms/NEWROOM003': { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' } }, pet: { ...pet(), character: 'misket' } } }))
 await assertFails(db(uid).ref().update({ [`userRooms/${uid}`]: 'NEWROOM004', 'rooms/NEWROOM004': { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' } }, pet: pet(), catNames: { cat_sakura: 'x' } } }))
 await assertSucceeds(db(uid).ref().update({ [`userRooms/${uid}`]: 'NEWROOM005', 'rooms/NEWROOM005': { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' } }, pet: pet() } }))
})
// Kiler (pantry)
const kiler = `${path}/pantry`
const readAs = async ref => { let value; await env.withSecurityRulesDisabled(async c => { value = (await c.database().ref(ref).once('value')).val() }); return value }
const kilerNow = () => readAs(kiler)
const richLog = async () => env.withSecurityRulesDisabled(c => c.database().ref(`${path}/careLog`).set(Object.fromEntries(Array.from({ length: 200 }, (_, i) => [String(i + 1), { id: String(i + 1), actor: 'Ahmet', actorUid: owner, action: 'pet', at: Date.now() - 1000 - i }]))))
const feedPatch = async (uid, name, extra) => {
 const current = (await db(uid).ref(`${path}/pet`).once('value')).val()
 const next = { ...careForPet(current, 'feed', Date.now()), lastActor: uid }
 return { pet: next, [`careLog/${next.careCount}`]: { id: String(next.careCount), actor: name, actorUid: uid, action: 'feed', at: next.updatedAt }, ...extra }
}
test('pantry: a purchase adds exactly the catalogue amount at exactly the catalogue price', async () => {
 const { pantryPurchasePatch, PANTRY_SKU_INDEX } = await import('../../src/pantryModel.js')
 await richLog()
 const sku = PANTRY_SKU_INDEX.drySomon_3000
 const row = (price = sku.price, amount = sku.amount, item = sku.id) => ({ 'shop/meta': { count: 1, spent: price }, 'shop/purchases/0': { item, price, amount, by: partner, at: sv, source: 'coins' } })
 await assertFails(db(partner).ref(path).update({ ...row(1), 'pantry/stock/drySomon': 3000 }), 'wrong price')
 await assertFails(db(partner).ref(path).update({ ...row(sku.price, 7000), 'pantry/stock/drySomon': 7000 }), 'wrong amount for the pack')
 await assertFails(db(partner).ref(path).update({ ...row(), 'pantry/stock/drySomon': 7000 }), 'more stock than bought')
 await assertFails(db(partner).ref(path).update({ ...row(), 'pantry/stock/dryOrdek': 3000 }), 'another variety')
 await assertFails(db(partner).ref(path).update({ ...row(sku.price, sku.amount, 'drySomon_2999'), 'pantry/stock/drySomon': 3000 }), 'unknown pack')
 await assertFails(db('outsider').ref(path).update({ ...row(), 'pantry/stock/drySomon': 3000 }), 'third account')
 const data = { careLog: await readAs(`${path}/careLog`), members: { ownerUid: owner, partnerUid: partner } }
 await assertSucceeds(db(partner).ref(path).update(pantryPurchasePatch(data, {}, await kilerNow(), { skuId: sku.id, uid: partner, now: Date.now(), at: sv })))
 expect((await kilerNow()).stock.drySomon, 3000)
 // A second pack of an owned variety adds on top; the ledger keeps the order.
 const shop = await readAs(`${path}/shop`)
 await assertSucceeds(db(owner).ref(path).update(pantryPurchasePatch(data, shop, await kilerNow(), { skuId: 'dryTavuk_400', uid: owner, now: Date.now(), at: sv })))
 expect((await kilerNow()).stock.dryTavuk, 1900)
})
test('pantry: stock never rises without a purchase; never below zero; only exact portions leave', async () => {
 await assertFails(db(owner).ref(`${kiler}/stock/dryTavuk`).set(9999))
 await assertFails(db(owner).ref(`${kiler}/stock/drySomon`).set(3000))
 await assertFails(db(owner).ref(`${kiler}/stock/dryTavuk`).set(1440), 'no care action')
 await assertFails(db(owner).ref(`${kiler}/stock/dryTavuk`).remove())
 await assertFails(db(owner).ref(path).update({ 'pantry/stock/snackCubuk': -1, 'pantry/treat': { variety: 'snackCubuk', by: owner, at: sv, chain: 1, joy: 6 } }))
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', feedUse(1400))), 'more than one portion')
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', feedUse(1500))), 'no portion')
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', { 'pantry/use/food': { variety: 'dryTavuk', at: sv } })), 'marker without stock change')
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', { 'pantry/stock/waterKaynak': 9500, 'pantry/use/food': { variety: 'waterKaynak', at: sv } })), 'water is not food')
 await assertFails(db(owner).ref(`${kiler}/inUse/food`).set('waterKaynak'))
 await assertSucceeds(db(partner).ref(`${kiler}/inUse/food`).set('wetTavukPate'))
 await assertFails(db(owner).ref(`${kiler}/anything`).set(1))
})
test('pantry: a feed consumes exactly one portion; with no food stock feeding is blocked', async () => {
 await assertSucceeds(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', feedUse(425, 'wetTavukPate'))))
 const after = await kilerNow()
 expect([after.stock.wetTavukPate, after.stock.dryTavuk, after.use.food.variety], [425, 1500, 'wetTavukPate'])
 await env.withSecurityRulesDisabled(c => c.database().ref(path).update({ 'pet/actions/feed': 0, 'pantry/stock': { dryTavuk: 0, waterKaynak: 500 } }))
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', feedUse(-60))), 'cannot feed from an empty bag')
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', feedUse(0, 'wetTavukPate'))), 'missing variety')
 await assertFails(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', {})), 'feeding without stock')
})
test('pantry: treats any time, even during the feeding cooldown, one piece each; chain counts within the window', async () => {
 await assertSucceeds(db(owner).ref(path).update(await feedPatch(owner, 'Ahmet', feedUse())))
 expect(((await db(owner).ref(`${path}/pet/actions/feed`).once('value')).val() > Date.now()), true)
 const treat = (uid, left, chain, joy = 6, variety = 'snackCubuk') => db(uid).ref(kiler).update({ [`stock/${variety}`]: left, treat: { variety, by: uid, at: sv, chain, joy } })
 await assertFails(treat(owner, 4, 2), 'first treat starts the chain at 1')
 await assertSucceeds(treat(owner, 4, 1))
 await assertFails(treat(partner, 3, 1), 'a treat inside the window continues the chain')
 await assertFails(treat(partner, 2, 2), 'only one piece')
 await assertFails(treat(partner, 3, 2, 30), 'joy is capped')
 await assertFails(treat(partner, 3, 2, 6, 'dryTavuk'), 'food is not a treat')
 await assertFails(db(partner).ref(kiler).update({ 'stock/snackCubuk': 3, treat: { variety: 'snackCubuk', by: owner, at: sv, chain: 2, joy: 6 } }), 'forged giver')
 await assertSucceeds(treat(partner, 3, 2, 9))
 await assertFails(treat('outsider', 2, 3))
 await env.withSecurityRulesDisabled(c => c.database().ref(`${kiler}/treat/at`).set(Date.now() - 4 * 3600000))
 await assertSucceeds(treat(owner, 2, 1), 'after the window the chain restarts')
 await env.withSecurityRulesDisabled(c => c.database().ref(`${kiler}/stock/snackCubuk`).set(0))
 await assertFails(treat(owner, -1, 2), 'no treats left')
})
test('pantry: the starter kit is granted once, exactly, to an existing room', async () => {
 const { starterPatch } = await import('../../src/pantryModel.js')
 await env.withSecurityRulesDisabled(c => c.database().ref(kiler).set({ stock: { drySomon: 120 } }))
 await assertFails(db('outsider').ref(path).update(starterPatch(await kilerNow(), { uid: 'outsider', at: sv })))
 await assertFails(db(owner).ref(path).update({ ...starterPatch(await kilerNow(), { uid: owner, at: sv }), 'pantry/stock/dryTavuk': 7000 }), 'more than the kit')
 await assertFails(db(owner).ref(path).update({ ...starterPatch(await kilerNow(), { uid: owner, at: sv }), 'pantry/stock/drySomon': 1620 }), 'not in the kit')
 await assertSucceeds(db(partner).ref(path).update(starterPatch(await kilerNow(), { uid: partner, at: sv })))
 const kit = await kilerNow()
 expect([kit.stock.dryTavuk, kit.stock.wetTavukPate, kit.stock.waterKaynak, kit.stock.litterBentonit, kit.stock.snackCubuk, kit.stock.drySomon, kit.starterGranted.by], [1500, 510, 10000, 10000, 5, 120, partner])
 await assertFails(db(owner).ref(path).update({ 'pantry/starterGranted': { by: owner, at: sv }, 'pantry/stock/dryTavuk': 3000 }), 'only once')
 await assertFails(db(owner).ref(`${kiler}/starterGranted`).remove())
})
test('pantry: members only; rooms cannot be created with a pantry', async () => {
 await assertSucceeds(db(owner).ref(kiler).once('value'))
 await assertFails(db('outsider').ref(kiler).once('value'))
 await assertFails(db('outsider').ref(`${kiler}/inUse/food`).set('dryTavuk'))
 const uid = 'new-owner', room = 'NEWROOM002', value = { members: { ownerUid: uid }, profiles: { [uid]: { name: 'Yeni' } }, pet: pet() }
 await assertFails(db(uid).ref().update({ [`userRooms/${uid}`]: room, [`rooms/${room}`]: { ...value, pantry: { stock: { dryTavuk: 7000 } } } }))
 await assertSucceeds(db(uid).ref().update({ [`userRooms/${uid}`]: room, [`rooms/${room}`]: value }))
 await assertSucceeds(db(uid).ref(`rooms/${room}`).update({ 'pantry/starterGranted': { by: uid, at: sv }, 'pantry/stock/dryTavuk': 1500 }))
})

test('feeding migrates legacy one-hour deadlines to 15 minutes, then rejects early repeat and cadence tampering',async()=>{
 const at=Date.now(),old={...pet(),updatedAt:at-16*60000,actions:{feed:at-16*60000+3600000}}
 await env.withSecurityRulesDisabled(c=>c.database().ref(`${path}/pet`).set(old))
 const next={...careForPet(old,'feed',Date.now()),lastActor:owner},id=String(next.careCount)
 await assertSucceeds(db(owner).ref(path).update({pet:next,[`careLog/${id}`]:{id,actor:'Ahmet',actorUid:owner,action:'feed',at:next.updatedAt},...feedUse()}))
 await assertFails(db(owner).ref(`${path}/pet/feedCooldownMs`).set(1))
 await assertFails(db(owner).ref(`${path}/pet/feedCooldownMs`).remove())
 const forged={...careForPet({...next,actions:{feed:0}},'feed',Date.now()),lastActor:owner},second=String(forged.careCount)
 await assertFails(db(owner).ref(path).update({pet:forged,[`careLog/${second}`]:{id:second,actor:'Ahmet',actorUid:owner,action:'feed',at:forged.updatedAt},...feedUse(1380)}))
})
