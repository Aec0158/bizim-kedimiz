export function removePersonalData(room, uid, deletePersonal = false) {
 if (!room?.members) return room
 if (room.members.ownerUid === uid) return null
 const next = structuredClone(room)
 if(next.members.partnerUid === uid) delete next.members.partnerUid
 for(const field of ['profiles','presence','mood','answerTimes','messageTimes']) if(next[field]) delete next[field][uid]
 for(const day of Object.values(next.dailyAnswers || {})) delete day[uid]
 if(next.joinRequests?.pending?.uid===uid) delete next.joinRequests.pending
 if(deletePersonal) {
  if(next.avatars) delete next.avatars[uid]
  for(const layout of Object.values(next.roomLayouts || {})) if(layout.uid===uid) delete layout.uid
  if(next.interior?.uid===uid) delete next.interior.uid
  for(const entry of Object.values(next.houseCare || {})) if(entry.uid===uid) delete entry.uid
  for(const game of Object.values(next.gameScores || {})) for(const level of Object.values(game)) delete level[uid]
  for(const field of ['messages','memories']) for(const [key,item] of Object.entries(next[field] || {})) if(item?.senderUid===uid || item?.uid===uid) delete next[field][key]
  for(const slots of Object.values(next.gifts || {})) for(const [key,gift] of Object.entries(slots)) if(gift.sender===uid || gift.recipient===uid) delete slots[key]
  // Keep validated, non-identifying care counts so the partner's progression survives.
  for(const event of Object.values(next.careLog || {})) if(event?.actorUid===uid){event.actor='Eski üye';delete event.actorUid}
  if(next.activity?.actorUid===uid) delete next.activity
  if(next.pet?.lastActor===uid) delete next.pet.lastActor
 }
 return next
}
export function needsReminder(pet, now) { return !!pet && now-(pet.updatedAt||0)<7*86400000 && Math.max(0,(pet.hunger??70)-(now-pet.updatedAt)/3600000*4)<30 }
