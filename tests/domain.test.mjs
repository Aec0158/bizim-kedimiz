import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateNeed, careActions, careForPet, generateRoomCode, normalizeRoomCode } from '../src/domain.js'

test('room codes are 10 safe characters and invalid invite input is rejected', () => {
  const code = generateRoomCode()
  assert.match(code, /^[A-Z0-9]{10}$/)
  assert.equal(normalizeRoomCode(code.toLowerCase()), code)
  assert.equal(normalizeRoomCode('ABC/123'), '')
})

test('needs decay at the configured hourly rates and never go below zero', () => {
  const pet = { hunger: 80, joy: 60, energy: 90, updatedAt: 10_000 }
  assert.equal(calculateNeed(pet, 'hunger', 10_000 + 3_600_000), 76)
  assert.equal(calculateNeed(pet, 'joy', 10_000 + 3_600_000), 58)
  assert.equal(calculateNeed({ hunger: 1, updatedAt: 0 }, 'hunger', 9_000_000), 0)
})

test('each care action applies one cooldown and a capped stat boost', () => {
  const pet = { hunger: 95, joy: 50, energy: 50, actions: {}, updatedAt: 1000 }
  const fed = careForPet(pet, 'feed', 1000)
  assert.equal(fed.hunger, 100)
  assert.equal(fed.actions.feed, 1000 + 3_600_000)
  assert.equal(careForPet(fed, 'feed', 1001), null)
  assert.equal(careForPet(fed, 'feed', 1000 + 3_600_000).hunger, 100)
  assert.equal(careActions.find(action => action.id === 'pet').cooldown, 1_800_000)
  assert.equal(careActions.find(action => action.id === 'play').cooldown, 2_700_000)
})

test('all pet needs decay before an action resets their shared timestamp', () => {
  const now = 4_000_000
  const pet = { hunger: 80, joy: 80, energy: 80, actions: {}, updatedAt: 400_000 }
  const fed = careForPet(pet, 'feed', now)
  assert.equal(fed.hunger, 94)
  assert.equal(fed.joy, 78)
  assert.equal(fed.energy, 77)
  assert.equal(fed.updatedAt, now)
})
