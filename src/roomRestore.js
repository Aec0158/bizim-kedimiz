import { normalizeRoomCode } from './domain.js'

const roomCode = value => normalizeRoomCode(typeof value === 'string' ? value : '')
const isMember = (members, uid) => members?.ownerUid === uid || members?.partnerUid === uid
const isPermissionError = error => String(error?.code || error?.message || '').toLowerCase().includes('permission_denied')

async function hasRoomMembership(database, db, room, uid) {
  try {
    const snapshot = await database.get(database.ref(db, `rooms/${room}/members`))
    return isMember(snapshot.val(), uid)
  } catch (error) {
    if (isPermissionError(error)) return false
    throw error
  }
}

async function restoredRoom(database, db, user, room) {
  const snapshot = await database.get(database.ref(db, `rooms/${room}/profiles/${user.uid}/name`))
  const profileName = typeof snapshot.val() === 'string' ? snapshot.val() : ''
  const fallbackName = user.displayName || user.email?.split('@')[0] || 'Sen'
  return { room, person: (profileName || fallbackName).trim().slice(0, 24) || 'Sen' }
}

export async function rememberUserRoom(database, db, roomId, uid) {
  const room = roomCode(roomId)
  if (!room || !uid) return
  const target = database.ref(db, `userRooms/${uid}`)
  const current = await database.get(target)
  if (current.val() !== room) await database.set(target, room)
}

export async function resolveRoomRestore(database, db, user, currentRoom = '', allowRegistryFallback = true) {
  if (!user?.uid) return null
  const current = roomCode(currentRoom)
  if (current && await hasRoomMembership(database, db, current, user.uid)) {
    return restoredRoom(database, db, user, current)
  }
  if (!allowRegistryFallback) return null

  const registry = await database.get(database.ref(db, `userRooms/${user.uid}`))
  const registered = roomCode(registry.val())
  if (!registered || registered === current) return null
  if (!await hasRoomMembership(database, db, registered, user.uid)) return null
  return restoredRoom(database, db, user, registered)
}
