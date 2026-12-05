import { initializeApp } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import { getAuth } from 'firebase-admin/auth'
import { getMessaging } from 'firebase-admin/messaging'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onValueCreated } from 'firebase-functions/v2/database'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { removePersonalData, needsReminder } from './lifecycle.js'
export { sharedHomeCommand, sharedHomeDisconnect, sharedHomeLayout } from './world/backend.js'
initializeApp()
const options={region:'europe-west1',maxInstances:3}
function authenticated(request, recent=false){if(!request.auth)throw new HttpsError('unauthenticated','Giriş yapmalısın.');if(recent&&(!Number.isFinite(Number(request.auth.token.auth_time))||Date.now()/1000-Number(request.auth.token.auth_time)>300))throw new HttpsError('failed-precondition','Güvenlik için çıkış yapıp yeniden giriş yaptıktan sonra tekrar dene.');return request.auth.uid}
async function sendTo(uid, roomId, title, body, kind){
 const db=getDatabase(), preference=(await db.ref(`pushPreferences/${uid}`).get()).val()
 if(!preference?.token || preference.room!==roomId) return
 const members=(await db.ref(`rooms/${roomId}/members`).get()).val()
 if(!members || !Object.values(members).includes(uid)) return
 const gate=db.ref(`notificationState/${roomId}/${uid}/${kind}`), now=Date.now(), interval=kind==='hunger'?21600000:60000
 const claimed=await gate.transaction(last=>last&&last>now-interval?undefined:now)
 if(!claimed.committed)return
 try {await getMessaging().send({token:preference.token,data:{title,body,room:roomId},webpush:{headers:{TTL:'3600',Urgency:'normal'}}})}
 catch(e){if(['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(e.code))await db.ref(`pushPreferences/${uid}`).transaction(current=>current?.token===preference.token?null:undefined);else throw e}
}
export const notifyNewNote=onValueCreated({...options,ref:'/rooms/{roomId}/messages/{messageId}'},async event=>{
 const roomId=event.params.roomId,note=event.data.val(),members=(await getDatabase().ref(`rooms/${roomId}/members`).get()).val()
 for(const uid of Object.values(members||{}))if(uid!==note.senderUid)await sendTo(uid,roomId,'Yeni bir notun var 💌','Partnerin ortak alanınıza bir not bıraktı.','note')
})
export const remindHungryPet=onSchedule({...options,timeoutSeconds:540,schedule:'every 60 minutes',timeZone:'Europe/Istanbul'},async()=>{
 const db=getDatabase();let cursor
 for(;;){let query=db.ref('rooms').orderByKey().limitToFirst(5);if(cursor)query=query.startAfter(cursor);const page=(await query.get()).val();if(!page)break
  const entries=Object.entries(page);for(const [roomId,room]of entries){if(needsReminder(room.pet,Date.now()))for(const uid of Object.values(room.members||{}))await sendTo(uid,roomId,'Minik dostunuz acıktı 🐾','Biraz mama ve sevgi zamanı.','hunger')}
  if(entries.length<5)break;cursor=entries.at(-1)[0]
 }
})
export const leaveRoom=onCall(options,async request=>{
 const uid=authenticated(request),roomId=request.data?.room
 if(typeof roomId!=='string'||!/^[A-Z0-9]{6,10}$/.test(roomId))throw new HttpsError('invalid-argument','Geçersiz oda.')
 const db=getDatabase(),ref=db.ref(`rooms/${roomId}`),room=(await ref.get()).val()
 if(!room||!Object.values(room.members||{}).includes(uid))throw new HttpsError('permission-denied','Bu odanın üyesi değilsin.')
 if(room.members.ownerUid===uid&&request.data?.confirm!=='DELETE_ROOM')throw new HttpsError('failed-precondition','Oda silme onayı gerekiyor.')
 await ref.transaction(current=>current&&Object.values(current.members||{}).includes(uid)?removePersonalData(current,uid):undefined)
 await db.ref(`pushPreferences/${uid}`).remove()
 if(room.members.ownerUid===uid){await db.ref(`userRooms/${uid}`).remove();await db.ref(`notificationState/${roomId}`).remove()}
 return {ok:true}
})
export const deleteMyAccount=onCall({...options,timeoutSeconds:540},async request=>{
 const uid=authenticated(request,true)
 if(request.data?.confirm!=='DELETE_ACCOUNT')throw new HttpsError('invalid-argument','Hesap silme onayı gerekiyor.')
 const db=getDatabase()
 // Query each indexed identity, including rooms where a removed member left content.
 const snapshots=await Promise.all(['members/ownerUid','members/partnerUid'].map(field=>db.ref('rooms').orderByChild(field).equalTo(uid).get()))
 const ids=new Set(snapshots.flatMap(s=>Object.keys(s.val()||{})))
 const history=(await db.ref(`userRoomHistory/${uid}`).get()).val()||{}
 Object.keys(history).forEach(id=>ids.add(id))
 // Include legacy rooms and previously revoked memberships, without exposing data to the client.
 let cursor
 for(;;){let query=db.ref('rooms').orderByKey().limitToFirst(5);if(cursor)query=query.startAfter(cursor);const page=(await query.get()).val();if(!page)break;const entries=Object.entries(page);for(const [id,room]of entries){if(Object.values(room.gifts || {}).some(slots=>Object.values(slots).some(gift=>gift?.sender===uid||gift?.recipient===uid)) || room.profiles?.[uid] || room.avatars?.[uid] || Object.values(room.messages||{}).some(v=>v?.senderUid===uid) || Object.values(room.memories||{}).some(v=>v?.uid===uid) || Object.values(room.careLog||{}).some(v=>v?.actorUid===uid) || Object.values(room.dailyAnswers||{}).some(v=>v?.[uid]))ids.add(id)}if(entries.length<5)break;cursor=entries.at(-1)[0]}

 for(const id of ids){await db.ref(`rooms/${id}`).transaction(room=>removePersonalData(room,uid,true));await db.ref(`notificationState/${id}/${uid}`).remove()}
 await db.ref().update({[`pushPreferences/${uid}`]:null,[`userRooms/${uid}`]:null,[`userRoomHistory/${uid}`]:null})
 await getAuth().deleteUser(uid)
 return {ok:true}
})
