// Premium kedi koleksiyonlarının TEK veri kaynağı (web arayüzü, kurallar ve Godot görünüm eşlemesi bu kimlikleri kullanır).
// Kimlikler (id) kalıcıdır; görünen ad kullanıcı tarafından değiştirilebilir ama kimlik asla değişmez.
// Misket ücretsiz başlangıç kedisidir ve hiçbir pakete ait değildir.
// Premium kediler yalnızca kozmetiktir: açlık, kazanç ve oyun sonuçlarını ETKİLEMEZ.
//
// palette: fur (ana tüy), accent (desen/ikincil bölge), eyes ([sol, sağ]) — Godot doku üretimi bunları kullanır.
// accessories: kemiğe takılan düşük poligonlu parçalar (Godot tarafı uygular).
// signature: kediye özel animasyonun kimliği ve Türkçe açıklaması.
// effect: grafik ayarlarından kapatılabilen küçük efekt kimliği (yoksa null).

export const FREE_CAT='misket'

// Fiyatlar kuruş cinsindendir ve gerçek ödeme bağlanana kadar yalnızca yapılandırma değeridir.
// price: paket fiyatı. catPrice: koleksiyondaki her kedinin tek başına fiyatı; bir kedide `price`
// alanı verilirse o kedi için bunu ezer (bkz. catPrice). Bazı kediler tek alınmışsa kalan paketin fiyatı
// PACK_PRICES tablosundan gelir (bkz. remainingPackPrice).
export const CAT_COLLECTIONS=[
 {id:'premium_special_collection',title:'Özel Kedi Koleksiyonu',short:'Özel Koleksiyon',price:7999,catPrice:1999,theme:'special',
  description:'Gerçek kedi türleri, doğa, gece ve kozmik temalı 6 sevimli kedi.'},
 {id:'premium_ottoman_collection',title:'Osmanlı Tarihi Koleksiyonu',short:'Osmanlı Koleksiyonu',price:14999,catPrice:1499,theme:'ottoman',
  description:'Saray yaşamı, sanat, zanaat ve denizcilikten esinlenen 13 stilize kedi. Tarihî kişilerin birebir temsili değildir.'},
]

const special=(id,name,mood,description,palette,accessories,signature,effect)=>({id,collection:'premium_special_collection',name,mood,description,palette,accessories,signature,effect})
const ottoman=(id,name,mood,description,palette,accessories,signature,effect=null)=>({id,collection:'premium_ottoman_collection',name,mood,description,palette,accessories,signature,effect})

export const PREMIUM_CATS=[
 special('cat_van','Van Kedisi','Meraklı, enerjik, sevecen','Beyaz, hafif uzun tüylü; başı ve kuyruğu turuncu, bir gözü mavi bir gözü kehribar.',
  {fur:'#fbf8f2',accent:'#e8954a',eyes:['#4f9be0','#e0a43a']},['van_medallion'],{id:'tail_show',label:'Kuyruğunu gösterişle kaldırır, başını merakla eğer'},null),
 special('cat_ankara','Ankara Kedisi','Zarif, sakin, oyuncu','Kar beyazı tüyler, yeşil gözler ve boynunda mor mücevherli fiyonk.',
  {fur:'#fdfdfb',accent:'#efe9f3',eyes:['#58b56a','#58b56a']},['purple_bow'],{id:'elegant_sit',label:'Zarifçe oturur, kuyruğunu yavaşça sallar'},null),
 special('cat_night_star','Gece Yıldızı','Gizemli, sakin, sevecen','Koyu antrasit tüyler, altın gözler ve göğsünde beyaz yıldız.',
  {fur:'#2b2a33',accent:'#f4f1ea',eyes:['#f2c14e','#f2c14e']},[],{id:'wink_twinkle',label:'Göz kırpar, üstünde yıldız parlar'},'night_glow'),
 special('cat_sakura','Sakura','Neşeli, sevgi dolu','Pastel pembe tüyler, krem göğüs ve alnında kiraz çiçeği.',
  {fur:'#f6bfd0',accent:'#fff1e6',eyes:['#e2566f','#e2566f']},['forehead_blossom'],{id:'joy_hop',label:'Neşeyle zıplar, çiçek yaprakları süzülür'},'petals'),
 special('cat_galaxy','Galaksi','Hayalperest, meraklı','Mor, mavi ve lavanta tonları, alnında hilal ve gövdesinde yıldızlar.',
  {fur:'#6c63c9',accent:'#b8a8f0',eyes:['#3fd0c9','#3fd0c9']},['forehead_moon'],{id:'star_burst',label:'Kuyruğunun çevresinde yıldızlar döner'},'stars'),
 special('cat_golden_paw','Altın Pati','Oyuncu, gösterişli, özgüvenli','Altın sarısı tekir, krem göğüs, yeşil gözler ve alnında mücevherli taç motifi.',
  {fur:'#e4b04a',accent:'#8a5a24',eyes:['#5fb35a','#5fb35a']},['forehead_crown'],{id:'proud_sit',label:'Kendinden emin oturur, patisi altın parlar'},'gold_sparkle'),

 ottoman('cat_ottoman_sultan','Padişah Kedisi','Ağırbaşlı, cömert','Krem-beyaz tüyler, büyük sarık ve kırmızı-altın işlemeli kaftan.',
  {fur:'#f5ead6',accent:'#ffffff',eyes:['#5fae62','#5fae62']},['turban_large','kaftan_red_gold','royal_medallion','mini_throne'],{id:'royal_greet',label:'Tahtında oturur, patisiyle zarifçe selam verir'},'royal_glow'),
 ottoman('cat_ottoman_janissary','Yeniçeri Kedisi','Disiplinli, sadık','Kahverengi-beyaz tekir, yeniçeri başlığından esinli başlık ve deri kemer.',
  {fur:'#9a6a43',accent:'#f4ede2',eyes:['#c99a3a','#c99a3a']},['janissary_cap','vest_red_brown','leather_belt','deco_sword'],{id:'sentry_salute',label:'Nöbet tutar ve selam verir'}),
 ottoman('cat_ottoman_lala','Lala Kedisi','Bilge, öğretici','Gri-beyaz tüyler, yuvarlak gözlük, sarık ve lacivert-altın kaftan.',
  {fur:'#a7a9ad',accent:'#f2f2f0',eyes:['#7aa6c9','#7aa6c9']},['round_glasses','turban_small','kaftan_navy_gold','scroll'],{id:'read_scroll',label:'Parşömen inceler, düşünür gibi başını eğer'}),
 ottoman('cat_ottoman_palace_lady','Saray Hanımı Kedisi','Zarif, nazik','Beyaz ve açık kahverengi tüyler, mor-altın saray kıyafeti ve mücevherli baş süsü.',
  {fur:'#f8f3ec',accent:'#c49a74',eyes:['#e48aa6','#e48aa6']},['jeweled_headpiece','dress_purple_gold','ribbon'],{id:'graceful_greet',label:'Zarifçe selamlar, mücevheri parıldar'},'jewel_sparkle'),
 ottoman('cat_ottoman_traveler','Seyyah Kedisi','Meraklı, maceracı','Açık kahverengi tüyler, seyahat kıyafeti, sırt çantası, fener ve pusula.',
  {fur:'#c79b6d',accent:'#f1e2cc',eyes:['#6aa86a','#6aa86a']},['travel_cloak','backpack','lantern','compass'],{id:'map_explore',label:'Harita inceler, fenerini gösterir'},'lantern_glow'),
 ottoman('cat_ottoman_raider','Akıncı Kedisi','Atılgan, dikkatli','Koyu kahverengi-krem tüyler, kürklü başlık, sırtta ok kılıfı ve küçük yay.',
  {fur:'#5e4330',accent:'#efe1c8',eyes:['#d6a640','#d6a640']},['fur_hat','leather_vest','quiver','small_bow'],{id:'scout_watch',label:'Dikkatle çevreyi kontrol eder'}),
 ottoman('cat_ottoman_architect','Mimar Kedisi','Titiz, yaratıcı','Gri tekir, beyaz sarık, lacivert kaftan, çizim parşömeni, cetvel ve pergel.',
  {fur:'#8d8f94',accent:'#5d5f66',eyes:['#7fb26a','#7fb26a']},['turban_white','kaftan_navy','blueprint_scroll','compass_tool'],{id:'draft_plan',label:'Proje çizer ve ölçüm yapar'},'blueprint_bubble'),
 ottoman('cat_ottoman_captain','Kaptan Kedisi','Cesur, neşeli','Siyah-beyaz tüyler, denizcilikten esinli koyu başlık, lacivert-altın kıyafet ve dürbün.',
  {fur:'#26262b',accent:'#f6f4ef',eyes:['#e2b64a','#e2b64a']},['captain_hat','coat_navy_gold','spyglass','anchor_badge'],{id:'spyglass_look',label:'Dürbünle uzağa bakar, gemi selamı verir'},'sea_waves'),
 ottoman('cat_ottoman_prince','Şehzade Kedisi','Oyuncu, neşeli','Açık altın tüyler, küçük taşlı sarık ve mavi-altın işlemeli kaftan.',
  {fur:'#ecc777',accent:'#fff3d6',eyes:['#5d9fd6','#5d9fd6']},['turban_jeweled_small','kaftan_blue_gold','ornate_belt'],{id:'playful_hop',label:'Neşeyle sıçrar, kaftanını düzeltir'}),
 ottoman('cat_ottoman_hatun','Hatun Kedisi','Huzurlu, şefkatli','Beyaz-gri tüyler, yeşil-altın kıyafet, çiçekli baş süsü ve küçük kolye.',
  {fur:'#f1f1ef',accent:'#a3a6ab',eyes:['#68b07a','#68b07a']},['flower_headpiece','dress_green_gold','necklace'],{id:'smell_flower',label:'Çiçek koklar, rahatça oturur'}),
 ottoman('cat_ottoman_mevlevi','Mevlevi Kedisi','Sakin, huzurlu','Krem-beyaz kedi, kahverengi sikke başlık ve dört ayaklı harekete uygun beyaz tennure esinli kostüm.',
  {fur:'#f6efe2',accent:'#ffffff',eyes:['#8d7a5a','#8d7a5a']},['sikke_hat','tennure_skirt'],{id:'gentle_turn',label:'Dört ayak üzerinde yavaş ve zarif döner, gözlerini huzurla kapatır'}),
 ottoman('cat_ottoman_palace_guard','Saray Muhafızı','Kararlı, koruyucu','Koyu gri kedi, stilize metal başlık, altın işlemeli zırh, küçük mızrak ve pelerin.',
  {fur:'#5a5c63',accent:'#8c8f96',eyes:['#e0b54c','#e0b54c']},['guard_helmet','armor_gold','small_spear','dark_cape'],{id:'guard_stance',label:'Nöbet tutar, kalkanını yanında tutar'}),
 ottoman('cat_ottoman_guild_master','Lonca Ustası','Çalışkan, cömert','Turuncu tekir, kahverengi çalışma başlığı, deri önlük ve alet çantası.',
  {fur:'#e08a3c',accent:'#a85a22',eyes:['#6bb05c','#6bb05c']},['work_cap','leather_apron','tool_bag','small_lantern'],{id:'craft_work',label:'El işi yapar, aletlerini düzenler'},'craft_sparks'),
]

export const CAT_INDEX=Object.fromEntries(PREMIUM_CATS.map(c=>[c.id,c]))
export const COLLECTION_INDEX=Object.fromEntries(CAT_COLLECTIONS.map(c=>[c.id,c]))
export const catsIn=collectionId=>PREMIUM_CATS.filter(c=>c.collection===collectionId)
export const isKnownCat=id=>id===FREE_CAT||!!CAT_INDEX[id]
// Bir premium kedinin tek başına fiyatı (kuruş): kedinin kendi `price` alanı, yoksa koleksiyonun catPrice'ı.
export const catPrice=id=>{const cat=CAT_INDEX[id];if(!cat)return null;return Number.isInteger(cat.price)?cat.price:COLLECTION_INDEX[cat.collection].catPrice}
// Koleksiyondaki kedilerin tek tek toplam fiyatı (paket tasarrufunu göstermek için).
export const collectionSinglesTotal=collectionId=>catsIn(collectionId).reduce((sum,c)=>sum+catPrice(c.id),0)
// "…99" ile biten en yakın üst fiyat (kuruş): 6666 → 6699, 7999 → 7999.
export const roundUp99=kurus=>Math.max(99,Math.ceil((kurus-99)/100)*100+99)
// Kalan paketin fiyatı: ceil(paket × kalan / toplam), …99'a yukarı yuvarlanır; ama kalan kedileri tek tek
// almaktan asla pahalı olamaz. Tek fiyatlar kediye göre değişebildiği için tavan, en ucuz `remaining`
// kedinin toplamıdır (hiçbir kombinasyonda tek tek toplamı aşmaz; tek fiyatlar eşitse birebir aynıdır).
export function remainingPackPrice(collectionId,remaining){
 const c=COLLECTION_INDEX[collectionId],cats=catsIn(collectionId);if(!c||!Number.isInteger(remaining)||remaining<1||remaining>cats.length)return null
 const cap=cats.map(cat=>catPrice(cat.id)).sort((a,b)=>a-b).slice(0,remaining).reduce((sum,p)=>sum+p,0)
 return Math.min(roundUp99(Math.ceil(c.price*remaining/cats.length)),cap)
}
// Önceden hesaplanmış tablo: PACK_PRICES[koleksiyon][kalanKediSayısı] = kuruş. [0] = null (tamamlandı, satılmaz).
// Kurallar (scripts/shop-rules.mjs) aynı tabloyu iç içe koşullarla birebir uygular.
export const PACK_PRICES=Object.fromEntries(CAT_COLLECTIONS.map(c=>[c.id,catsIn(c.id).map((_,i)=>remainingPackPrice(c.id,i)).concat(remainingPackPrice(c.id,catsIn(c.id).length))]))
