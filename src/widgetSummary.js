import {calculateNeed,careReadyAt} from './domain.js'
import {partnerStreak} from './partnerStreak.js'
import {catDisplayName,selectedCat} from './catModel.js'
// Explicitly allowlisted display data; no credentials, room code, account IDs or messages.
export function widgetSummary(data,now){
 const streak=partnerStreak(data,now),catId=selectedCat(data.pet)
 return {catId,name:catDisplayName(catId,{pet:data.pet,catNames:data.catNames}),hunger:calculateNeed(data.pet,'hunger',now),joy:calculateNeed(data.pet,'joy',now),energy:calculateNeed(data.pet,'energy',now),streak:streak.current,streakStatus:!streak.ready?'Partnerinle seriye başlayın':streak.complete?'Bugünkü ortak bakım tamam':'Bugün '+streak.people.filter(p=>p.done).length+'/2 kişi bakım yaptı',observedAt:now,feedReadyAt:careReadyAt(data.pet,'feed')}
}
