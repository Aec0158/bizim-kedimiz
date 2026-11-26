// Each member's own chibi character for the normal (non-shared) house. The look uses the same
// AVATAR_OPTIONS ids as the shared world, so the Godot rig (player_avatar.gd) dresses it unchanged.
// Stored at rooms/{room}/avatars/{uid} = {...look, version, updatedAt}; see scripts/avatar-rules.mjs.
import {AVATAR_OPTIONS,defaultAvatar,validAvatar,avatarPalette} from '../functions/world/appearance.js'
import {freeFloor,facing} from '../functions/world/navigation.js'
export {AVATAR_OPTIONS,defaultAvatar,validAvatar,avatarPalette}

export const AVATAR_FIELDS=Object.freeze(Object.keys(AVATAR_OPTIONS))
export const CHARACTER_TABS=Object.freeze([
 ['hair','Saç',['hair','hairColor']],
 ['face','Yüz',['skin','eyes','brows','face']],
 ['outfit','Kıyafet',['top','topColor','bottom','shoes','pajamas']],
 ['extras','Aksesuar',['glasses','hat','accessory']],
])
export const FIELD_TITLES=Object.freeze({skin:'Ten rengi',eyes:'Göz rengi',brows:'Kaş',face:'İfade',hair:'Saç modeli',hairColor:'Saç rengi',
 top:'Üst',topColor:'Üst rengi',bottom:'Alt',shoes:'Ayakkabı',pajamas:'Pijama',glasses:'Gözlük',hat:'Şapka',accessory:'Takı ve aksesuar'})
export const WAVE_MS=2600
export const DRAFT_KEY='bizim-character-draft'

export function optionColor(field,id){
 return AVATAR_OPTIONS[field]?.find(([option])=>option===id)?.[2]||''
}

/** The look inside a stored record, or null when it is missing or not fully valid. */
export function lookOf(record){
 if(!record||typeof record!=='object')return null
 const look=Object.fromEntries(AVATAR_FIELDS.map(field=>[field,record[field]]))
 return validAvatar(look)?look:null
}

/** The next stored record: the whole look, a version one above the previous and the save time. */
export function avatarRecord(look,previousVersion=0,updatedAt=Date.now()){
 if(!validAvatar(look))throw new Error('Karakter seçimleri geçersiz.')
 const version=Math.max(0,Math.floor(Number(previousVersion)||0))+1
 return {...Object.fromEntries(AVATAR_FIELDS.map(field=>[field,look[field]])),version,updatedAt}
}

/** A random but tidy look: everyday clothes most of the time, accessories now and then. */
export function randomAvatar(random=Math.random){
 const pick=list=>list[Math.min(list.length-1,Math.floor(random()*list.length))][0]
 const look=Object.fromEntries(AVATAR_FIELDS.map(field=>[field,pick(AVATAR_OPTIONS[field])]))
 for(const [field,keep] of [['pajamas',.18],['glasses',.45],['hat',.4],['accessory',.55]]){
  if(random()>keep)look[field]='none'
 }
 return look
}

export function sameLook(a,b){
 return !!a&&!!b&&AVATAR_FIELDS.every(field=>a[field]===b[field])
}

export function readDraft(storage=globalThis.localStorage){
 try{const look=JSON.parse(storage?.getItem(DRAFT_KEY)||'null');return validAvatar(look)?look:null}catch{return null}
}
export function writeDraft(look,storage=globalThis.localStorage){
 try{if(look&&validAvatar(look))storage?.setItem(DRAFT_KEY,JSON.stringify(look));else storage?.removeItem(DRAFT_KEY)}catch{}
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
