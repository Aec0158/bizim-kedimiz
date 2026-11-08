import { after, before, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import { careTransactionUpdate } from '../../src/domain.js'

const projectId = 'bizim-kedimiz'
const roomId = 'TESTROOM01'
const ownerUid = 'owner-user'
const partnerUid = 'partner-user'
const outsiderUid = 'outsider-user'
const databaseHost = process.env.FIREBASE_DATABASE_EMULATOR_HOST || '127.0.0.1:9000'
const [host, portText] = databaseHost.split(':')
let env

const pet = (now = Date.now()) => ({
  hunger: 60,
  joy: 60,
  energy: 60,
  updatedAt: now,
  actions: {},
})

async function seedRoom({ partner = partnerUid } = {}) {
  await env.withSecurityRulesDisabled(async context => {
    await context.database().ref(`rooms/${roomId}`).set({
      members: { ownerUid, ...(partner ? { partnerUid: partner } : {}) },
      profiles: {
        [ownerUid]: { name: 'Ahmet' },
        ...(partner ? { [partner]: { name: 'Eda' } } : {}),
      },
      pet: pet(),
    })
  })
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    database: {
      host,
      port: Number(portText),
      rules: await readFile(new URL('../../database.rules.json', import.meta.url), 'utf8'),
    },
  })
})

beforeEach(async () => {
  await env.clearDatabase()
})

after(async () => {
  await env?.cleanup()
})

describe('oda üyeliği ve gizlilik', () => {
  test('oturum açmış kullanıcı geçerli başlangıç verisiyle oda kurabilir', async () => {
    const owner = env.authenticatedContext(ownerUid).database()
    await assertSucceeds(owner.ref(`rooms/${roomId}`).set({
      members: { ownerUid },
      profiles: { [ownerUid]: { name: 'Ahmet' } },
      pet: pet(),
      reunion: '',
    }))
  })

  test('yalnızca oda üyeleri odanın tamamını okuyabilir', async () => {
    await seedRoom()
    await assertSucceeds(env.authenticatedContext(ownerUid).database().ref(`rooms/${roomId}`).once('value'))
    await assertSucceeds(env.authenticatedContext(partnerUid).database().ref(`rooms/${roomId}`).once('value'))
    await assertFails(env.authenticatedContext(outsiderUid).database().ref(`rooms/${roomId}`).once('value'))
    await assertFails(env.unauthenticatedContext().database().ref(`rooms/${roomId}`).once('value'))
  })

  test('oda kodunu bilen üçüncü kişi üye kimliklerini okuyamaz', async () => {
    await seedRoom()
    await assertFails(env.authenticatedContext(outsiderUid).database().ref(`rooms/${roomId}/members`).once('value'))
  })

  test('boş partner yuvasını yalnızca bir hesap kazanabilir', async () => {
    await seedRoom({ partner: null })
    const first = env.authenticatedContext('candidate-a').database().ref(`rooms/${roomId}/members/partnerUid`).set('candidate-a')
    const second = env.authenticatedContext('candidate-b').database().ref(`rooms/${roomId}/members/partnerUid`).set('candidate-b')
    const results = await Promise.allSettled([first, second])
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    assert.equal(results.filter(result => result.status === 'rejected').length, 1)
  })

  test('dolu odaya üçüncü kişi katılamaz ve profil yazamaz', async () => {
    await seedRoom()
    const outsider = env.authenticatedContext(outsiderUid).database()
    await assertFails(outsider.ref(`rooms/${roomId}/members/partnerUid`).set(outsiderUid))
    await assertFails(outsider.ref(`rooms/${roomId}/profiles/${outsiderUid}`).set({ name: 'Yabancı' }))
  })
})

describe('veri doğrulama ve kimlik bütünlüğü', () => {
  test('üye geçerli mesaj yazabilir; başkasının UID değeriyle veya aşırı uzun mesajla yazamaz', async () => {
    await seedRoom()
    const owner = env.authenticatedContext(ownerUid).database()
    await assertSucceeds(owner.ref(`rooms/${roomId}/messages/valid`).set({ text: 'Merhaba', sender: 'Ahmet', senderUid: ownerUid, at: Date.now() }))
    await assertFails(owner.ref(`rooms/${roomId}/messages/forged`).set({ text: 'Sahte', sender: 'Eda', senderUid: partnerUid, at: Date.now() }))
    await assertFails(owner.ref(`rooms/${roomId}/messages/large`).set({ text: 'x'.repeat(301), sender: 'Ahmet', senderUid: ownerUid, at: Date.now() }))
    await assertFails(owner.ref(`rooms/${roomId}/messages/extra`).set({ text: 'Merhaba', sender: 'Ahmet', senderUid: ownerUid, at: Date.now(), admin: true }))
  })

  test('kedi değerleri sınır dışına veya yanlış türe çıkarılamaz', async () => {
    await seedRoom()
    const owner = env.authenticatedContext(ownerUid).database()
    await assertFails(owner.ref(`rooms/${roomId}/pet/hunger`).set(101))
    await assertFails(owner.ref(`rooms/${roomId}/pet/joy`).set('çok mutlu'))
    await assertFails(owner.ref(`rooms/${roomId}/pet/unknown`).set(true))
    await assertSucceeds(owner.ref(`rooms/${roomId}/pet/hunger`).set(80))
  })

  test('ruh hâli ve günlük cevap yalnızca kişinin kendi UID alanına yazılır', async () => {
    await seedRoom()
    const owner = env.authenticatedContext(ownerUid).database()
    const mood = { name: 'Ahmet', value: 'Mutlu', at: Date.now() }
    await assertSucceeds(owner.ref(`rooms/${roomId}/mood/${ownerUid}`).set(mood))
    await assertFails(owner.ref(`rooms/${roomId}/mood/${partnerUid}`).set(mood))
    await assertFails(owner.ref(`rooms/${roomId}/mood/${ownerUid}`).set({ ...mood, value: 'Geçersiz' }))
    const answerRef = owner.ref(`rooms/${roomId}/dailyAnswers/2026-11-08/${ownerUid}`)
    await assertSucceeds(answerRef.set({ name: 'Ahmet', answer: 'Birlikte yürüyüş' }))
    await assertFails(answerRef.set({ name: 'Ahmet', answer: 'Sonradan değiştirildi' }))
  })
})

describe('eşzamanlı veri işlemleri', () => {
  test('iki eşzamanlı mesaj ayrı kayıtlar olarak korunur', async () => {
    await seedRoom()
    const owner = env.authenticatedContext(ownerUid).database()
    const partner = env.authenticatedContext(partnerUid).database()
    await Promise.all([
      owner.ref(`rooms/${roomId}/messages/a`).set({ text: 'Bir', sender: 'Ahmet', senderUid: ownerUid, at: Date.now() }),
      partner.ref(`rooms/${roomId}/messages/b`).set({ text: 'İki', sender: 'Eda', senderUid: partnerUid, at: Date.now() }),
    ])
    const snapshot = await owner.ref(`rooms/${roomId}/messages`).once('value')
    assert.equal(snapshot.numChildren(), 2)
  })

  test('aynı bakım işlemini iki kişi aynı anda yaptığında yalnızca biri uygulanır', async () => {
    await seedRoom()
    const ownerRef = env.authenticatedContext(ownerUid).database().ref(`rooms/${roomId}/pet`)
    const partnerRef = env.authenticatedContext(partnerUid).database().ref(`rooms/${roomId}/pet`)
    const runCare = ref => ref.transaction(current => careTransactionUpdate({ ...pet(), ...(current || {}) }, 'feed', Date.now()))
    const [first, second] = await Promise.all([runCare(ownerRef), runCare(partnerRef)])
    assert.equal([first.committed, second.committed].filter(Boolean).length, 1)
    const finalPet = (await ownerRef.once('value')).val()
    assert.equal(finalPet.hunger, 78)
    assert.ok(finalPet.actions.feed > Date.now())
  })

  test('farklı bakım işlemleri eşzamanlı olduğunda ikisi de korunur', async () => {
    await seedRoom()
    const ownerRef = env.authenticatedContext(ownerUid).database().ref(`rooms/${roomId}/pet`)
    const partnerRef = env.authenticatedContext(partnerUid).database().ref(`rooms/${roomId}/pet`)
    const [feed, play] = await Promise.all([
      ownerRef.transaction(current => careTransactionUpdate({ ...pet(), ...(current || {}) }, 'feed', Date.now())),
      partnerRef.transaction(current => careTransactionUpdate({ ...pet(), ...(current || {}) }, 'play', Date.now())),
    ])
    assert.equal(feed.committed, true)
    assert.equal(play.committed, true)
    const finalPet = (await ownerRef.once('value')).val()
    assert.ok(finalPet.actions.feed)
    assert.ok(finalPet.actions.play)
    assert.equal(finalPet.hunger, 78)
    assert.equal(finalPet.energy, 75)
  })
})
