// Each selection changes a piece of the same Godot rig or its material.
export const AVATAR_OPTIONS = {
  gender: [['female','Kadın'],['male','Erkek']],
  beard: [['none','Sakalsız'],['stubble','Kirli sakal'],['mustache','Bıyık'],['full','Tam sakal']],
  skin: [['peach','Açık şeftali','#f2c5a7'],['gold','Sıcak bej','#dba47b'],['bronze','Bronz','#b67b59'],['umber','Koyu kahve','#805240']],
  eyes: [['hazel','Ela','#7b5443'],['green','Yeşil','#527865'],['blue','Mavi','#547e9a'],['brown','Kahve','#4b3b39']],
  hair: [['sweep','Yana taralı'],['bob','Küt'],['curls','Kıvırcık'],['bun','Topuz'],['buzz','Kısa tıraş'],['quiff','Hacimli kısa saç'],['braid','Örgü']],
  hairColor: [['chestnut','Kestane','#5b3d37'],['black','Siyah','#332d32'],['auburn','Kızıl','#985946'],['golden','Altın','#d4a06c'],['lavender','Lavanta','#8d789d']],
  brows: [['soft','Yumuşak'],['straight','Düz'],['arched','Kavisli']],
  face: [['smile','Gülümseyen'],['calm','Sakin'],['curious','Meraklı']],
  top: [['knit','Kazak'],['tee','Tişört'],['hoodie','Kapüşonlu'],['jacket','Ceket'],['cardigan','Hırka']],
  topColor: [['rose','Gül kurusu','#af6976'],['sage','Adaçayı','#7d9b80'],['milk','Krem','#e6d8be'],['sky','Gök mavisi','#88a9bf'],['lilac','Leylak','#a994bd']],
  bottom: [['denim','Pantolon','#62738a'],['linen','Keten pantolon','#b7a18b'],['shorts','Şort','#a291a3'],['cargo','Kargo pantolon','#788373'],['skirt','Pileli etek','#a77c88']],
  shoes: [['cream','Krem spor ayakkabı','#ebe0cc'],['berry','Bordo ayakkabı','#875661'],['moss','Yeşil ayakkabı','#687d71']],
  pajamas: [['none','Günlük kıyafet'],['moon','Ay pijaması','#aaa0c5'],['leaf','Yaprak pijaması','#9fb39a']],
  glasses: [['none','Gözlüksüz'],['round','Yuvarlak'],['oval','Oval']],
  hat: [['none','Şapkasız'],['beanie','Bere'],['cap','Kep']],
  accessory: [['none','Aksesuarsız'],['scarf','Atkı'],['pendant','Kolye'],['earrings','Küpe'],['watch','Saat'],['ribbon','Saç tokası']],
}

const EXCLUSIVE = {
  female: {hair:['bob','bun','braid'],top:['cardigan'],bottom:['skirt'],accessory:['earrings','ribbon']},
  male: {hair:['buzz','quiff'],top:['jacket'],bottom:['cargo'],accessory:['watch'],beard:['stubble','mustache','full']},
}

export function avatarChoices(field, gender) {
  const other = gender === 'male' ? 'female' : 'male'
  const excluded = EXCLUSIVE[other][field] || []
  return AVATAR_OPTIONS[field].filter(([id]) => !excluded.includes(id))
}

export function defaultAvatar(partner = false) {
  const look = Object.fromEntries(Object.entries(AVATAR_OPTIONS).map(([field, choices]) => [field, choices[0][0]]))
  return partner ? {...look, hair:'bob', topColor:'sage', eyes:'green', shoes:'moss'} : look
}

const MALE_DEFAULTS = {hair:'quiff', top:'jacket', bottom:'cargo', accessory:'watch'}

export function withAvatarGender(look, gender) {
  const defaults = defaultAvatar()
  return Object.fromEntries(Object.keys(AVATAR_OPTIONS).map(field => {
    if (field === 'gender') return [field, gender]
    const choices = avatarChoices(field, gender)
    if (gender === 'male' && look.gender !== 'male' && MALE_DEFAULTS[field] && look[field] === defaults[field]) {
      return [field, MALE_DEFAULTS[field]]
    }
    return [field, choices.some(([id]) => id === look[field]) ? look[field] :
      (gender === 'male' && MALE_DEFAULTS[field]) || choices[0][0]]
  }))
}

export function validAvatar(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const legacy = !Object.hasOwn(input, 'gender') && !Object.hasOwn(input, 'beard')
  const gender = legacy ? 'female' : input.gender
  if (!['female','male'].includes(gender)) return false
  const fields = Object.keys(AVATAR_OPTIONS).filter(field => !legacy || !['gender','beard'].includes(field))
  return Object.keys(input).length === fields.length &&
    fields.every(field => avatarChoices(field, gender).some(([id]) => id === input[field]))
}

export function lookOf(record) {
  if (!record || typeof record !== 'object') return null
  const look = Object.fromEntries(Object.keys(AVATAR_OPTIONS).filter(field => Object.hasOwn(record,field)).map(field => [field, record[field]]))
  if (!validAvatar(look)) return null
  return {gender:'female',beard:'none',...look}
}

export function avatarPalette(input, partner) {
  const defaults = defaultAvatar(partner)
  return Object.fromEntries(Object.entries(AVATAR_OPTIONS).flatMap(([field, choices]) => {
    const [id,,color] = choices.find(([option]) => option === input?.[field]) ||
      choices.find(([option]) => option === defaults[field])
    return color ? [[field,id],[field+'Paint',color]] : [[field,id]]
  }))
}
