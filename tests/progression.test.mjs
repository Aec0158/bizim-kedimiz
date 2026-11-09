import test from 'node:test'
import assert from 'node:assert/strict'
import { progressFor, elapsedLabel } from '../src/progression.js'
import { careForPet } from '../src/domain.js'
test('shared quest rewards once and duplicates do not add XP', () => {
  const now = Date.UTC(2026, 10, 9, 12)
  const events = [1,2,3].map(id => ({ id: String(id), at: now, actorUid: id === 3 ? 'b' : 'a' }))
  assert.equal(progressFor([...events, events[0]], now).xp, 60)
  assert.equal(progressFor(events.map(e => ({...e, actorUid: 'a'})), now).complete, false)
  assert.equal(progressFor(events, now + 86400000).care, 0)
  assert.equal(progressFor(events, now + 86400000).xp, 60)
})
test('sleep restores energy while play restores joy', () => {
  const pet = { energy: 30, joy: 20, hunger: 50, updatedAt: 1000 }
  const rested = careForPet(pet, 'sleep', 1000)
  assert.equal(rested.energy, 55)
  assert.equal(careForPet(rested, 'sleep', 1001), null)
  assert.equal(careForPet(pet, 'play', 1000).joy, 35)
})
test('activity uses actual elapsed time', () => {
  assert.equal(elapsedLabel(0, 120000), '2 dk önce')
  assert.equal(elapsedLabel(0, 86400000), '1 gün önce')
})
