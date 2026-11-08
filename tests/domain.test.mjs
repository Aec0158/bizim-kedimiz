import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateNeed, careActions, careForPet, careTransactionUpdate, generateRoomCode, normalizeRoomCode } from '../src/domain.js'
import { summarizeCare } from '../src/analytics.js'
import { dailyQuestionFor, dailyQuestions, formatQuestionDate, sharedDayKey } from '../src/relationship.js'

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

test('a cooldown aborts a Firebase transaction instead of deleting the pet', () => {
  const pet = { hunger: 95, joy: 50, energy: 50, actions: {}, updatedAt: 1000 }
  const fed = careTransactionUpdate(pet, 'feed', 1000)
  assert.equal(careTransactionUpdate(fed, 'feed', 1001), undefined)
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

test('care analysis compares people and action types inside weekly or monthly windows', () => {
  const now = 40 * 24 * 60 * 60 * 1000
  const day = 24 * 60 * 60 * 1000
  const events = [
    { actor: 'Eda', action: 'feed', at: now - day },
    { actor: 'Eda', action: 'play', at: now - 2 * day },
    { actor: 'Ahmet', action: 'pet', at: now - 3 * day },
    { actor: 'Ahmet', action: 'feed', at: now - 10 * day },
    { actor: 'Eda', action: 'play', at: now - 31 * day },
    { actor: 'Eda', action: 'hug', at: now - day },
  ]

  const week = summarizeCare(events, now, 7)
  assert.equal(week.total, 3)
  assert.deepEqual(week.leaders, ['Eda'])
  assert.equal(week.byAction.feed, 1)
  assert.equal(week.byPerson.find(person => person.name === 'Ahmet').pet, 1)

  const month = summarizeCare(events, now, 30)
  assert.equal(month.total, 4)
  assert.deepEqual(month.leaders, ['Ahmet', 'Eda'])
  assert.equal(month.byPerson.find(person => person.name === 'Ahmet').feed, 1)
})

test('daily couple question stays identical for both partners on the same date', () => {
  const first = dailyQuestionFor('2026-11-08')
  assert.equal(first, dailyQuestionFor('2026-11-08'))
  assert.ok(dailyQuestions.includes(first))
  assert.notEqual(first, dailyQuestionFor('2026-11-09'))
})

test('shared daily question switches at the Istanbul day boundary and formats that same date', () => {
  const beforeMidnight = Date.UTC(2026, 10, 7, 20, 59)
  const afterMidnight = Date.UTC(2026, 10, 7, 21, 0)
  assert.equal(sharedDayKey(beforeMidnight), '2026-11-07')
  assert.equal(sharedDayKey(afterMidnight), '2026-11-08')
  assert.match(formatQuestionDate('2026-11-08'), /8 Kasım/)
})
