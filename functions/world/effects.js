import { careForPet } from '../shared/domain.js'
import { litterNeedsCleaning, waterNeedsChanging } from '../shared/houseCare.js'
import { consumePatch } from '../shared/pantryCare.js'

const done = {
  feed:'Mama kabı hazır.',
  pet:"Misket'i sevdin.",
  water:'Su kabı tazelendi.',
  litter:'Kum kabı temizlendi.',
}

function applyPantry(room,patch) {
  for (const [path,value] of Object.entries(patch)) {
    const keys=path.split('/')
    const leaf=keys.pop()
    let node=room
    for (const key of keys) node=node[key]??={}
    node[leaf]=value
  }
}

// A receipt, the care count, the activity, and the pantry portion are all
// committed in the same room transaction. Retried world commands are safe.
export function careEffect(room,event) {
  const {id,uid,kind,at}=event
  if (!room?.members || ![room.members.ownerUid,room.members.partnerUid].includes(uid)) return null
  const prior=room.lifeCareReceipts?.[uid]
  if (prior?.id===id || prior?.at>=at) return room
  const next=structuredClone(room)
  let message=done[kind]
  let pet
  if (kind==='feed'||kind==='pet') {
    pet=careForPet(room.pet,kind,at)
    if (!pet) message='Bu bakımı az önce yaptınız.'
  }
  const needed=kind==='water'?waterNeedsChanging(room.houseCare?.water,at):
    kind==='litter'?litterNeedsCleaning(room.houseCare?.litter,at):kind==='feed'&&!!pet
  if (['water','litter'].includes(kind) && !needed) message=kind==='water'?'Su zaten taze.':'Kum zaten temiz.'
  if (needed) {
    try {
      if (!room.pantry?.starterGranted) throw new Error('Kiler hazırlanıyor.')
      applyPantry(next,consumePatch(room.pantry,kind==='feed'?'food':kind,{at}))
    } catch (error) {
      message=error.message
      pet=null
    }
  }
  if (message===done[kind]) {
    if (pet) {
      next.pet={...pet,lastActor:uid}
      const actor=room.profiles?.[uid]?.name||'Evdeki dostu'
      next.careLog??={}
      const careId=String(pet.careCount)
      next.careLog[careId]={id:careId,actorUid:uid,actor,action:kind,at}
      next.activity={text:`${actor} kediyi ${kind==='feed'?'besledi':'okşadı'}!`,actorUid:uid,at}
    } else {
      next.houseCare??={}
      next.houseCare[kind]={at,uid}
    }
  }
  next.lifeCareReceipts??={}
  next.lifeCareReceipts[uid]={id,at,message}
  return next
}
