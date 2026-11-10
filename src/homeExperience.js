import {sharedDayKey} from './relationship.js'
import {defaultRoomLayout,defaultLook,newPlacement} from './roomCatalog.js'
export const COLLECTIONS=[
 {id:'cozy',title:'Sıcak Keten',icon:'🧺',stars:0,wall:'#f6efdb',floor:'oak',floorColor:'#c69569',background:'#df7c83',fabric:'#ed9ba4',plant:'#b2d970'},
 {id:'sage',title:'Botanik Ev',icon:'🌿',stars:30,wall:'#e1edc9',floor:'oak',floorColor:'#c69569',background:'#7d9d92',fabric:'#7d9d92',plant:'#b2d970'},
 {id:'prince',title:'B-612 Gecesi',icon:'🪐',stars:80,wall:'#a9c8db',floor:'walnut',floorColor:'#76523e',background:'#343c4c',fabric:'#edc76c',plant:'#7d9d92'},
 {id:'gallery',title:'Klasik Galeri',icon:'🖼️',stars:140,wall:'#f0eadc',floor:'walnut',floorColor:'#76523e',background:'#76523e',fabric:'#b79bc9',plant:'#7d9d92'},
 {id:'autumn',title:'Sonbahar Akşamı',icon:'🍂',stars:220,wall:'#f5dbb8',floor:'walnut',floorColor:'#76523e',background:'#cb7c6e',fabric:'#cb7c6e',plant:'#edc76c'},
 {id:'winter',title:'Kış Masalı',icon:'❄️',stars:320,wall:'#f0eadc',floor:'stone',floorColor:'#a9c8db',background:'#a9c8db',fabric:'#a9c8db',plant:'#7d9d92'},
]
const values=v=>Array.isArray(v)?v:Object.values(v||{})
export function rewardsFor(data,now){
 const unique=[...new Map(values(data.careLog).filter(e=>e&&Number.isFinite(e.at)&&e.at<=now).map(e=>[e.id||`${e.actorUid||e.actor}:${e.at}:${e.action}`,e])).values()]
 const days=new Map();for(const e of unique){const day=sharedDayKey(e.at);if(!days.has(day))days.set(day,[]);days.get(day).push(e)}
 const complete=list=>list.length>=3&&new Set(list.map(e=>e.actorUid||e.actor).filter(Boolean)).size>=2
 const careStars=unique.length*5,teamStars=[...days.values()].filter(complete).length*20
 let gameStars=0,pairedGames=0;const members=new Set(Object.values(data.members||{}).filter(Boolean))
 for(const levels of Object.values(data.gameScores||{})){const people=new Set();for(const scores of Object.values(levels||{}))for(const [uid,r] of Object.entries(scores||{})){if(members.size&&!members.has(uid))continue;if(Number.isFinite(r?.score)&&r.score>0){gameStars+=Math.min(100,Math.floor(r.score/20));people.add(uid)}}if(people.size>=2)pairedGames++}
 const today=days.get(sharedDayKey(now))||[],recent=unique.filter(e=>e.at>=now-7*86400000),weekDays=new Set(recent.map(e=>sharedDayKey(e.at))).size
 const waterFresh=sharedDayKey(data.houseCare?.water?.at||0)===sharedDayKey(now),litterFresh=!!data.houseCare?.litter?.at&&now-data.houseCare.litter.at<86400000
 const stars=careStars+teamStars+gameStars
 return {stars,careStars,teamStars,gameStars,pairedGames,weekDays,today:today.length,partners:new Set(today.map(e=>e.actorUid||e.actor).filter(Boolean)).size,complete:complete(today),waterFresh,litterFresh,next:COLLECTIONS.find(c=>c.stars>stars),quests:[
 {id:'care',title:'İki el, bir pati',detail:'Bugün ikiniz de katılın ve toplam 3 bakım yapın.',value:Math.min(3,today.length),max:3,done:complete(today),reward:'+20 yıldız · +30 deneyim'},
 {id:'home',title:'Tertemiz ev',detail:'Mutfaktaki suyu tazeleyin ve kum kabını temiz tutun.',value:Number(waterFresh)+Number(litterFresh),max:2,done:waterFresh&&litterFresh,reward:'Bakım durumunu evde takip edin'},
 {id:'arcade',title:'Birlikte oyun turu',detail:'Aynı oyunda ikinizin de en az bir skoru olsun. Dört oyunu tamamlayın.',value:pairedGames,max:4,done:pairedGames>=4,reward:'Oyun rekorları yıldız kazandırır'},
 {id:'week',title:'Haftalık pati rutini',detail:'Son 7 günde 5 farklı gün bakım yapın.',value:Math.min(5,weekDays),max:5,done:weekDays>=5,reward:'Rutin rozeti'},
 ]}
}
export function collectionLayout(room,collection){const c=COLLECTIONS.find(v=>v.id===collection)||COLLECTIONS[0],items=defaultRoomLayout(room);for(const v of Object.values(items)){if(['sofa','chair','bed','rug','cushion','lamp'].includes(v.product))v.color=c.fabric;if(['plant','palm','cactus'].includes(v.product))v.color=c.plant;if(v.product==='painting'){v.color=c.floorColor;if(c.id==='gallery'){v.art={home:'classic-wave',sleep:'classic-pearl',feed:'classic-mona',bath:'classic-wave'}[room];if(['classic-pearl','classic-mona'].includes(v.art))v.y=Math.min(v.y,3.2)}if(c.id==='prince')v.art=`prince-${{home:'journey',sleep:'comet',feed:'garden',bath:'baobab'}[room]}`}}for(const product of ({cozy:['basket','pouf'],sage:['bench','basket'],prince:['starLamp','scratchingPost'],gallery:['bench','tv'],autumn:['pouf','basket'],winter:['starLamp','basket']}[c.id]||[])){try{const next=newPlacement(product,items,room,undefined,{color:c.fabric});items[next.id]=next.value}catch{}}return {items,look:{...defaultLook(room),wallpaper:({cozy:'panels',sage:'dots',prince:'stars',gallery:'plain',autumn:'bricks',winter:'stars'})[c.id],wall:c.wall,floor:c.floor,floorColor:c.floorColor,background:c.background}}}
// Local drafts contain only room furniture, never credentials or authentication tokens.
export function readDraft(key){try{const v=JSON.parse(localStorage.getItem(key));return v&&Date.now()-v.at<30*86400000&&v.layout?.items&&v.layout?.look?v:null}catch{return null}}
export function keepDraft(key,value){try{if(value)localStorage.setItem(key,JSON.stringify({...value,at:Date.now()}));else localStorage.removeItem(key);return true}catch{return false}}
