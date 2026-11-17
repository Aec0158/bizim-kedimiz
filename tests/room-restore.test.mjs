import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rememberUserRoom, resolveRoomRestore } from '../src/roomRestore.js'

function fixture(seed) {
  const data = structuredClone(seed), writes = []
  const get = path => path.split('/').reduce((value, key) => value?.[key], data)
  const database = {
    ref: (_db, path) => ({ path }),
    get: async reference => ({ val: () => get(reference.path) }),
    set: async (reference, value) => {
      const keys = reference.path.split('/'), key = keys.pop()
      const parent = keys.reduce((value, part) => value[part] ||= {}, data)
      parent[key] = value
      writes.push([reference.path, value])
    },
  }
  return { database, data, writes }
}

const user = { uid: 'member-user', email: 'member@example.com' }
const room = (ownerUid, partnerUid) => ({ members: { ownerUid, ...(partnerUid ? { partnerUid } : {}) }, profiles: { [ownerUid]: { name: 'Ahmet' }, ...(partnerUid ? { [partnerUid]: { name: 'Eda' } } : {}) } })

test('registered owner room and profile are restored without local storage', async () => {
  const { database, writes } = fixture({ userRooms: { [user.uid]: 'TESTROOM01' }, rooms: { TESTROOM01: room(user.uid) } })
  assert.deepEqual(await resolveRoomRestore(database, {}, user), { room: 'TESTROOM01', person: 'Ahmet' })
  assert.deepEqual(writes, [])
})

test('registered partner room is accepted but another users room is not', async () => {
  const partnerFixture = fixture({ userRooms: { [user.uid]: 'TESTROOM01' }, rooms: { TESTROOM01: room('owner-user', user.uid) } })
  assert.deepEqual(await resolveRoomRestore(partnerFixture.database, {}, user), { room: 'TESTROOM01', person: 'Eda' })
  const outsiderFixture = fixture({ userRooms: { [user.uid]: 'TESTROOM01' }, rooms: { TESTROOM01: room('owner-user', 'partner-user') } })
  assert.equal(await resolveRoomRestore(outsiderFixture.database, {}, user), null)
})

test('legacy membership backfills a missing registry once', async () => {
  const { database, writes } = fixture({ rooms: { TESTROOM01: room('owner-user', user.uid) } })
  assert.deepEqual(await resolveRoomRestore(database, {}, user, 'TESTROOM01'), { room: 'TESTROOM01', person: 'Eda' })
  await rememberUserRoom(database, {}, 'TESTROOM01', user.uid)
  await rememberUserRoom(database, {}, 'TESTROOM01', user.uid)
  assert.deepEqual(writes, [[`userRooms/${user.uid}`, 'TESTROOM01']])
})

test('an inaccessible saved room falls back to the registry except for a new invitation', async () => {
  const seed = { userRooms: { [user.uid]: 'TESTROOM01' }, rooms: { TESTROOM01: room(user.uid), OTHERROOM1: room('owner-user') } }
  const { database } = fixture(seed)
  assert.deepEqual(await resolveRoomRestore(database, {}, user, 'OTHERROOM1'), { room: 'TESTROOM01', person: 'Ahmet' })
  assert.equal(await resolveRoomRestore(database, {}, user, 'OTHERROOM1', false), null)
})
