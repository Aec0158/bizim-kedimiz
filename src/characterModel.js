// Each member's own chibi character for the normal (non-shared) house. The look uses the same
// AVATAR_OPTIONS ids as the shared world, so the Godot rig (player_avatar.gd) dresses it unchanged.
// Stored at rooms/{room}/avatars/{uid} = {...look, version, updatedAt}; see scripts/avatar-rules.mjs.
import {AVATAR_OPTIONS,defaultAvatar,validAvatar,avatarPalette,lookOf,avatarChoices,withAvatarGender} from '../functions/world/appearance.js'
import {freeFloor,facing} from '../functions/world/navigation.js'
export {AVATAR_OPTIONS,defaultAvatar,validAvatar,avatarPalette,lookOf,avatarChoices,withAvatarGender}

export const AVATAR_FIELDS=Object.freeze(Object.keys(AVATAR_OPTIONS))
// Saç comes first: the shared-home flow picks a hair style right after opening the editor.
export const CHARACTER_TABS=Object.freeze([
 ['hair','Saç',['hair','hairColor','hairAccent']],
 ['face','Yüz',['faceShape','eyes','eyeShape','eyeSize','brows','nose','face','cheeks','freckles','mole']],
 ['body','Vücut',['skin','build','height','head']],
 ['grooming','Makyaj',['beard','beardColor','lips','makeup']],
 ['outfit','Kıyafet',['top','topColor','topPattern','outer','bottom','bottomColor','shoeStyle','shoes','pajamas']],
 ['extras','Aksesuar',['hat','hatColor','headband','glasses','ears','neck','wrist','back']],
 ['presets','Hazır',[]],
])
export const FIELD_TITLES=Object.freeze({skin:'Ten rengi',build:'Vücut yapısı',height:'Boy',head:'Kafa şekli',
 faceShape:'Yüz hattı',eyes:'Göz rengi',eyeShape:'Göz şekli',eyeSize:'Göz boyu',brows:'Kaş',nose:'Burun',face:'İfade',cheeks:'Yanaklar',freckles:'Çiller',mole:'Ben',
 beard:'Sakal ve bıyık',beardColor:'Sakal rengi',lips:'Dudak rengi',makeup:'Göz makyajı',
 hair:'Saç modeli',hairColor:'Saç rengi',hairAccent:'Uç rengi',
 top:'Üst',topColor:'Üst rengi',topPattern:'Desen',outer:'Dış giyim',bottom:'Alt',bottomColor:'Alt rengi',shoeStyle:'Ayakkabı modeli',shoes:'Ayakkabı rengi',pajamas:'Pijama',
 hat:'Şapka',hatColor:'Şapka rengi',headband:'Taç ve toka',glasses:'Gözlük',ears:'Küpe',neck:'Boyun',wrist:'Bilek',back:'Çanta'})
// Pure colour choices are round swatches; styles (and coloured styles such as Şort) are labelled chips.
export const SWATCH_FIELDS=Object.freeze(['skin','eyes','hairColor','hairAccent','beardColor','lips','topColor','bottomColor','shoes','hatColor'])
// Fields that only mean something for one gender, hidden from the other one's editor.
export const GENDER_FIELDS=Object.freeze({beard:'male',beardColor:'male'})
// A hat covers the headband slot, so choosing one clears the other.
const HEAD_CONFLICTS={hat:'headband',headband:'hat'}
export function chooseOption(look,field,id){
 const next={...look,[field]:id}
 const other=HEAD_CONFLICTS[field]
 if(other&&id!=='none')next[other]='none'
 return next
}

// Hazır stiller: a whole outfit with matching hair and accessories. The member's body and face stay.
const OUTFIT_RESET={hairAccent:'none',topPattern:'plain',outer:'none',bottomColor:'auto',shoeStyle:'sneakers',pajamas:'none',
 hat:'none',hatColor:'auto',headband:'none',glasses:'none',ears:'none',neck:'none',wrist:'none',back:'none'}
export const AVATAR_PRESETS=Object.freeze({
 female:[
  ['bookworm','Kitap kurdu',{hair:'bun',hairColor:'chestnut',top:'cardigan',topColor:'sage',bottom:'longskirt',bottomColor:'milk',shoeStyle:'loafers',shoes:'berry',glasses:'round',neck:'pendant'}],
  ['picnic','Bahar pikniği',{hair:'wavy',hairColor:'golden',top:'dress',topColor:'butter',topPattern:'dots',shoeStyle:'flats',shoes:'pink',hat:'sunhat',hatColor:'coral',ears:'pearls'}],
  ['winter','Kış sabahı',{hair:'long',hairColor:'darkbrown',top:'turtleneck',topColor:'milk',outer:'puffer',bottom:'denim',shoeStyle:'boots',shoes:'black',hat:'beanie',hatColor:'rose',neck:'scarf'}],
  ['catlady','Kedi annesi',{hair:'pigtails',hairColor:'pink',hairAccent:'platinum',top:'hoodie',topColor:'lilac',bottom:'leggings',shoes:'cream',headband:'catears',ears:'stars',back:'catpack'}],
  ['sleepy','Pijama partisi',{hair:'messy',pajamas:'catsuit',shoeStyle:'slippers',shoes:'pink'}],
 ],
 male:[
  ['barista','Kahve sever',{hair:'sidepart',hairColor:'darkbrown',top:'shirt',topColor:'sky',topPattern:'check',outer:'apron',bottom:'chinos',shoeStyle:'loafers',shoes:'berry',wrist:'watch'}],
  ['gamer','Oyun gecesi',{hair:'messy',hairColor:'black',top:'hoodie',topColor:'navy',bottom:'joggers',bottomColor:'charcoal',shoes:'cream',headband:'headphones'}],
  ['hiker','Doğa yürüyüşü',{hair:'manbun',hairColor:'chestnut',top:'tee',topColor:'mustard',outer:'raincoat',bottom:'cargo',shoeStyle:'boots',shoes:'moss',back:'backpack',wrist:'bracelet'}],
  ['scholar','Kütüphane',{hair:'curtain',hairColor:'auburn',top:'vest',topColor:'mustard',bottom:'chinos',shoeStyle:'loafers',shoes:'black',glasses:'square',neck:'bowtie'}],
  ['catdad','Kedi babası',{hair:'curls',top:'knit',topColor:'peach',topPattern:'stripes',bottom:'denim',shoeStyle:'slippers',shoes:'mustard',headband:'catears'}],
 ],
})
/** The preset applied to a look: outfit, hair and accessories change; body, face and gender stay. */
export function applyPreset(look,preset){
 const base=lookOf(look)||defaultAvatar()
 return withAvatarGender({...base,...OUTFIT_RESET,...preset},base.gender)
}
export const WAVE_MS=2600

export function optionColor(field,id){
 return AVATAR_OPTIONS[field]?.find(([option])=>option===id)?.[2]||''
}

/** The next stored record: the whole look, a version one above the previous and the save time. */
export function avatarRecord(look,previousVersion=0,updatedAt=Date.now()){
 const clean=lookOf(look)
 if(!clean)throw new Error('Karakter seçimleri geçersiz.')
 const version=Math.max(0,Math.floor(Number(previousVersion)||0))+1
 return {...clean,version,updatedAt}
}

/** A random but tidy look: everyday clothes most of the time, extras and makeup now and then. */
const RARE=[['pajamas',.16],['glasses',.4],['hat',.35],['headband',.3],['outer',.3],['ears',.4],['neck',.35],['wrist',.35],['back',.2],
 ['freckles',.35],['mole',.2],['hairAccent',.22],['makeup',.3],['lips',.4]]
export function randomAvatar(random=Math.random,gender){
 const pick=list=>list[Math.min(list.length-1,Math.floor(random()*list.length))][0]
 const selectedGender=gender||pick(AVATAR_OPTIONS.gender)
 const look=Object.fromEntries(AVATAR_FIELDS.map(field=>[field,pick(avatarChoices(field,selectedGender))]))
 look.gender=selectedGender
 const male=selectedGender==='male'
 for(const [field,keep] of RARE){
  if(random()>(male&&['makeup','lips'].includes(field)?keep*.15:keep))look[field]='none'
 }
 if(male&&random()>.65)look.beard='none'
 for(const [field,keep] of [['beardColor',.35],['topPattern',.35],['bottomColor',.4],['hatColor',.4]])if(random()>keep)look[field]=AVATAR_OPTIONS[field][0][0]
 if(look.hat!=='none')look.headband='none'
 if(look.pajamas!=='none')look.outer='none'
 return look
}

export function sameLook(a,b){
 const first=lookOf(a),second=lookOf(b)
 return !!first&&!!second&&AVATAR_FIELDS.every(field=>first[field]===second[field])
}

const draftKey=account=>`bizim-character-draft-${account}`
export function readDraft(account,storage=globalThis.localStorage){
 try{const look=JSON.parse(storage?.getItem(draftKey(account))||'null');return lookOf(look)}catch{return null}
}
export function writeDraft(account,look,storage=globalThis.localStorage){
 if(look&&validAvatar(look))storage.setItem(draftKey(account),JSON.stringify(look))
 else storage.removeItem(draftKey(account))
}
const promptKey=(room,uid)=>`bizim-character-prompt-${room}-${uid}`
export function promptDismissed(room,uid,storage=globalThis.localStorage){
 try{return storage?.getItem(promptKey(room,uid))==='1'}catch{return false}
}
export function dismissPrompt(room,uid,storage=globalThis.localStorage){
 try{storage?.setItem(promptKey(room,uid),'1')}catch{}
}

// Where the characters stand: room-local floor units (Godot halves them). The inside camera looks
// from the front edge (z ≈ +5.6) towards the back wall, so both stand left and right of the middle,
// on open floor clear of furniture, slightly turned towards each other.
const EYE={x:.8,z:5.6}
const PREFERRED=[{x:-1.6,z:-.1},{x:1.5,z:.3}]
export function characterSpots(room,layouts,count=2){
 if(!layouts?.[room])return []
 const spots=[]
 for(let index=0;index<Math.min(count,PREFERRED.length);index++){
  const away=spots[0]||null
  const point=freeFloor(PREFERRED[index],room,layouts,{away,radius:1.7})
  if(!point)break
  const toEye=facing(point,EYE)
  const toOther=away?facing(point,away):facing(point,PREFERRED[1-index])
  const turn=Math.atan2(Math.sin(toOther-toEye),Math.cos(toOther-toEye))
  spots.push({x:point.x,z:point.z,rotation:toEye+Math.max(-.45,Math.min(.45,turn*.3))})
 }
 return spots
}

/**
 * Render data for Godot: who stands where in the focused room and how they look. order lists the
 * room's members (owner first), so both partners see the same arrangement.
 */
export function characterPlayers({avatars,order,room,layouts,preview,self}){
 const players={}
 const present=order.filter(uid=>uid&&(lookOf(avatars?.[uid])||(uid===self&&preview)))
 if(!present.length)return players
 const spots=characterSpots(room,layouts,2)
 order.forEach((uid,index)=>{
  const spot=spots[index]
  if(!spot||!present.includes(uid))return
  const stored=avatars?.[uid]
  const look=uid===self&&preview?preview:lookOf(stored)
  players[uid]={look:avatarPalette(look,index===1),appearanceVersion:Number(stored?.version)||0,room,
   x:spot.x,z:spot.z,y:0,rotation:spot.rotation,moving:false,state:'idle'}
 })
 return players
}

/** The same players, with a wave for whoever saved a new look in the last few seconds. */
export function withWaves(players,waves={},now=Date.now()){
 let next=players
 for(const [uid,player] of Object.entries(players||{})){
  const at=waves[uid]
  if(!at||now<at||now-at>=WAVE_MS)continue
  if(next===players)next={...players}
  next[uid]={...player,state:'wave',poseTime:(now-at)/1000}
 }
 return next
}
