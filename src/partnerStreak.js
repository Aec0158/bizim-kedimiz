const DAY=86400000,OFFSET=10800000
export const streakDay=at=>Math.floor((at+OFFSET)/DAY)
// Derived from confirmed care events. Repeated actions never count as extra days.
export function partnerStreak(data={},now=Date.now()){
 const today=streakDay(now),members=[data.members?.ownerUid,data.members?.partnerUid].filter(Boolean),ready=members.length===2&&members[0]!==members[1]
 const days=new Map(),seen=new Set()
 for(const event of Object.values(data.careLog||{})){
  if(!event||!Number.isFinite(event.at)||event.at>now||!['feed','pet','sleep','play'].includes(event.action))continue
  const actor=event.actorUid||event.actor
  if(!members.includes(actor))continue
  const key=event.id||`${actor}:${event.action}:${event.at}`
  if(seen.has(key))continue;seen.add(key)
  const day=streakDay(event.at)
  if(!days.has(day))days.set(day,new Set())
  days.get(day).add(actor)
 }
 const complete=day=>ready&&members.every(id=>days.get(day)?.has(id))
 let best=0,run=0,previous=-Infinity
 for(const day of [...days.keys()].sort((a,b)=>a-b)){
  if(complete(day)){run=day===previous+1?run+1:1;best=Math.max(best,run);previous=day}
 }
 let current=0,cursor=complete(today)?today:today-1
 while(complete(cursor)){current++;cursor--}
 const people=members.map(id=>({id,name:data.profiles?.[id]?.name||'Partnerin',done:!!days.get(today)?.has(id)}))
 return {current,best,ready,complete:complete(today),today,people,week:Array.from({length:7},(_,i)=>{const day=today-6+i;return {day,at:day*DAY-OFFSET,complete:complete(day),count:days.get(day)?.size||0}})}
}
