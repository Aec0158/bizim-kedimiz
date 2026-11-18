import {compactVideo} from './chatVideo.js'
import {db} from './firebase.js'
import {ref,get,set,update,runTransaction,serverTimestamp} from 'firebase/database'
import {splitMedia,MEDIA_SLOTS} from './chatModel.js'
import {preparePhoto} from './Album.jsx'
const VIDEO_TYPES=['video/mp4','video/webm','video/quicktime','video/3gpp']
const EXT_TYPES={mov:'video/quicktime',qt:'video/quicktime',mp4:'video/mp4',webm:'video/webm','3gp':'video/3gpp','3gpp':'video/3gpp',heic:'image/heic',heif:'image/heif',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}
export async function prepareAttachment(file) {
 const ext=(file.name.split('.').pop()||'').toLowerCase(),type=file.type||EXT_TYPES[ext]||''
 if(type.startsWith('image/'))return {content:await preparePhoto(file,{anyImage:true}),mime:'image/jpeg'}
 if(!VIDEO_TYPES.includes(type))throw new Error('Fotoğraf veya video seç.')
 const source=file.type?file:new File([file],file.name,{type}),url=URL.createObjectURL(source),video=document.createElement('video');video.preload='metadata';video.src=url
 try{await new Promise((resolve,reject)=>{video.onloadedmetadata=resolve;video.onerror=()=>reject(new Error('Video okunamadı.'))});if(!Number.isFinite(video.duration)||video.duration>30)throw new Error('Video en fazla 30 saniye olabilir.');const prepared=source.size>6*1024*1024||!['video/mp4','video/webm'].includes(type)?await compactVideo(video):source;if(prepared.size>6*1024*1024)throw new Error('Sıkıştırılmış video da çok büyük; daha kısa video çek veya seç.');const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(prepared)});splitMedia(content);return {content,mime:prepared.type||type,duration:video.duration}}finally{video.src='';URL.revokeObjectURL(url)}
}
export async function sendChatItem(room,uid,name,item,progress) {
 const base=`rooms/${room}`,messages=(await get(ref(db,`${base}/messages`))).val()||{}
 // Stable client token makes retry after an uncertain acknowledgement idempotent.
 if(Object.values(messages).some(m=>m.clientId===item.id))return
 const slot=Array.from({length:500},(_,i)=>String(i)).find(i=>!messages[i]);if(!slot)throw new Error('Not alanı dolu; eski bir notunu sil.')
 let mediaSlot
 if(item.media){
  const chunks=splitMedia(item.media.content),index=(await get(ref(db,`${base}/mediaIndex`))).val()||{}
  mediaSlot=Object.keys(index).find(k=>index[k].token===item.id)
  if(mediaSlot===undefined){
   for(let i=0;i<MEDIA_SLOTS;i++){
    if(index[i])continue
    const result=await runTransaction(ref(db,`${base}/mediaIndex/${i}`),current=>current||{sender:uid,recipient:item.recipient,token:item.id,mime:item.media.mime,size:item.media.content.length,count:chunks.length,once:!!item.once,ready:false,at:serverTimestamp()})
    if(result.snapshot.val()?.token===item.id){mediaSlot=String(i);break}
   }
  }
  if(mediaSlot===undefined)throw new Error('Medya kotası dolu. Kendi eski medyanı temizle.')
  if(!index[mediaSlot]?.ready)for(let i=0;i<chunks.length;i++){await set(ref(db,`${base}/media/${mediaSlot}/chunks/${i}`),chunks[i]);progress(Math.round((i+1)/chunks.length*95))}
  await update(ref(db,`${base}/mediaIndex/${mediaSlot}`),{ready:true})
 }
 const msg={text:item.text|| (item.once?'Tek görüntülemelik medya':item.media?.mime.startsWith('video/')?'Video':'Fotoğraf'),sender:name,senderUid:uid,at:serverTimestamp(),clientId:item.id,...(mediaSlot===undefined?{}:{mediaId:mediaSlot,mediaToken:item.id})}
 await update(ref(db,base),{[`messages/${slot}`]:msg,[`messageTimes/${uid}`]:serverTimestamp()});progress(100)
}
export async function removeMedia(room,id){await update(ref(db,`rooms/${room}`),{[`media/${id}`]:null,[`mediaIndex/${id}`]:null})}
export async function loadMedia(room,id,meta,progress){
 if(meta.once){const result=await runTransaction(ref(db,`rooms/${room}/mediaIndex/${id}/openedAt`),current=>current===null?serverTimestamp():undefined);if(!result.committed)throw new Error('Bu medya zaten açıldı.')}
 let content=''
 for(let i=0;i<meta.count;i++){content+=(await get(ref(db,`rooms/${room}/media/${id}/chunks/${i}`))).val()||'';progress(Math.round((i+1)/meta.count*100))}
 if(content.length!==meta.size)throw new Error('Medya eksik; tekrar deneyin.')
 return content
}
// IndexedDB retains pending uploads across reloads without localStorage's small quota.
async function queueDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open('bizim-chat-outbox',1);r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function outbox(action,value){const store=await queueDb();try{return await new Promise((resolve,reject)=>{const tx=store.transaction('items',action==='getAll'?'readonly':'readwrite'),r=tx.objectStore('items')[action](value);tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error)})}finally{store.close()}}
