import { sharedDayKey } from './relationship.js'
export function progressFor(events, now) {
  const unique = [...new Map((Array.isArray(events) ? events : Object.values(events || {})).filter(e => e && Number.isFinite(e.at) && e.at <= now).map(e => [e.id || `${e.actorUid || e.actor}-${e.at}-${e.action}`, e])).values()]
  const days = new Map()
  for (const e of unique) { const day = sharedDayKey(e.at); days.set(day, [...(days.get(day) || []), e]) }
  const complete = list => list.length >= 3 && new Set(list.map(e => e.actorUid || e.actor)).size >= 2
  const xp = unique.length * 10 + [...days.values()].filter(complete).length * 30
  const today = days.get(sharedDayKey(now)) || []
  return { xp, level: Math.floor(xp / 100) + 1, remainder: xp % 100, care: Math.min(3, today.length), partners: Math.min(2, new Set(today.map(e => e.actorUid || e.actor)).size), complete: complete(today) }
}
export function elapsedLabel(at, now) {
  if (!Number.isFinite(at)) return ''
  const minutes = Math.max(0, Math.floor((now - at) / 60000))
  return minutes < 1 ? 'az önce' : minutes < 60 ? `${minutes} dk önce` : minutes < 1440 ? `${Math.floor(minutes / 60)} saat önce` : `${Math.floor(minutes / 1440)} gün önce`
}
