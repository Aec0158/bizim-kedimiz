import {db} from './firebase.js'
import {ref,onValue,query,limitToLast,push,set,runTransaction,serverTimestamp,onDisconnect} from 'firebase/database'
import {nextMove} from './liveGames.js'
export function watchLive(room,receive,error){return onValue(query(ref(db,`rooms/${room}/live`),limitToLast(12)),s=>receive(s.val()||{}),error)}
export async function invite(room,kind,host,guest){const target=push(ref(db,`rooms/${room}/live`));await set(target,{kind,host,guest,seed:Math.floor(Math.random()*1000000),createdAt:serverTimestamp()});return target.key}
export function join(room,id){return runTransaction(ref(db,`rooms/${room}/live/${id}/startedAt`),v=>v===null?serverTimestamp():undefined,{applyLocally:false})}
export function closeLive(room,id,uid){return set(ref(db,`rooms/${room}/live/${id}/closed`),{uid,at:serverTimestamp()})}
export function sendMove(room,id,s,uid,input,now){const m=nextMove(s,uid,input,now);if(!m)return Promise.resolve();return runTransaction(ref(db,`rooms/${room}/live/${id}/moves/${m.key}`),v=>v===null?{...m.value,at:serverTimestamp()}:undefined,{applyLocally:false})}
export function liveConnection(room,id,uid,receive){let disconnect,cancelled=false;const target=ref(db,`rooms/${room}/live/${id}/connections/${uid}`);const off=onValue(ref(db,'.info/connected'),async s=>{receive(!!s.val());if(s.val()){disconnect=onDisconnect(target);try{await disconnect.remove();if(!cancelled)await set(target,true)}catch{/* permission revoked */}}});return()=>{cancelled=true;off();disconnect?.cancel();set(target,null).catch(()=>{})}}
export const watchOffset=cb=>onValue(ref(db,'.info/serverTimeOffset'),s=>cb(s.val()||0))
export const reactLive=(room,id,uid,emoji)=>set(ref(db,`rooms/${room}/live/${id}/reactions/${uid}`),{emoji,at:serverTimestamp()})
export const watchPresence=(room,cb)=>onValue(ref(db,`rooms/${room}/presence`),s=>cb(s.val()||{}))

export const watchRecords=(room,cb)=>onValue(ref(db,`rooms/${room}/liveRecords`),s=>cb(s.val()||{}))
export async function saveTowerRecord(room,id,s,score){
 await Promise.all([s.host,s.guest].map(uid=>runTransaction(ref(db,`rooms/${room}/liveRecords/${uid}`),v=>!v||score>v.score?{session:id,score}:undefined,{applyLocally:false})))
}
