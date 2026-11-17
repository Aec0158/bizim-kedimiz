// Mağaza: Pati Parası ekonomisi. Saf mantık; veritabanı erişimi shopStore.js içinde.
// Kazanç mevcut kayıtlardan hesaplanır, harcama satın alma defterinden (shop/meta/spent) okunur.
// Bakiye istemcide denetlenir; sunucu kuralları ürün, fiyat, sıra, stok ve sahipliği denetler,
// ama Cloud Functions olmadan kazanılan toplamı doğrulayamaz.
import {rewardsFor} from './homeExperience.js'

export const SHOP_CATEGORIES=[['decor','Mobilya ve dekor'],['look','Kedi görünümü'],['food','Mama ve ödül'],['gift','Partnere hediye']]
// kind: durable = bir kez alınır ve sahip olunur; consumable = stoka eklenir, kullanınca biter.
// slot: görünüm ürünlerinin yazıldığı pet alanı; product/wallpaper: oda düzenleyicisindeki karşılığı.
export const SHOP_ITEMS=[
 {id:'velvetSofa',category:'decor',kind:'durable',title:'Kadife Kanepe',icon:'🛋️',price:160,stars:0,product:'velvetSofa',base:'sofa',color:'#8f5f8a',detail:'Mor kadife, iki kişilik ve kedi tüyü tutmayan cinsten.'},
 {id:'moonLamp',category:'decor',kind:'durable',title:'Ay Lambası',icon:'🌙',price:120,stars:0,product:'moonLamp',base:'starLamp',color:'#f1e3a4',detail:'Gece odaya yumuşak sarı bir ışık verir.'},
 {id:'cloudRug',category:'decor',kind:'durable',title:'Bulut Halı',icon:'☁️',price:90,stars:0,product:'cloudRug',base:'rug',color:'#dfe8f2',detail:'Misket en çok bunun üstünde uyumayı sever.'},
 {id:'catCastle',category:'decor',kind:'durable',title:'Kedi Şatosu',icon:'🏰',price:220,stars:150,product:'catCastle',base:'scratchingPost',color:'#c89b6d',detail:'Üç katlı tırmalama kulesi.'},
 {id:'wallHearts',category:'decor',kind:'durable',title:'Kalpli Duvar Kâğıdı',icon:'💗',price:80,stars:0,wallpaper:'hearts',detail:'Bütün odalarda seçilebilir yeni desen.'},
 {id:'wallWaves',category:'decor',kind:'durable',title:'Dalgalı Duvar Kâğıdı',icon:'🌊',price:80,stars:80,wallpaper:'waves',detail:'Sakin, deniz kenarı havası.'},
 {id:'coatLavender',category:'look',kind:'durable',title:'Lavanta Tüy',icon:'💜',price:150,stars:0,slot:'coat',value:'lavender',color:'#b9a3d6',detail:'Masalsı açık mor tüy rengi.'},
 {id:'coatGalaxy',category:'look',kind:'durable',title:'Yıldızlı Gece Tüyü',icon:'🌌',price:250,stars:200,slot:'coat',value:'galaxy',color:'#2f3a63',detail:'Koyu lacivert, üstünde minik yıldızlar.'},
 {id:'accScarf',category:'look',kind:'durable',title:'Örgü Atkı',icon:'🧣',price:70,stars:0,slot:'accessory',value:'scarf',detail:'Kış akşamları için.'},
 {id:'accGlasses',category:'look',kind:'durable',title:'Yuvarlak Gözlük',icon:'👓',price:90,stars:0,slot:'accessory',value:'glasses',detail:'Kitap kurdu bir kedi.'},
 {id:'accFlowerCrown',category:'look',kind:'durable',title:'Çiçek Tacı',icon:'🌸',price:140,stars:100,slot:'accessory',value:'flowerCrown',detail:'Bahar gelince takılır.'},
 {id:'toyFeather',category:'look',kind:'durable',title:'Tüy Oltası',icon:'🪶',price:60,stars:0,slot:'toy',value:'feather',detail:'Zıplatan oyuncak.'},
 {id:'toyLaser',category:'look',kind:'durable',title:'Lazer Işığı',icon:'🔴',price:100,stars:50,slot:'toy',value:'laser',detail:'Asla yakalanamayan kırmızı nokta.'},
 {id:'treatTuna',category:'food',kind:'consumable',title:'Ton Balıklı Ödül',icon:'🐟',price:25,stars:0,boost:10,detail:'Mutluluğa +10, altı saatte yavaşça azalır.'},
 {id:'treatCream',category:'food',kind:'consumable',title:'Kedi Kreması',icon:'🥛',price:30,stars:0,boost:12,detail:'Mutluluğa +12, altı saatte yavaşça azalır.'},
 {id:'treatCatnip',category:'food',kind:'consumable',title:'Taze Kedi Otu',icon:'🌿',price:40,stars:60,boost:18,detail:'Mutluluğa +18, altı saatte yavaşça azalır.'},
 {id:'giftLetter',category:'gift',kind:'consumable',title:'Mühürlü Mektup',icon:'💌',price:20,stars:0,gift:true,detail:'Partnerine notunla birlikte gider.'},
 {id:'giftRose',category:'gift',kind:'consumable',title:'Kırmızı Gül',icon:'🌹',price:30,stars:0,gift:true,detail:'Tek ama özenle seçilmiş.'},
 {id:'giftBalloon',category:'gift',kind:'consumable',title:'Kalp Balon',icon:'🎈',price:35,stars:0,gift:true,detail:'Evde partnerinin ekranında süzülür.'},
 {id:'giftChocolate',category:'gift',kind:'consumable',title:'Çikolata Kutusu',icon:'🍫',price:45,stars:40,gift:true,detail:'Paylaşılması beklenir.'},
]
export const SHOP_INDEX=Object.fromEntries(SHOP_ITEMS.map(i=>[i.id,i]))
export const SHOP_LIMITS={purchases:2000,stock:99,boostMs:6*3600000}
// Kazanç: benzersiz bakım 3, iki kişinin günlük ortak görevi 15, oyun rekorlarından gelen her yıldız 1 Pati Parası.
export const COIN_RATES={care:3,team:15,game:1}
const values=v=>Array.isArray(v)?v:Object.values(v||{})
const nat=v=>Number.isInteger(v)&&v>=0?v:0

export function coinEarnings(data,now){
 const r=rewardsFor(data||{},now),care=r.careStars/5*COIN_RATES.care,team=r.teamStars/20*COIN_RATES.team,game=r.gameStars*COIN_RATES.game
 return {care,team,game,total:care+team+game,stars:r.stars}
}
// shop: rooms/{room}/shop düğümü ({meta,purchases,owned,stock,treat}).
export function purchaseList(shop){
 return Object.entries(shop?.purchases||{}).map(([n,p])=>({...p,n:Number(n)})).filter(p=>Number.isInteger(p.n)&&SHOP_INDEX[p?.item]&&Number.isFinite(p.price)&&typeof p.by==='string').sort((a,b)=>b.n-a.n)
}
export function spentCoins(shop){
 const meta=nat(shop?.meta?.spent),ledger=purchaseList(shop).reduce((s,p)=>s+p.price,0)
 return Math.max(meta,ledger)
}
export function shopState(data,shop,now){
 const earned=coinEarnings(data,now),spent=spentCoins(shop),owned=new Set(Object.keys(shop?.owned||{}).filter(id=>SHOP_INDEX[id]?.kind==='durable'))
 const stock=Object.fromEntries(SHOP_ITEMS.filter(i=>i.kind==='consumable').map(i=>[i.id,nat(shop?.stock?.[i.id])]))
 return {earned:earned.total,earnings:earned,stars:earned.stars,spent,balance:Math.max(0,earned.total-spent),owned,stock,count:nat(shop?.meta?.count),history:purchaseList(shop)}
}
export function itemStatus(item,state){
 if(!item)return {can:false,reason:'Bu ürün artık satılmıyor.'}
 if(item.kind==='durable'&&state.owned.has(item.id))return {can:false,owned:true,reason:'Bu ürüne zaten sahipsiniz.'}
 if(state.stars<item.stars)return {can:false,locked:true,reason:`${item.stars} yıldızda açılır. ${item.stars-state.stars} yıldız kaldı.`}
 if(item.kind==='consumable'&&(state.stock[item.id]||0)>=SHOP_LIMITS.stock)return {can:false,reason:'Stok dolu. Önce birkaçını kullanın.'}
 if(state.count>=SHOP_LIMITS.purchases)return {can:false,reason:'Satın alma sınırına ulaşıldı.'}
 if(state.balance<item.price)return {can:false,short:item.price-state.balance,reason:`${item.price-state.balance} Pati Parası eksik.`}
 return {can:true}
}
// Bir satın alma için tek atomik çok yollu güncelleme üretir (anahtarlar shop/ altına görelidir).
// shop: sunucudan okunmuş güncel durum. Hata atarsa satın alma yapılmamalıdır.
export function purchasePatch(data,shop,{itemId,uid,now,at=now}){
 const item=SHOP_INDEX[itemId]
 if(typeof uid!=='string'||!uid||uid.length>128)throw new Error('Oturum bilgisi eksik. Yeniden giriş yap.')
 const state=shopState(data,shop,now),status=itemStatus(item,state)
 if(!status.can)throw new Error(status.reason)
 const n=state.count,patch={meta:{count:n+1,spent:nat(shop?.meta?.spent)+item.price},[`purchases/${n}`]:{item:item.id,price:item.price,by:uid,at,source:'coins'}}
 if(item.kind==='durable')patch[`owned/${item.id}`]=n
 else patch[`stock/${item.id}`]=(state.stock[item.id]||0)+1
 return patch
}
// Ödül maması kullanımı: stoktan bir düşer ve son ikram kaydedilir.
export function treatPatch(shop,{itemId,uid,at}){
 const item=SHOP_INDEX[itemId],left=nat(shop?.stock?.[itemId])
 if(!item||item.category!=='food')throw new Error('Bu ürün mama değil.')
 if(left<1)throw new Error('Stokta kalmadı. Mağazadan yenisini alabilirsin.')
 return {[`stock/${itemId}`]:left-1,treat:{item:itemId,by:uid,at}}
}
// Satın alınmış hediye partnere gönderildiğinde stoktan düşülecek güncelleme.
export function giftStockPatch(shop,itemId){
 const item=SHOP_INDEX[itemId],left=nat(shop?.stock?.[itemId])
 if(!item?.gift)throw new Error('Bu ürün hediye değil.')
 if(left<1)throw new Error('Bu hediyeden stokta kalmadı.')
 return {[`stock/${itemId}`]:left-1}
}
// Son ikramın mutluluğa geçici etkisi: tam etki, altı saatte doğrusal olarak sıfıra iner.
export function treatJoyBonus(shop,now){
 const t=shop?.treat,item=SHOP_INDEX[t?.item]
 if(!item?.boost||!Number.isFinite(t.at)||t.at>now)return 0
 const left=1-(now-t.at)/SHOP_LIMITS.boostMs
 return left>0?Math.round(item.boost*left):0
}
export const ownsItem=(shop,id)=>SHOP_INDEX[id]?.kind==='durable'&&Object.hasOwn(shop?.owned||{},id)
// Görünüm alanı için satın alınmış seçenekler: [[value,title,itemId]]
export function ownedLook(shop,slot){return SHOP_ITEMS.filter(i=>i.slot===slot&&ownsItem(shop,i.id)).map(i=>[i.value,`${i.icon} ${i.title}`,i.id])}
// Demo modunda (Firebase yok) yamayı yerel shop nesnesine uygular.
export function applyShopPatch(shop,patch){
 const next=structuredClone(shop||{})
 for(const [path,value] of Object.entries(patch)){const keys=path.split('/');let node=next;for(const k of keys.slice(0,-1))node=node[k]=node[k]&&typeof node[k]==='object'?node[k]:{};node[keys.at(-1)]=value}
 return next
}
