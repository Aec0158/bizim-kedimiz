// Kiler (pantry) catalogue: the single source of truth for the UI, the rules generator
// (scripts/pantry-rules.mjs) and the tests. Generic, cute names only; no real brands.
// Amounts are stored in base units: grams (dry/wet food), millilitres (water/litter), pieces (treats).
// Variety ids are camelCase without '_' and start with their type id, because the database rules
// match a variety's type by prefix and a SKU to its variety by `${variety}_`.
// Prices: docs/pantry.md explains the balance against the Pati Parası income.
export const PANTRY_TYPES=[
 {id:'dry',title:'Kuru Mama',icon:'🥣',unit:'g',portion:60,slot:'food',portionName:'öğün'},
 {id:'wet',title:'Yaş Mama',icon:'🥫',unit:'g',portion:85,slot:'food',portionName:'öğün',store:'fridge'},
 {id:'snack',title:'Özel Mamalar',icon:'🍬',unit:'adet',portion:1,slot:'treat',portionName:'adet'},
 {id:'water',title:'Su',icon:'💧',unit:'ml',portion:500,slot:'water',portionName:'değişim'},
 {id:'litter',title:'Kum',icon:'🪣',unit:'ml',portion:2500,slot:'litter',portionName:'değişim'},
]
// store: where the house keeps a product. Everything sits in the kitchen's pantry cabinet (kiler
// dolabı) except what real life keeps cold: wet food (type default) and the fresh/creamy treats.
export const PANTRY_TYPE_INDEX=Object.fromEntries(PANTRY_TYPES.map(t=>[t.id,t]))
// Pack sizes per type: amount in base units, display label and the base price (multiplied per variety).
// Bigger packs are always cheaper per kg / L / piece.
const SIZES={
 dry:[[400,'400 g',18],[1500,'1,5 kg',58],[3000,'3 kg',108],[7000,'7 kg',230]],
 wet:[[85,'1×85 g',5],[510,'6×85 g',27],[1020,'12×85 g',50]],
 snack:[[5,'5 adet',12],[15,'15 adet',30],[30,'30 adet',54]],
 cake:[[1,'1 dilim',20],[3,'3 dilim',54],[6,'6 dilim',96]],
 water:[[5000,'5 L',6],[10000,'10 L',10],[19000,'19 L damacana',17]],
 litter:[[5000,'5 L',10],[10000,'10 L',18],[20000,'20 L',32]],
}
// mult: price multiplier against the basic variety. joy: small, cosmetic mood bonus of a meal
// (decays over three hours, never touches the hunger stat). boost: treat happiness (diminishing).
const V=(type,id,title,icon,color,mult,detail,extra={})=>({type,id,title,icon,color,mult,detail,...extra})
export const PANTRY_VARIETIES=[
 V('dry','dryTavuk','Tavuklu','🍗','#e8b04a',1,'Çıtır taneler, klasik tavuk tadı. Her gün için.',{joy:0}),
 V('dry','dryHindi','Hindili','🦃','#c98a5a',1.1,'Hafif ve doyurucu, hindi aromalı.',{joy:1}),
 V('dry','dryTon','Ton Balıklı','🐟','#6fa3c7',1.15,'Deniz kokulu taneler; burnu hemen havaya kalkar.',{joy:1}),
 V('dry','dryLight','Light','🌱','#8fc9b3',1.15,'Daha az yağ, aynı mutlu mırıltı.',{joy:0}),
 V('dry','drySomon','Somonlu','🍣','#f08a6c',1.25,'Somonlu, parlak tüy dostu taneler.',{joy:2}),
 V('dry','dryKisir','Kısırlaştırılmış','💚','#9bb7a3',1.25,'Kısır kediler için dengeli tarif.',{joy:1}),
 V('dry','dryTuy','Tüy Yumağı Kontrol','🧶','#b9a3d6',1.25,'Lifli taneler; tüy yumağına güle güle.',{joy:1}),
 V('dry','dryKuzu','Kuzulu','🐑','#b06d5a',1.3,'Hassas mideler için yumuşak kuzu tadı.',{joy:2}),
 V('dry','dryYavru','Yavru','🍼','#f2a7b8',1.3,'Minik dişler için küçük, süt kokulu taneler.',{joy:2}),
 V('dry','dryOrdek','Ördekli','🦆','#7a8f4e',1.45,'Gurme seçki: ördekli, çıtır ve kokulu.',{joy:3}),
 V('wet','wetTavukPate','Tavuklu Pate','🍗','#f2c79a',1,'Yumuşacık pate, tek poşette tam öğün.',{joy:4}),
 V('wet','wetHindiJole','Hindi Jöleli','🦃','#d9a066',1.1,'Parıl parıl jöle içinde hindi parçaları.',{joy:5}),
 V('wet','wetSomon','Somon Parçacıklı','🍣','#f3967a',1.2,'Sulu somon parçacıkları; tabak yalanır.',{joy:5}),
 V('wet','wetKuzuSos','Kuzu Soslu','🐑','#a86a5c',1.3,'Koyu soslu kuzu, kış akşamı gibi.',{joy:5}),
 V('wet','wetTonKarides','Ton & Karides','🦐','#e98b8b',1.3,'Ton ve karides, bayram sofrası.',{joy:6}),
 V('snack','snackCubuk','Ödül Çubuğu','🥢','#d4955b',1,'Çiğnemesi keyifli, küçük bir ödül.',{boost:6}),
 V('snack','snackTon','Ton Balığı Gevreği','🐟','#7fb2d4',1.2,'İncecik ton gevrekleri, avuçtan yenir.',{boost:7}),
 V('snack','snackKrema','Krema Ödül','🥛','#f4e1c1',1.25,'Tüpten yalanan kremamsı ödül.',{boost:8,store:'fridge'}),
 V('snack','snackTavuk','Kurutulmuş Tavuk','🍗','#c98b5e',1.4,'Fırınlanmış tavuk şeritleri.',{boost:8}),
 V('snack','snackKediOtu','Kedi Otu','🌿','#86b86a',1.6,'Taze kedi otu; birkaç dakikalık çılgınlık.',{boost:10,store:'fridge'}),
 V('snack','snackKek','Doğum Günü Keki','🎂','#f29fb5',1,'Özel günler için kedi dostu minik kek.',{boost:15,sizes:'cake',store:'fridge'}),
 V('water','waterKaynak','Kaynak Suyu','💧','#8cc8ea',1,'Dağdan gelmiş gibi serin ve taze.'),
 V('water','waterFiltre','Filtrelenmiş Su','🫧','#a9d8e8',1.2,'Süzülmüş, berrak, tadı yumuşak.'),
 V('water','waterMineral','Mineralli Su','💎','#7fb7c9',1.5,'Hafif mineralli, kediler için dengeli.'),
 V('litter','litterBentonit','Bentonit Topaklanan','🪨','#cbbba0',1,'Sıkı topaklanır, kolay temizlenir.'),
 V('litter','litterCam','Çam Pelet','🌲','#b08a5a',1.2,'Çam kokulu doğal peletler.'),
 V('litter','litterTofu','Tofu (bitkisel)','🌾','#e3d4a6',1.4,'Bitkisel, tozsuz ve hafif.'),
 V('litter','litterSilika','Silika Kristal','🔮','#d6e4f0',1.6,'Koku hapseden şeffaf kristaller.'),
]
export const PANTRY_INDEX=Object.fromEntries(PANTRY_VARIETIES.map(v=>[v.id,v]))
export const sizesFor=v=>SIZES[v.sizes||v.type]
// One SKU per variety and size; its id is also the shop purchase row's `item`.
export const PANTRY_SKUS=PANTRY_VARIETIES.flatMap(v=>sizesFor(v).map(([amount,label,base])=>({id:`${v.id}_${amount}`,variety:v.id,type:v.type,amount,label,price:Math.round(base*v.mult),title:`${v.title} · ${label}`})))
export const PANTRY_SKU_INDEX=Object.fromEntries(PANTRY_SKUS.map(s=>[s.id,s]))
// Largest pack of a type: the Godot bag/bottle looks full at this amount.
export const largestPack=type=>Math.max(...PANTRY_SKUS.filter(s=>s.type===type).map(s=>s.amount))
// One-time free starter kit for every room (existing and new).
export const STARTER_KIT={dryTavuk:1500,wetTavukPate:510,waterKaynak:10000,litterBentonit:10000,snackCubuk:5}
export const PANTRY_LIMITS={max:500000,lowPortions:3,treatWindowMs:3*3600000,treatBoostMs:6*3600000,treatCap:25,mealBoostMs:3*3600000}
