export const careActions = [
  { id: 'sleep', label: 'Dinlendir', detail: 'Sıcacık yatağında kısa bir mola', cooldown: 3600000, prop: 'energy', amount: 25 },
  { id: 'feed', label: 'Besle', detail: 'Her 15 dakikada bir mama zamanı', cooldown: 900000, prop: 'hunger', amount: 18 },
  { id: 'pet', label: 'Okşa', detail: 'Biraz sevgi iyi gelir', cooldown: 1800000, prop: 'joy', amount: 16 },
  { id: 'play', label: 'Oyna', detail: 'Birlikte enerji atın', cooldown: 2700000, prop: 'joy', amount: 15 },
]

const roomAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const decayPerHour = { hunger: 4, joy: 2, energy: 3 }

export function normalizeRoomCode(value) {
  const candidate = (value || '').toUpperCase()
  return /^[A-Z0-9]{6,10}$/.test(candidate) ? candidate : ''
}

export function generateRoomCode() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, byte => roomAlphabet[byte % roomAlphabet.length]).join('')
}

export function calculateNeed(pet, need, now) {
  const value = pet?.[need] ?? 70
  const updatedAt = pet?.updatedAt ?? now
  return Math.max(0, Math.round(value - Math.max(0, now - updatedAt) / 3600000 * decayPerHour[need]))
}

// Existing saves used a one-hour deadline. The cadence marker makes migration
// unambiguous without changing the actual feeding time or need decay.
export function careReadyAt(pet, actionId) {
 const deadline=pet?.actions?.[actionId]||0
 return actionId==='feed'&&deadline&&pet.feedCooldownMs!==900000?Math.max(0,deadline-2700000):deadline
}
export function careForPet(pet, actionId, now) {
  const action = careActions.find(item => item.id === actionId)
  if (!action || careReadyAt(pet,action.id) > now) return null
  const nextPet = {
    ...pet,
    careCount: (pet.careCount || 0) + 1,
    hunger: calculateNeed(pet, 'hunger', now),
    joy: calculateNeed(pet, 'joy', now),
    energy: calculateNeed(pet, 'energy', now),
    updatedAt: now,
    actions: { ...pet.actions, [action.id]: now + action.cooldown },
  }
  if(action.id==='feed')nextPet.feedCooldownMs=900000
  nextPet[action.prop] = Math.min(100, nextPet[action.prop] + action.amount)
  return nextPet
}

export function careTransactionUpdate(pet, actionId, now) {
  return careForPet(pet, actionId, now) || undefined
}
