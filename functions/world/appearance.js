// Each selection changes a piece of the same Godot rig (godot/player_avatar.gd) or its material,
// and the flat portrait (src/CharacterPortrait.jsx). The first id of every field is its default
// and draws exactly what older looks drew, so a record saved before a field existed looks the same.
const CLOTH = [
  ['rose','Gül kurusu','#af6976'],['sage','Adaçayı','#7d9b80'],['milk','Krem','#e6d8be'],['sky','Gök mavisi','#88a9bf'],
  ['lilac','Leylak','#a994bd'],['mustard','Hardal','#d2a24c'],['coral','Mercan','#e08a72'],['navy','Lacivert','#4d5d7e'],
  ['charcoal','Füme','#5c5a62'],['peach','Şeftali','#efb898'],['mint','Nane','#a6d4bf'],['berry','Böğürtlen','#8b4a68'],
  ['butter','Tereyağı','#f1dc94'],['white','Beyaz','#f6f1e8'],
]

export const AVATAR_OPTIONS = {
  gender: [['female','Kadın'],['male','Erkek']],
  // Vücut
  skin: [['peach','Açık şeftali','#f2c5a7'],['gold','Sıcak bej','#dba47b'],['bronze','Bronz','#b67b59'],['umber','Koyu kahve','#805240'],
    ['porcelain','Porselen','#f3d5be'],['olive','Zeytin','#c8a074'],['caramel','Karamel','#9c6646'],['deep','Kakao','#5f3b2e']],
  build: [['average','Orta'],['slim','İnce'],['sturdy','Dolgun']],
  height: [['medium','Orta boy'],['short','Kısa'],['tall','Uzun']],
  head: [['round','Yuvarlak'],['oval','Oval'],['wide','Geniş']],
  // Yüz
  faceShape: [['soft','Yuvarlak'],['heart','Kalp'],['square','Köşeli'],['chubby','Tombul']],
  eyes: [['hazel','Ela','#7b5443'],['green','Yeşil','#527865'],['blue','Mavi','#547e9a'],['brown','Kahve','#4b3b39'],
    ['gray','Gri','#7d8794'],['amber','Kehribar','#b07a3a'],['black','Siyah','#2f2a2e'],['teal','Turkuaz','#3f8a8c'],
    ['violet','Mor','#7c62a3'],['pink','Pembe','#c0708e']],
  eyeShape: [['round','Boncuk'],['almond','Badem'],['sleepy','Uykulu'],['sparkle','Parıltılı']],
  eyeSize: [['medium','Orta'],['small','Küçük'],['large','Kocaman']],
  brows: [['soft','Yumuşak'],['straight','Düz'],['arched','Kavisli'],['thick','Kalın'],['thin','İnce'],['raised','Şaşkın']],
  nose: [['button','Düğme'],['tiny','Minik'],['pointy','Sivri'],['snub','Kalkık']],
  face: [['smile','Gülümseyen'],['calm','Sakin'],['curious','Meraklı'],['grin','Kahkaha'],['cat','Kedi ağzı'],['tongue','Dil çıkaran'],['shy','Utangaç']],
  cheeks: [['soft','Hafif allık'],['none','Allıksız'],['rosy','Pembe yanak']],
  freckles: [['none','Çilsiz'],['light','Hafif çil'],['many','Bol çil']],
  mole: [['none','Bensiz'],['cheek','Yanakta ben'],['lip','Dudak üstü ben'],['eye','Göz altı ben']],
  // Sakal ve makyaj
  beard: [['none','Sakalsız'],['stubble','Kirli sakal'],['mustache','Bıyık'],['full','Tam sakal'],['goatee','Keçi sakalı'],['short','Kısa sakal'],['handlebar','Kıvrık bıyık']],
  beardColor: [['same','Saçla aynı'],['black','Siyah','#2c272b'],['darkbrown','Koyu kahve','#47312b'],['chestnut','Kestane','#6a463b'],
    ['ginger','Bakır','#b0653c'],['blond','Sarı','#cfa874'],['gray','Kır','#8e8a86']],
  lips: [['none','Doğal'],['rose','Gül','#c9727f'],['coral','Mercan','#de7a68'],['berry','Böğürtlen','#a2445c'],['plum','Erik','#7d3f5e'],['nude','Nude','#c48e7f']],
  makeup: [['none','Makyajsız'],['liner','Eyeliner'],['shadow','Pembe far'],['glitter','Simli far'],['lashes','Uzun kirpik']],
  // Saç
  hair: [['sweep','Yana taralı'],['bob','Küt'],['curls','Kıvırcık'],['bun','Topuz'],['buzz','Kısa tıraş'],['quiff','Hacimli kısa saç'],['braid','Örgü'],
    ['ponytail','At kuyruğu'],['long','Uzun düz'],['wavy','Dalgalı'],['afro','Afro'],['pigtails','İki kuyruk'],['bangs','Kâküllü'],['messy','Dağınık'],
    ['pixie','Pixie'],['twinbuns','İkiz topuz'],['sidepart','Yandan ayrık'],['undercut','Yanları kısa'],['manbun','Erkek topuzu'],['mohawk','Mini mohawk'],
    ['spiky','Dikleştirilmiş'],['curtain','Ortadan ayrık'],['bald','Kel']],
  hairColor: [['chestnut','Kestane','#5b3d37'],['black','Siyah','#332d32'],['auburn','Kızıl','#985946'],['golden','Altın','#d4a06c'],['lavender','Lavanta','#8d789d'],
    ['darkbrown','Koyu kahve','#3f2b27'],['blonde','Sarı','#e3c48a'],['platinum','Platin','#ece1cc'],['ginger','Bakır','#c2703f'],['silver','Gümüş','#b9b4b6'],
    ['pink','Pastel pembe','#e8a7bb'],['mint','Nane','#9ccfbc'],['sky','Bebek mavisi','#9fc1e3'],['navy','Gece mavisi','#4c5f8f'],['cherry','Vişne','#8a3046']],
  hairAccent: [['none','Tek renk'],['platinum','Platin uçlar','#f3ead8'],['golden','Altın uçlar','#e4b36e'],['pink','Pembe uçlar','#efa3bd'],
    ['mint','Nane uçlar','#9fdcc4'],['sky','Mavi uçlar','#94c2ec'],['lavender','Lavanta uçlar','#b49ad0'],['cherry','Vişne uçlar','#b0405c']],
  // Kıyafet
  top: [['knit','Kazak'],['tee','Tişört'],['hoodie','Kapüşonlu'],['jacket','Ceket'],['cardigan','Hırka'],['shirt','Gömlek'],['dress','Elbise'],
    ['overalls','Salopet'],['turtleneck','Balıkçı yaka'],['blouse','Fırfırlı bluz'],['polo','Polo yaka'],['vest','Süveter yelek']],
  topColor: CLOTH,
  topPattern: [['plain','Düz'],['stripes','Çizgili'],['dots','Puantiyeli'],['check','Kareli']],
  outer: [['none','Dış giyim yok'],['coat','Kaban','#a8805f'],['puffer','Şişme mont','#7f97b8'],['raincoat','Yağmurluk','#e6c25a'],
    ['denim','Kot ceket','#6d84a3'],['apron','Mutfak önlüğü','#e9dcc6']],
  bottom: [['denim','Pantolon','#62738a'],['linen','Keten pantolon','#b7a18b'],['shorts','Şort','#a291a3'],['cargo','Kargo pantolon','#788373'],
    ['skirt','Pileli etek','#a77c88'],['longskirt','Uzun etek','#8e9fb8'],['leggings','Tayt','#4a4550'],['wide','Bol paça','#c9b49a'],
    ['joggers','Eşofman altı','#8a8f9c'],['chinos','Kumaş pantolon','#9c8566'],['bermuda','Bermuda','#7d9b9a']],
  bottomColor: [['auto','Kendi rengi'],...CLOTH],
  shoeStyle: [['sneakers','Spor ayakkabı'],['boots','Bot'],['slippers','Ev terliği'],['sandals','Sandalet'],['loafers','Makosen'],['flats','Babet']],
  shoes: [['cream','Krem','#ebe0cc'],['berry','Bordo','#875661'],['moss','Yosun','#687d71'],['black','Siyah','#3d3a40'],
    ['sky','Mavi','#88a9bf'],['mustard','Hardal','#d2a24c'],['pink','Pembe','#e3a6b4']],
  pajamas: [['none','Günlük kıyafet'],['moon','Ay pijaması','#aaa0c5'],['leaf','Yaprak pijaması','#9fb39a'],['stars','Yıldız pijaması','#8fa7c9'],
    ['hearts','Kalpli pijama','#e8a9b5'],['catsuit','Kedi tulumu','#e9b67e']],
  // Aksesuar
  hat: [['none','Şapkasız'],['beanie','Bere'],['cap','Kep'],['beret','Fransız beresi'],['bucket','Balıkçı şapka'],['sunhat','Hasır şapka'],
    ['kitty','Kedi kulaklı bere'],['crown','Minik taç']],
  hatColor: [['auto','Kıyafetle uyumlu'],...CLOTH],
  headband: [['none','Taçsız'],['ribbon','Saç tokası'],['catears','Kedi kulağı taç'],['flowers','Çiçek tacı'],['headphones','Kulaklık'],['clip','Yıldız toka']],
  glasses: [['none','Gözlüksüz'],['round','Yuvarlak'],['oval','Oval'],['square','Kare'],['cateye','Kedi gözü'],['sun','Güneş gözlüğü'],['heart','Kalp']],
  ears: [['none','Küpesiz'],['studs','Altın küpe'],['hoops','Halka küpe'],['pearls','İnci küpe'],['stars','Yıldız küpe']],
  neck: [['none','Boyun boş'],['scarf','Atkı'],['pendant','Kolye'],['pearls','İnci kolye'],['bandana','Fular'],['bowtie','Papyon']],
  wrist: [['none','Bilek boş'],['watch','Saat'],['bracelet','Bileklik'],['beads','Boncuk bileklik']],
  back: [['none','Çantasız'],['backpack','Sırt çantası'],['catpack','Kedi çanta'],['tote','Bez çanta']],
}

// Fields every stored look has had since the first version. The rest are optional: an older
// record without them reads as their defaults.
export const REQUIRED_FIELDS = Object.freeze(['skin','eyes','hair','hairColor','brows','face','top','topColor','bottom','shoes','pajamas','glasses','hat'])
// The first version kept one combined accessory; it now lives in its own slot.
export const LEGACY_OPTIONS = Object.freeze({accessory:[['none'],['scarf'],['pendant'],['earrings'],['watch'],['ribbon']]})
const LEGACY_ACCESSORY = {scarf:['neck','scarf'],pendant:['neck','pendant'],earrings:['ears','studs'],watch:['wrist','watch'],ribbon:['headband','ribbon']}

const EXCLUSIVE = {
  female: {hair:['bob','bun','braid','ponytail','long','wavy','pigtails','bangs','pixie','twinbuns'],top:['cardigan','dress','blouse'],
    bottom:['skirt','longskirt','leggings'],shoeStyle:['flats']},
  male: {hair:['buzz','quiff','sidepart','undercut','manbun','mohawk','spiky','curtain','bald'],top:['jacket','polo','vest'],
    bottom:['cargo','chinos','bermuda'],beard:['stubble','mustache','full','goatee','short','handlebar'],
    beardColor:['black','darkbrown','chestnut','ginger','blond','gray']},
}

export function avatarChoices(field, gender) {
  const other = gender === 'male' ? 'female' : 'male'
  const excluded = EXCLUSIVE[other][field] || []
  return (AVATAR_OPTIONS[field] || LEGACY_OPTIONS[field] || []).filter(([id]) => !excluded.includes(id))
}

export function defaultAvatar(partner = false) {
  const look = Object.fromEntries(Object.entries(AVATAR_OPTIONS).map(([field, choices]) => [field, choices[0][0]]))
  return partner ? {...look, hair:'bob', topColor:'sage', eyes:'green', shoes:'moss'} : look
}

const MALE_DEFAULTS = {hair:'quiff', top:'jacket', bottom:'cargo'}

export function withAvatarGender(look, gender) {
  const defaults = defaultAvatar()
  const source = lookOf(look) || {...defaults, ...look}
  return Object.fromEntries(Object.keys(AVATAR_OPTIONS).map(field => {
    if (field === 'gender') return [field, gender]
    const choices = avatarChoices(field, gender)
    if (gender === 'male' && source.gender !== 'male' && MALE_DEFAULTS[field] && source[field] === defaults[field]) {
      return [field, MALE_DEFAULTS[field]]
    }
    return [field, choices.some(([id]) => id === source[field]) ? source[field] :
      (gender === 'male' && MALE_DEFAULTS[field]) || choices[0][0]]
  }))
}

export function validAvatar(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const legacy = !Object.hasOwn(input, 'gender') && !Object.hasOwn(input, 'beard')
  const gender = legacy ? 'female' : input.gender
  if (!['female','male'].includes(gender)) return false
  if (!legacy && !Object.hasOwn(input, 'beard')) return false
  if (!REQUIRED_FIELDS.every(field => Object.hasOwn(input, field))) return false
  return Object.keys(input).every(field => (Object.hasOwn(AVATAR_OPTIONS, field) || Object.hasOwn(LEGACY_OPTIONS, field)) &&
    avatarChoices(field, gender).some(([id]) => id === input[field]))
}

/** Moves the first version's single accessory into its own slot, unless that slot is already set. */
function migrate(look) {
  const next = {...look}
  const moved = LEGACY_ACCESSORY[next.accessory]
  if (moved && !Object.hasOwn(look, moved[0])) next[moved[0]] = moved[1]
  delete next.accessory
  return next
}

/** The complete current look stored in a record (old records gain the new defaults), or null. */
export function lookOf(record) {
  if (!record || typeof record !== 'object') return null
  const known = [...Object.keys(AVATAR_OPTIONS), ...Object.keys(LEGACY_OPTIONS)]
  const look = Object.fromEntries(known.filter(field => Object.hasOwn(record,field)).map(field => [field, record[field]]))
  if (!validAvatar(look)) return null
  return {...defaultAvatar(), gender:'female', beard:'none', ...migrate(look)}
}

export function avatarPalette(input, partner) {
  const defaults = defaultAvatar(partner)
  const look = input && typeof input === 'object' ? migrate(input) : {}
  return Object.fromEntries(Object.entries(AVATAR_OPTIONS).flatMap(([field, choices]) => {
    const [id,,color] = choices.find(([option]) => option === look[field]) ||
      choices.find(([option]) => option === defaults[field])
    return color ? [[field,id],[field+'Paint',color]] : [[field,id]]
  }))
}
