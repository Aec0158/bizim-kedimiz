// "Bugün" kartı: günlük döngüyü (kedinin ihtiyaçları, ev bakımı, Pass ödülü, ortak seri,
// günün sorusu, okunmamış notlar) mevcut verilerden türetir ve önceliğe göre sıralar.
// Saf mantık: hiçbir şey yazmaz, yeni Firebase verisi gerektirmez.
import {calculateNeed,careReadyAt} from './domain.js'
import {waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
import {elmasState} from './elmasModel.js'
import {partnerStreak} from './partnerStreak.js'
import {sharedDayKey} from './relationship.js'

export const TODAY_LIMIT=4
// Bir ihtiyaç bu değerin altındaysa satır olarak görünür; ACİL altında en üste çıkar.
export const NEED_LOW=60,NEED_URGENT=30
const CARE_FOR_NEED={hunger:'feed',joy:'pet',energy:'sleep'}
const NEED_COPY={
 hunger:{icon:'feed',label:'Yemek',title:n=>`${n} acıktı`,mild:'Mama zamanı',action:'Besle'},
 joy:{icon:'pet',label:'Mutluluk',title:n=>`${n} sevgi bekliyor`,mild:'Biraz sevgi iyi gelir',action:'Sev'},
 energy:{icon:'sleep',label:'Enerji',title:n=>`${n} yorgun`,mild:'Kısa bir uyku iyi gelir',action:'Uyut'},
}
const answerOf=entry=>typeof entry==='string'?entry:entry?.answer

export function todayItems({data={},now=Date.now(),uid,person,petName='Misket',needs,unread=0,limit=TODAY_LIMIT}={}){
 const items=[],pet=data.pet||{}
 const need=id=>Number.isFinite(needs?.[id])?needs[id]:calculateNeed(pet,id,now)
 const ids=[uid,person].filter(Boolean)
 const members=[data.members?.ownerUid,data.members?.partnerUid].filter(Boolean)
 const partnerId=members.find(id=>!ids.includes(id))
 const partnerName=(partnerId&&data.profiles?.[partnerId]?.name)||'Partnerin'

 // Ortak seri: ben bugün bakım yapmadıysam ilk bakım satırı seriyi de sürdürür.
 const streak=partnerStreak(data,now)
 const me=streak.ready?streak.people.find(p=>ids.includes(p.id)):null
 const streakAtRisk=!!me&&!me.done

 // 1) Kedinin ihtiyaçları (yalnızca şu an yapılabilen bakımlar).
 for(const id of ['hunger','joy','energy']){
  const value=need(id),care=CARE_FOR_NEED[id]
  if(value>=NEED_LOW||careReadyAt(pet,care)>now)continue
  const copy=NEED_COPY[id]
  items.push({id:`care-${care}`,kind:'care',care,icon:copy.icon,title:value<NEED_URGENT?copy.title(petName):copy.mild,detail:`${copy.label} %${value}`,action:copy.action,priority:value<NEED_URGENT?100-value/100:40+(NEED_LOW-value)/3})
 }
 // 2) Ev bakımı (su her İstanbul günü, kum 24 saatte bir).
 if(waterNeedsChanging(data.houseCare?.water,now))items.push({id:'water',kind:'house',care:'water',icon:'water',title:'Su kabını tazele',detail:'Günde bir taze su',action:'Tazele',priority:55})
 if(litterNeedsCleaning(data.houseCare?.litter,now))items.push({id:'litter',kind:'house',care:'litter',icon:'litter',title:'Kum kabını temizle',detail:'Günde bir temizlik',action:'Temizle',priority:50})
 // 3) Okunmamış notlar.
 if(unread>0)items.push({id:'notes',kind:'notes',icon:'notes',title:`${partnerName}${unread>1?` ${unread} not`:' bir not'} bıraktı`,detail:'Okunmamış',action:'Oku',priority:90})
 // 4) Pass günlük ödülü (yalnızca etkin Pass varken; satış yapılmaz).
 const gem=elmasState(data.elmas,{members:data.members,uid:uid||person,now})
 if(gem.canClaim&&gem.reward)items.push({id:'reward',kind:'reward',icon:'reward',title:'Günlük ödülün hazır',detail:`+${gem.reward.coins} Pati Parası${gem.reward.diamonds?` · +${gem.reward.diamonds} Elmas`:''}`,action:'Al',priority:70})
 // 5) Günün sorusu.
 const answers=data.dailyAnswers?.[sharedDayKey(now)]||{}
 const mine=ids.some(id=>answerOf(answers[id]))
 const partnerAnswered=Object.entries(answers).some(([key,entry])=>!ids.includes(key)&&answerOf(entry))
 if(!mine)items.push({id:'question',kind:'question',icon:'question',title:partnerAnswered?`${partnerName} günün sorusunu yanıtladı`:'Günün sorusu seni bekliyor',detail:partnerAnswered?'Sen de yaz, cevaplar açılsın':'İkiniz için',action:'Yanıtla',priority:partnerAnswered?75:45})

 // Seri: bakım satırı varsa ona not düş; yoksa kendi satırı (yapılabilen ilk bakım).
 if(streakAtRisk){
  const care=items.filter(i=>i.kind==='care').sort((a,b)=>b.priority-a.priority)[0]
  if(care){care.detail=`${care.detail} · seriyi sürdürür`;care.priority+=5}
  else{
   const ready=['pet','feed','sleep'].find(id=>careReadyAt(pet,id)<=now)
   if(ready)items.push({id:'streak',kind:'care',care:ready,icon:'streak',title:streak.current?`${streak.current} günlük seriyi sürdür`:'Ortak seriyi başlat',detail:'Bugün bir bakım yap',action:NEED_COPY[{feed:'hunger',pet:'joy',sleep:'energy'}[ready]].action,priority:80})
  }
 }
 return items.sort((a,b)=>b.priority-a.priority).slice(0,limit)
}

const OPEN_KEY='bizim-bugun-open'
export function readTodayOpen(){try{return localStorage.getItem(OPEN_KEY)==='1'}catch{return false}}
export function writeTodayOpen(open){try{localStorage.setItem(OPEN_KEY,open?'1':'0')}catch{}}
