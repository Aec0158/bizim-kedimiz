export const ACTIONS=['pet','play','feed','sleep']
export function careEvents(log,now=Date.now()){
 return [...new Map(Object.values(log||{}).filter(e=>e&&ACTIONS.includes(e.action)&&Number.isFinite(e.at)&&e.at>0&&e.at<=now).map(e=>[String(e.id??`${e.actorUid||e.actor}:${e.at}:${e.action}`),e])).values()].sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)))
}
export function personalityFor(log,now=Date.now()){
 const events=careEvents(log,now),counts=Object.fromEntries(ACTIONS.map(a=>[a,events.filter(e=>e.action===a).length])),limit=n=>Math.round(Math.max(20,Math.min(80,n))*10)/10
 const traits={affection:limit(50+counts.pet*.7+counts.feed*.15),playfulness:limit(50+counts.play*.8),curiosity:limit(50+counts.play*.25+counts.feed*.1),independence:limit(50+counts.sleep*.35),sociability:limit(50+counts.pet*.3+counts.play*.2),activity:limit(50+counts.play*.35-counts.sleep*.2)}
 const favorite=events.length?ACTIONS.reduce((best,a)=>counts[a]>counts[best]?a:best,'pet'):null
 return {...traits,favorite,samples:events.length,contributors:new Set(events.map(e=>e.actorUid).filter(Boolean)).size}
}
