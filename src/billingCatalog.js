// Gerçek parayla satılan ürünlerin tek kataloğu. Fiyatlar, elmas miktarları, takas oranları ve
// Pass ayrıcalıkları yalnızca burada tanımlanır; scripts/shop-rules.mjs kuralları buradan üretir.
// Fiyatları değiştirirsen `node scripts/shop-rules.mjs` çalıştır ve kural testlerini güncelle.
// Premium kedi koleksiyonları (fiyat dahil) src/catCollections.js'te tanımlıdır; burada ürün olarak eklenir.
import {CAT_COLLECTIONS,PREMIUM_CATS,COLLECTION_INDEX,PACK_PRICES,catPrice,catsIn} from './catCollections.js'

// Elmas paketleri (tek seferlik). price: kuruş cinsinden TL fiyatı (₺29,99 = 2999).
export const DIAMOND_PACKS=[
 {id:'elmas100',title:'Avuç Dolusu Elmas',diamonds:100,price:2999,icon:'💎',note:''},
 {id:'elmas550',title:'Elmas Kesesi',diamonds:550,price:14999,icon:'💎',note:'+%10 bonus'},
 {id:'elmas1200',title:'Elmas Sandığı',diamonds:1200,price:29999,icon:'💎',note:'En avantajlı'},
]
// Elmas → Pati Parası takası. Kurallar elmas düşüşünü ve Pati Parası artışını birebir denetler.
export const EXCHANGE_PACKS=[
 {id:'takas10',diamonds:10,coins:100,note:''},
 {id:'takas50',diamonds:50,coins:550,note:'+%10'},
 {id:'takas100',diamonds:100,coins:1200,note:'+%20'},
]
export const PASS_DAYS=30
export const PASS_MS=PASS_DAYS*86400000
// Günlük ödüller: her kullanıcı, Pass etkin olduğu her İstanbul gününde bir kez alır.
export const DAILY_REWARDS={cat:{coins:30,diamonds:0},premium:{coins:30,diamonds:5}}
// 30 günlük Pass'ler (tek seferlik, otomatik yenilenmez).
// Cat Pass yalnızca alan kişiye, Premium Pass odadaki iki partnere de geçerlidir.
export const PASSES=[
 {id:'cat',title:'Cat Pass',price:4999,icon:'🐾',badge:'Cat Pass',scope:'Satın alan kişiye',benefits:['Her gün +30 Pati Parası','Altın Tekir tüyü','Altın Çıngırak aksesuarı','Kedinin yanında Cat Pass rozeti']},
 {id:'premium',title:'Premium Pass',price:9999,icon:'👑',badge:'Premium',scope:'İkinize birden',benefits:['Cat Pass ayrıcalıklarının hepsi, iki partnere de','Her gün +5 Elmas','Elmas Desen duvar kâğıdı','Premium rozeti']},
]
// Pass'e özel görünümler. tier: 'cat' = herhangi bir etkin Pass, 'premium' = odada etkin Premium Pass.
// slot: pet alanı (coat/accessory) veya oda görünümü (wallpaper).
export const PASS_ITEMS=[
 {id:'passCoatGolden',slot:'coat',value:'golden',tier:'cat',title:'Altın Tekir',icon:'✨',color:'#e0a93a'},
 {id:'passAccBell',slot:'accessory',value:'goldBell',tier:'cat',title:'Altın Çıngırak',icon:'🔔',color:'#e7b940'},
 {id:'passWallDiamonds',slot:'wallpaper',value:'diamonds',tier:'premium',title:'Elmas Desen',icon:'💠',color:'#9fc3e8'},
]
export const BILLING_LIMITS={ledger:5000}
export const DIAMOND_INDEX=Object.fromEntries(DIAMOND_PACKS.map(p=>[p.id,p]))
export const EXCHANGE_INDEX=Object.fromEntries(EXCHANGE_PACKS.map(p=>[p.id,p]))
export const PASS_INDEX=Object.fromEntries(PASSES.map(p=>[p.id,p]))
// Satın alınabilir gerçek para ürünleri (billing.js bu kimliklerle çalışır).
// Koleksiyonlar odaya bir kez satılır (iki partner paylaşır); ürün kimliği koleksiyon kimliğinin kendisidir.
// Premium kediler tek tek de satılır (tür 'cat'); ürün kimliği kedi kimliğinin kendisidir. Koleksiyonun
// buradaki `price` değeri liste fiyatıdır; tek alınmış kediler varsa gerçek fiyat PACK_PRICES tablosundan gelir.
export const BILLING_PRODUCTS=Object.fromEntries([...DIAMOND_PACKS.map(p=>[p.id,{...p,type:'diamonds'}]),...PASSES.map(p=>[`pass_${p.id}`,{...p,id:`pass_${p.id}`,tier:p.id,type:'pass'}]),...CAT_COLLECTIONS.map(c=>[c.id,{...c,type:'collection'}]),...PREMIUM_CATS.map(c=>[c.id,{id:c.id,type:'cat',title:c.name,subtitle:`${COLLECTION_INDEX[c.collection].short} · tek kedi`,collection:c.collection,price:catPrice(c.id)}])])
export const formatTry=kurus=>`₺${Math.floor(kurus/100)},${String(kurus%100).padStart(2,'0')}`
// Defterde geçerli satırlar: [kind, product, elmas değişimi, Pati Parası değişimi, kaynak, fiyat?]. Kurallar bunu birebir kullanır.
// Fiyat yalnızca koleksiyon ve tek kedi satırlarında bulunur. Tek kedi: katalog fiyatına birebir eşit.
// Koleksiyon: fiyat {cats:[kediId...], table:PACK_PRICES[koleksiyon]} biçimindedir; kurallar odada tek alınmış
// kedileri sayar ve satırın fiyatının table[toplam − sayı] olduğunu birebir denetler (collectionPrice ile aynı).
export const LEDGER_ENTRIES=[
 ...DIAMOND_PACKS.map(p=>['pack',p.id,p.diamonds,0,'test']),
 ...EXCHANGE_PACKS.map(p=>['exchange',p.id,-p.diamonds,p.coins,'app']),
 ...PASSES.map(p=>['pass',p.id,0,0,'test']),
 ...Object.entries(DAILY_REWARDS).map(([tier,r])=>['daily',tier,r.diamonds,r.coins,'app']),
 ...CAT_COLLECTIONS.map(c=>['collection',c.id,0,0,'test',{cats:catsIn(c.id).map(cat=>cat.id),table:PACK_PRICES[c.id]}]),
 ...PREMIUM_CATS.map(c=>['cat',c.id,0,0,'test',catPrice(c.id)]),
]
