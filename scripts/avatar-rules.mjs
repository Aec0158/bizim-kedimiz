// Generates the rooms/$roomId/avatars subtree: each member's own chibi look for the house.
// Only the member writes their own entry; every field must be one of the AVATAR_OPTIONS ids,
// the version only grows and updatedAt is the server time. Fields added after the first version
// (and the first version's single `accessory`) are optional, so records saved earlier stay valid.
// Idempotent: run again after changing AVATAR_OPTIONS.  Usage: node scripts/avatar-rules.mjs
import {readFileSync,writeFileSync} from 'node:fs'
import {AVATAR_OPTIONS,LEGACY_OPTIONS,REQUIRED_FIELDS,avatarChoices} from '../functions/world/appearance.js'
const file=new URL('../database.rules.json',import.meta.url),rules=JSON.parse(readFileSync(file))
const room=rules.rules.rooms.$roomId
const R="root.child('rooms').child($roomId)"
const member=`auth != null && (${R}.child('members/ownerUid').val() == auth.uid || ${R}.child('members/partnerUid').val() == auth.uid)`
const currentAvatar=`(${R}.child('members/ownerUid').val() == $uid || ${R}.child('members/partnerUid').val() == $uid)`
const fields=Object.keys(AVATAR_OPTIONS)
const allowed=(choices,path)=>choices.map(([id])=>`${path} == '${id}'`).join(' || ')
const genderFields=fields.filter(field=>avatarChoices(field,'male').length!==AVATAR_OPTIONS[field].length||avatarChoices(field,'female').length!==AVATAR_OPTIONS[field].length)
const genderConstraints=gender=>genderFields.map(field=>{
 const value=`newData.child('${field}').val()`
 const optional=!REQUIRED_FIELDS.includes(field)
 return `(${optional?`!newData.child('${field}').exists() || `:''}${allowed(avatarChoices(field,gender),value)})`
}).join(' && ')
const schema=`((!newData.child('gender').exists() && !newData.child('beard').exists() || newData.child('gender').val() == 'female' && newData.child('beard').exists()) && ${genderConstraints('female')} || newData.child('gender').val() == 'male' && newData.child('beard').exists() && ${genderConstraints('male')})`
const version="newData.child('version').val()"
room.avatars={
 '$uid':{
  '.read':`${member} && ${currentAvatar}`,
  '.write':`${member} && auth.uid == $uid`,
  '.validate':`newData.hasChildren([${[...REQUIRED_FIELDS,'version','updatedAt'].map(f=>`'${f}'`).join(', ')}]) && ${schema} && newData.child('version').isNumber() && ${version} % 1 == 0 && ${version} >= 1 && ${version} <= 1000000000 && (!data.exists() || ${version} > data.child('version').val()) && newData.child('updatedAt').val() == now`,
  ...Object.fromEntries([...Object.entries(AVATAR_OPTIONS),...Object.entries(LEGACY_OPTIONS)].map(([field,choices])=>[field,{'.validate':allowed(choices,'newData.val()')}])),
  version:{},
  updatedAt:{},
  '$other':{'.validate':false},
 },
}
// A room is created without avatars; each member writes their own afterwards.
if(!room['.write'].includes("!newData.child('avatars').exists()"))room['.write']+=" && !newData.child('avatars').exists()"
writeFileSync(file,JSON.stringify(rules,null,2)+'\n')
