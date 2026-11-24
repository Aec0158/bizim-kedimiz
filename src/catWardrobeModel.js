import {coats,accessories,toys} from './petLife.js'
import {SHOP_ITEMS,ownsItem} from './shopModel.js'
import {passItemsFor,passItemOpen} from './elmasModel.js'
export const TOY_DETAILS={yarn:{icon:'🧶',title:'Yumak',detail:'Patileriyle yuvarlar, yakalayıp kendine çeker.'},ball:{icon:'⚽',title:'Top',detail:'Topa vurur, sekmesini izler ve yeniden yakalar.'},mouse:{icon:'🐭',title:'Oyuncak fare',detail:'Sessizce yaklaşır, pusuya yatıp üzerine atlar.'},feather:{icon:'🪶',title:'Tüy oltası',detail:'Sallanan tüyü takip eder, uzanıp yakalar.'},laser:{icon:'🔴',title:'Lazer ışığı',detail:'Kırmızı noktayı takip edip patileriyle yakalamaya çalışır.'}}
const ICONS={none:'🐈',bow:'🎀',crown:'👑',scarf:'🧣',glasses:'👓',flowerCrown:'🌸',goldBell:'🔔'}
export function wardrobeOptions(slot,{pet={},shop,elmas,members,uid,now=Date.now()}={}){
 const count=pet.careCount||0,level=Math.floor(count/10)+1
 const basic=slot==='coat'?coats.map(([value,title,minimum,color])=>({value,title,color,icon:'🎨',open:level>=minimum,reason:`Aşama ${minimum}`})):(slot==='accessory'?accessories:toys).map(([value,title,minimum])=>({value,title:title.replace(/^\S+\s/,'')||title,icon:ICONS[value]||TOY_DETAILS[value]?.icon,open:count>=minimum,reason:`${minimum} bakım`}))
 const bought=SHOP_ITEMS.filter(i=>i.slot===slot).map(i=>({...i,open:ownsItem(shop,i.id),reason:'Mağazada',source:'shop'}))
 const pass=passItemsFor(slot).map(i=>({...i,open:passItemOpen(i,elmas,members,uid,now),reason:`${i.tier==='premium'?'Premium':'Cat'} Pass`,source:'pass'}))
 return [...basic,...bought,...pass].map(i=>({...i,icon:i.icon||ICONS[i.value]||'✦',selected:(pet[slot]||{coat:'peach',accessory:'none',toy:'yarn'}[slot])===i.value,detail:slot==='toy'?TOY_DETAILS[i.value]?.detail:i.detail||({accessory:i.value==='none'?'Aksesuarı çıkar; kedinin kendi görünümü kalsın.':'Hareket ederken ve oynarken kedinin üzerinde kalır.',coat:'Misket ve klasik kediler için tüy rengi.'})[slot]}))
}
