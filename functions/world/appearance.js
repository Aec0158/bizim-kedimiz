// Each selection changes a piece of the same Godot rig or its material.
export const AVATAR_OPTIONS = {
  skin: [['peach','Açık şeftali','#f2c5a7'],['gold','Sıcak bej','#dba47b'],['bronze','Bronz','#b67b59'],['umber','Koyu kahve','#805240']],
  eyes: [['hazel','Ela','#7b5443'],['green','Yeşil','#527865'],['blue','Mavi','#547e9a'],['brown','Kahve','#4b3b39']],
  hair: [['sweep','Yana taralı'],['bob','Küt'],['curls','Kıvırcık'],['bun','Topuz']],
  hairColor: [['chestnut','Kestane','#5b3d37'],['black','Siyah','#332d32'],['auburn','Kızıl','#985946'],['golden','Altın','#d4a06c'],['lavender','Lavanta','#8d789d']],
  brows: [['soft','Yumuşak'],['straight','Düz'],['arched','Kavisli']],
  face: [['smile','Gülümseyen'],['calm','Sakin'],['curious','Meraklı']],
  top: [['knit','Kazak'],['tee','Tişört'],['hoodie','Kapüşonlu']],
  topColor: [['rose','Gül kurusu','#af6976'],['sage','Adaçayı','#7d9b80'],['milk','Krem','#e6d8be'],['sky','Gök mavisi','#88a9bf'],['lilac','Leylak','#a994bd']],
  bottom: [['denim','Pantolon','#62738a'],['linen','Keten pantolon','#b7a18b'],['shorts','Şort','#a291a3']],
  shoes: [['cream','Krem spor ayakkabı','#ebe0cc'],['berry','Bordo ayakkabı','#875661'],['moss','Yeşil ayakkabı','#687d71']],
  pajamas: [['none','Günlük kıyafet'],['moon','Ay pijaması','#aaa0c5'],['leaf','Yaprak pijaması','#9fb39a']],
  glasses: [['none','Gözlüksüz'],['round','Yuvarlak'],['oval','Oval']],
  hat: [['none','Şapkasız'],['beanie','Bere'],['cap','Kep']],
  accessory: [['none','Aksesuarsız'],['scarf','Atkı'],['pendant','Kolye'],['earrings','Küpe']],
}

export function defaultAvatar(partner = false) {
  const look = Object.fromEntries(Object.entries(AVATAR_OPTIONS).map(([field, choices]) => [field, choices[0][0]]))
  return partner ? {...look, hair:'bob', topColor:'sage', eyes:'green', shoes:'moss'} : look
}

export function validAvatar(input) {
  return input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === Object.keys(AVATAR_OPTIONS).length &&
    Object.entries(AVATAR_OPTIONS).every(([field, choices]) => choices.some(([id]) => id === input[field]))
}

export function lookOf(record) {
  if (!record || typeof record !== 'object') return null
  const look = Object.fromEntries(Object.keys(AVATAR_OPTIONS).map(field => [field, record[field]]))
  return validAvatar(look) ? look : null
}

export function avatarPalette(input, partner) {
  const defaults = defaultAvatar(partner)
  return Object.fromEntries(Object.entries(AVATAR_OPTIONS).flatMap(([field, choices]) => {
    const [id,,color] = choices.find(([option]) => option === input?.[field]) ||
      choices.find(([option]) => option === defaults[field])
    return color ? [[field,id],[field+'Paint',color]] : [[field,id]]
  }))
}
