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
before(async () => { env = await initializeTestEnvironment({ projectId: 'bizim-kedimiz', database: { host: '127.0.0.1', port: Number(process.env.FIREBASE_DATABASE_EMULATOR_HOST?.split(':').pop()||9000), rules: await readFile(new URL('../../database.rules.json', import.meta.url), 'utf8') } }) })
beforeEach(async () => { await env.clearDatabase(); await env.withSecurityRulesDisabled(async c => c.database().ref(path).set({ members: { ownerUid: owner, partnerUid: partner }, profiles: { [owner]: { name: 'Ahmet' }, [partner]: { name: 'Eda' } }, pet: pet() })) })
after(async () => { await env?.cleanup() })
test('root reads and outsider reads are denied; member pet read works', async () => {
 await assertFails(db(owner).ref(path).once('value'))
 await assertFails(db('outsider').ref(`${path}/pet`).once('value'))
 await assertFails(env.unauthenticatedContext().database().ref(`${path}/pet`).once('value'))
 await assertSucceeds(db(owner).ref(`${path}/pet`).once('value'))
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
 await assertSucceeds(db(owner).ref(path).update({ pet: next, [`careLog/${id}`]: event }))
 await assertFails(db(owner).ref(path).update({ pet: next, [`careLog/${id}`]: event }))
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
  return db(uid).ref(path).update({ pet: next, [`careLog/${next.careCount}`]: { id: String(next.careCount), actor: name, actorUid: uid, action: 'feed', at: next.updatedAt } })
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
 const water=`${path}/houseCare/water`,litter=`${path}/houseCare/litter`
 await assertFails(db('outsider').ref(water).set({at:{'.sv':'timestamp'},uid:'outsider'}))
 await assertFails(db(owner).ref(water).set({at:{'.sv':'timestamp'},uid:partner}))
 await assertFails(db(owner).ref(water).set({at:1,uid:owner}))
 await assertFails(db(owner).ref(water).set({at:{'.sv':'timestamp'},uid:owner,extra:true}))
 await assertSucceeds(db(owner).ref(water).set({at:{'.sv':'timestamp'},uid:owner}))
 await assertSucceeds(db(partner).ref(water).once('value'))
 await assertFails(db(partner).ref(water).set({at:{'.sv':'timestamp'},uid:partner}))
 await assertFails(db(owner).ref(water).remove())
 await assertFails(db('outsider').ref(water).once('value'))
 await assertSucceeds(db(partner).ref(litter).set({at:{'.sv':'timestamp'},uid:partner}))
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
 const {defaultRoomLayout,defaultLook,item}=await import('../../src/roomCatalog.js')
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
 await assertSucceeds(db(owner).ref(shop).update(buy(owner, 0, 'treatTuna', 25, { paths: { 'stock/treatTuna': 1 } })))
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
