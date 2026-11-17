import {sharedDayKey} from './relationship.js'
export const GIFT_KINDS={flower:'Bir demet çiçek',tea:'Sıcacık bir çay',star:'Bir avuç yıldız',hug:'Kocaman bir sarılma'}
// Mağazadan satın alınan hediyeler: gönderirken shop/stock içinden bir adet düşülür.
export const SHOP_GIFT_KINDS={giftLetter:'Mühürlü bir mektup',giftRose:'Kırmızı bir gül',giftBalloon:'Kalpli bir balon',giftChocolate:'Bir kutu çikolata'}
export const ALL_GIFT_KINDS={...GIFT_KINDS,...SHOP_GIFT_KINDS}
const ACTIONS=['pet','play','feed','sleep']
export function careEvents(log,now=Date.now()){
 return [...new Map(Object.values(log||{}).filter(e=>e&&ACTIONS.includes(e.action)&&Number.isFinite(e.at)&&e.at>0&&e.at<=now).map(e=>[String(e.id??`${e.actorUid||e.actor}:${e.at}:${e.action}`),e])).values()].sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)))
}
export function personalityFor(log,now=Date.now()){
 const events=careEvents(log,now),counts=Object.fromEntries(ACTIONS.map(a=>[a,events.filter(e=>e.action===a).length])),limit=n=>Math.round(Math.max(20,Math.min(80,n))*10)/10
 const traits={affection:limit(50+counts.pet*.7+counts.feed*.15),playfulness:limit(50+counts.play*.8),curiosity:limit(50+counts.play*.25+counts.feed*.1),independence:limit(50+counts.sleep*.35),sociability:limit(50+counts.pet*.3+counts.play*.2),activity:limit(50+counts.play*.35-counts.sleep*.2)}
 const favorite=events.length?ACTIONS.reduce((best,a)=>counts[a]>counts[best]?a:best,'pet'):null
 return {...traits,favorite,samples:events.length,contributors:new Set(events.map(e=>e.actorUid).filter(Boolean)).size}
}
export function sharedMilestones(log,now=Date.now()){
 const events=careEvents(log,now),result=[]
 if(events[0])result.push({id:'first-care',at:events[0].at,title:'İlk minik bakımımız'})
 for(const count of [10,30,100])if(events[count-1])result.push({id:`care-${count}`,at:events[count-1].at,title:`Birlikte ${count} bakım`})
 const people=new Set(),actionsSeen=new Set(),days=new Map();let shared=false,variety=false
 for(const e of events){actionsSeen.add(e.action);if(e.actorUid)people.add(e.actorUid);const day=sharedDayKey(e.at),list=days.get(day)||[];list.push(e);days.set(day,list)
  if(!shared&&list.length>=3&&new Set(list.map(v=>v.actorUid).filter(Boolean)).size>=2){shared=true;result.push({id:'first-team-day',at:e.at,title:'İlk ortak bakım görevimiz'})}
  if(!variety&&people.size>=2&&actionsSeen.size===4){variety=true;result.push({id:'care-variety',at:e.at,title:'Dört bakım, iki dost'})}
 }
 return result.sort((a,b)=>b.at-a.at)
}
export function cooperationFor(log,now=Date.now()){
 const events=careEvents(log,now),today=events.filter(e=>sharedDayKey(e.at)===sharedDayKey(now)),people=new Set(today.map(e=>e.actorUid).filter(Boolean)),actions=new Set(today.map(e=>e.action))
 return {people:people.size,actions:actions.size,done:people.size>=2&&actions.size>=2}
}
// One keepsake per sender per Istanbul day; fourteen reusable slots bound storage.
export function giftPeriod(now){return Math.floor((now+10800000)/86400000)}
export function giftSlot(now){return String(giftPeriod(now)%14)}
export function prepareGift({uid,recipient,kind,note='',now},old){
 if(typeof uid!=='string'||!uid||uid.length>128||typeof recipient!=='string'||!recipient||recipient.length>128||uid===recipient||!Object.hasOwn(ALL_GIFT_KINDS,kind)||!Number.isFinite(now)||now<=0||typeof note!=='string'||note.trim().length>160)throw new Error('Hediye bilgilerini kontrol et.')
 if(old&&!old.openedAt&&old.day<giftPeriod(now))throw new Error('Önceki sürprizin henüz açılmadı. Partnerin açınca yeniden gönderebilirsin.')
 const day=giftPeriod(now);if(old?.day>=day)throw new Error('Bugünün sürprizini zaten gönderdin. Yarın yeniden gönderebilirsin.')
 return {sender:uid,recipient,kind,note:note.trim(),day,at:now}
}

export function giftList(value){
 return Object.entries(value||{}).filter(([lane])=>['owner','partner'].includes(lane)).flatMap(([lane,slots])=>Object.values(slots||{}).filter(g=>g&&typeof g.sender==='string'&&typeof g.recipient==='string'&&Object.hasOwn(ALL_GIFT_KINDS,g.kind)&&Number.isInteger(g.day)&&Number.isFinite(g.at)).map(g=>({...g,note:typeof g.note==='string'?g.note:'',lane}))).sort((a,b)=>b.at-a.at)
}
export function unreadGifts(value,uid){return giftList(value).filter(g=>g.recipient===uid&&g.sender!==uid&&!g.openedAt)}
