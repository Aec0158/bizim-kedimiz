const trackedActions = ['feed', 'pet', 'play', 'sleep']

export function summarizeCare(events, now = Date.now(), days = 7) {
  const periodDays = days === 30 ? 30 : 7
  const since = now - periodDays * 24 * 60 * 60 * 1000
  const people = new Map()
  const byAction = Object.fromEntries(trackedActions.map(action => [action, 0]))

  const list = Array.isArray(events) ? events : Object.values(events || {})
  for (const event of list) {
    const at = Number(event?.at)
    const actor = typeof event?.actor === 'string' ? event.actor.trim() : ''
    const actorId = typeof event?.actorUid === 'string' && event.actorUid ? event.actorUid : actor
    if (!actor || !trackedActions.includes(event?.action) || !Number.isFinite(at) || at < since || at > now) continue

    const row = people.get(actorId) || { id: actorId, name: actor, total: 0, feed: 0, pet: 0, play: 0, sleep: 0 }
    row.total += 1
    row[event.action] += 1
    byAction[event.action] += 1
    people.set(actorId, row)
  }

  const byPerson = [...people.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'tr'))
  const total = byPerson.reduce((sum, person) => sum + person.total, 0)
  const topCount = byPerson[0]?.total || 0
  const leaders = topCount ? byPerson.filter(person => person.total === topCount).map(person => person.name) : []
  return { days: periodDays, since, total, byAction, byPerson, leaders }
}
