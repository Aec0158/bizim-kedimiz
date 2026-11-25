// Scoreboard helpers for the solo arcade. They only read the existing
// gameScores shape ({game:{difficulty:{uid:{score,at}}}}) and a small,
// device-local history list; nothing here writes to the shared room.
import {LEVELS} from './arcadeRules.js'
export const validScore=r=>Number.isFinite(r?.score)&&r.score>=0
const bestOf=(scores,game,difficulty,id)=>{const r=scores?.[game]?.[difficulty]?.[id];return validScore(r)?r.score:null}
export function pickPartner(profiles,uid,members){
 const fromMembers=members&&(uid===members.ownerUid?members.partnerUid:members.ownerUid)
 if(fromMembers&&fromMembers!==uid)return fromMembers
 return Object.keys(profiles||{}).find(id=>id!==uid)||null
}
// Everything the top strip and the result card need for one game + difficulty.
export function boardFor({scores={},profiles={},uid,partner,game,difficulty}){
 const name=id=>profiles?.[id]?.name||'Eski üye'
 const records=Object.entries(scores?.[game]?.[difficulty]||{}).filter(([,r])=>validScore(r)).sort((a,b)=>b[1].score-a[1].score)
 const top=records.length?records[0][1].score:null
 const leaders=records.filter(([,r])=>r.score===top).map(([id])=>id)
 const plate=id=>id?{id,name:id===uid?'Sen':name(id),fullName:name(id),score:bestOf(scores,game,difficulty,id),at:scores?.[game]?.[difficulty]?.[id]?.at??null,leader:top!==null&&top>0&&leaders.includes(id)}:null
 return {me:plate(uid),partner:plate(partner),leaders:leaders.map(id=>id===uid?'Sen':name(id)),leaderScore:top}
}
export function recordTable(scores,game,ids){
 return Object.entries(LEVELS).map(([difficulty,[label]])=>{const cells=ids.map(id=>bestOf(scores,game,difficulty,id)),top=Math.max(-1,...cells.filter(v=>v!==null));return {difficulty,label,cells,leader:top>0?cells.map(v=>v===top):cells.map(()=>false)}})
}
// "How am I doing against the partner" in one short Turkish line.
export function rivalLine(mine,partner){
 if(!partner)return ''
 const theirs=partner.score
 if(theirs===null)return `${partner.fullName} bu seviyede henüz oynamadı.`
 if(mine===null)return `${partner.fullName} rekoru ${theirs} · sıra sende!`
 if(mine===theirs)return `${partner.fullName} ile berabersiniz · ${theirs}`
 return mine>theirs?`${partner.fullName} rekoru ${theirs} · ${mine-theirs} puan öndesin!`:`${partner.fullName} rekoru ${theirs} · ${theirs-mine} puan geridesin`
}
// Progress toward the personal best while a round is running.
export function raceFor(current,best){
 if(best===null||best===undefined||best<=0)return {share:current>0?1:0,text:current>0?'İlk rekorun yolda!':'İlk rekorunu kur!',beaten:current>0}
 if(current>best)return {share:1,text:`Rekor geçildi · +${current-best}`,beaten:true}
 if(current===best)return {share:1,text:'Rekora eşitsin!',beaten:false}
 return {share:Math.max(0,current/best),text:`Rekoruna ${best-current} puan`,beaten:false}
}

// Device-local recent results. Kept small; corrupt values are ignored.
const HISTORY_MAX=40
const games=['stack','catch','memory','number']
export const historyKey=(room,uid)=>`bizim-game-history-${room||'yerel'}-${uid||'ben'}`
export function readHistory(storage,key){
 try{const value=JSON.parse(storage.getItem(key));return Array.isArray(value)?value.filter(v=>v&&games.includes(v.game)&&Object.hasOwn(LEVELS,v.difficulty)&&Number.isInteger(v.score)&&v.score>=0&&v.score<=100000&&Number.isFinite(v.at)).slice(-HISTORY_MAX):[]}catch{return []}
}
export function recordHistory(storage,key,entry){
 const list=[...readHistory(storage,key),{game:entry.game,difficulty:entry.difficulty,score:entry.score,won:!!entry.won,at:entry.at}].slice(-HISTORY_MAX)
 try{storage.setItem(key,JSON.stringify(list))}catch{/* Private mode or full storage: history is optional. */}
 return list
}
export const recentFor=(history,game,difficulty,count=8)=>history.filter(v=>v.game===game&&v.difficulty===difficulty).slice(-count)
