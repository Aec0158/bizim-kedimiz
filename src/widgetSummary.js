import {calculateNeed,careReadyAt} from './domain.js'
import {partnerStreak} from './partnerStreak.js'
import {catDisplayName,selectedCat} from './catModel.js'
const DAY=86400000,OFFSET=10800000
const lastAction=(log,actions)=>Object.values(log||{}).reduce((last,e)=>e&&Number.isFinite(e.at)&&(!actions||actions.includes(e.action))?Math.max(last,e.at):last,0)
// Explicitly allowlisted display data; no credentials, room code, account IDs or messages.
// Values keep the game's own semantics (hunger = fullness, energy = rest); the widget converts them.
export function widgetSummary(data,now,restUntil=0){
 const streak=partnerStreak(data,now),catId=selectedCat(data.pet)
 const peopleDone=streak.people.filter(person=>person.done).length
 // Length of the run that ended, shown only in the broken-streak details.
 const previousStreak=streak.ready&&streak.current===0&&streak.best>0?partnerStreak(data,(streak.today-1)*DAY-OFFSET-1).current:0
 return {catId,name:catDisplayName(catId,{pet:data.pet,catNames:data.catNames}),hunger:calculateNeed(data.pet,'hunger',now),joy:calculateNeed(data.pet,'joy',now),energy:calculateNeed(data.pet,'energy',now),streak:streak.current,streakStatus:!streak.ready?'Partnerinle seriye başlayın':streak.complete?'Bugünkü ortak bakım tamam':'Bugün '+peopleDone+'/2 kişi bakım yaptı',observedAt:now,feedReadyAt:careReadyAt(data.pet,'feed'),
  streakBest:streak.best,streakReady:streak.ready,streakDone:streak.complete,streakDay:streak.today,streakPrevious:previousStreak,streakPeopleDone:peopleDone,streakWeek:streak.week.map(day=>day.count),
  restUntil:restUntil>0?restUntil:0,lastFedAt:lastAction(data.careLog,['feed']),lastRestAt:lastAction(data.careLog,['sleep']),lastCareAt:lastAction(data.careLog)}
}
