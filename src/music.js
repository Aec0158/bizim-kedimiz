// Arka plan müziği oynatıcısı: web katmanında çalar (Godot pck'si büyümesin diye ev motorunun içinde değil).
// Bu modül ilk dokunuştan sonra tembel yüklenir; hiçbir parça o ana kadar indirilmez ve yalnızca
// o an gereken parça yüklenir. Önbelleğe alınmaz (service worker /music/ yolunu ağdan geçirir; Range çalışır).
import {MUSIC_FADE_MS,musicGain,musicUrl} from './musicTracks.js'

function createPlayer({unlocked=false,context:sharedContext}={}){
 const state={track:null,enabled:false,volume:.3,unlocked,hidden:document.hidden,active:false}
 const ducks=new Set(),playingMedia=new Set()
 let context=sharedContext,slots=[],current=null,pickerOpen=false
 const AudioContextClass=window.AudioContext||window.webkitAudioContext
 const desiredGain=()=>musicGain({...state,enabled:state.enabled&&state.active,ducked:ducks.size>0||playingMedia.size>0||pickerOpen})
 function ensureContext(){
  if(context!==undefined||!AudioContextClass)return context
  try{context=new AudioContextClass()}catch{context=null}
  return context
 }
 function makeSlot(){
  const element=new Audio()
  element.loop=true;element.preload='none';element.dataset.bizimMusic='1'
  const slot={element,track:null,gain:null,timer:0}
  const ctx=ensureContext()
  if(ctx){try{const source=ctx.createMediaElementSource(element);slot.gain=ctx.createGain();slot.gain.gain.value=0;source.connect(slot.gain).connect(ctx.destination)}catch{slot.gain=null}}
  if(!slot.gain)element.volume=0
  return slot
 }
 // GainNode iOS'ta da çalışır (orada element.volume salt okunurdur); yoksa element.volume ile yumuşatılır.
 function fade(slot,target,ms,done){
  clearTimeout(slot.timer);clearInterval(slot.timer)
  if(slot.gain&&context){
   const g=slot.gain.gain,t=context.currentTime
   g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(target,t+ms/1000)
   slot.timer=setTimeout(()=>done?.(),ms+30)
   return
  }
  const from=slot.element.volume,start=performance.now()
  slot.timer=setInterval(()=>{const k=Math.min(1,(performance.now()-start)/ms);try{slot.element.volume=from+(target-from)*k}catch{}if(k>=1){clearInterval(slot.timer);done?.()}},50)
 }
 function release(slot){clearTimeout(slot.timer);clearInterval(slot.timer);try{slot.element.pause();slot.element.removeAttribute('src');slot.element.load()}catch{}slot.track=null}
 function play(slot){const result=slot.element.play();result?.catch?.(()=>{})}
 function apply(){
  const gain=desiredGain()
  if(gain===0){
   for(const slot of slots){if(!slot.track)continue;if(state.hidden||!state.unlocked){clearTimeout(slot.timer);clearInterval(slot.timer);slot.element.pause();if(slot.gain){slot.gain.gain.cancelScheduledValues(0);slot.gain.gain.value=0}else slot.element.volume=0}else fade(slot,0,MUSIC_FADE_MS/2,()=>{if(desiredGain()===0)slot.element.pause()})}
   if(state.hidden&&context?.state==='running')context.suspend().catch(()=>{})
   return
  }
  if(context?.state==='suspended')context.resume().catch(()=>{})
  if(!slots.length)slots=[makeSlot(),makeSlot()]
  if(!current||current.track!==state.track){
   const previous=current,next=slots.find(slot=>slot!==previous)
   if(next.track)release(next)
   next.track=state.track;next.element.src=musicUrl(state.track,type=>next.element.canPlayType(type));next.element.currentTime=0
   play(next);current=next
   if(previous?.track)fade(previous,0,MUSIC_FADE_MS,()=>{if(current!==previous)release(previous)})
  }else if(current.element.paused)play(current)
  fade(current,gain,MUSIC_FADE_MS)
 }
 // İlk dokunuş müziğin kilidini açar (otomatik oynatma kuralı). Bir tarayıcı çalmayı yine reddederse
 // sonraki dokunuş yeniden dener; dinleyici pasiftir ve hiçbir dokunuşu geciktirmez.
 const gesture=()=>{
  const first=!state.unlocked
  state.unlocked=true;ensureContext()
  if(context?.state==='suspended'&&!state.hidden)context.resume().catch(()=>{})
  if(first||desiredGain()>0&&(!current||current.track!==state.track||current.element.paused))apply()
 }
 ;['pointerdown','keydown','touchend'].forEach(type=>window.addEventListener(type,gesture,{capture:true,passive:true}))
 document.addEventListener('visibilitychange',()=>{state.hidden=document.hidden;apply()})
 window.addEventListener('pagehide',()=>{state.hidden=true;apply()})
 window.addEventListener('pageshow',()=>{state.hidden=document.hidden;apply()})
 // Sohbetteki video/sesli mesaj/canlı medya çalarken müzik kısılır. Medya olayları kabarcıklanmaz; yakalama aşamasında dinlenir.
 const mediaChanged=event=>{
  const element=event.target
  if(!(element instanceof HTMLMediaElement)||element.dataset.bizimMusic)return
  const audible=!element.paused&&!element.ended&&!element.muted
  if(audible===playingMedia.has(element))return
  if(audible){playingMedia.add(element);['pause','ended','emptied'].forEach(type=>element.addEventListener(type,mediaChanged,{once:true}))}
  else playingMedia.delete(element)
  apply()
 }
 ;['play','playing','volumechange','pause','ended','emptied'].forEach(type=>document.addEventListener(type,mediaChanged,true))
 // Kamera ile fotoğraf/video çekerken (dosya seçici açıkken) müzik kısılır; seçim bitince geri gelir.
 const pickerClosed=()=>{if(!pickerOpen)return;pickerOpen=false;apply()}
 document.addEventListener('click',event=>{const input=event.target instanceof HTMLInputElement&&event.target.type==='file'?event.target:null;if(!input)return;pickerOpen=true;apply();input.addEventListener('change',pickerClosed,{once:true});input.addEventListener('cancel',pickerClosed,{once:true});window.addEventListener('focus',()=>setTimeout(pickerClosed,400),{once:true})},true)
 // Canlı arama ya da kamera akışı: getUserMedia akışı canlıyken müzik kısılır.
 const devices=navigator.mediaDevices
 if(devices?.getUserMedia&&!devices.getUserMedia.bizimMusic){
  const original=devices.getUserMedia.bind(devices),streams=new Set()
  let poll=0
  const check=()=>{for(const stream of streams)if(!stream.getTracks().some(track=>track.readyState==='live'))streams.delete(stream);const was=ducks.has('capture');if(streams.size)ducks.add('capture');else{ducks.delete('capture');clearInterval(poll);poll=0}if(was!==ducks.has('capture'))apply()}
  const wrapped=async constraints=>{const stream=await original(constraints);streams.add(stream);if(!poll)poll=setInterval(check,1000);check();return stream}
  wrapped.bizimMusic=true
  try{devices.getUserMedia=wrapped}catch{}
 }
 return {
  update(next){Object.assign(state,next);apply()},
  duck(reason,on){on?ducks.add(reason):ducks.delete(reason);apply()},
  snapshot(){return {...state,ducked:ducks.size>0||playingMedia.size>0||pickerOpen,playing:!!current&&!current.element.paused,src:current?.element.getAttribute('src')||null,gain:current?(current.gain?current.gain.gain.value:current.element.volume):0}},
 }
}
let player
export function musicPlayer(options){
 if(typeof window==='undefined'||typeof Audio==='undefined')return null
 if(!player){player=createPlayer(options);try{Object.defineProperty(window,'bizimMusicState',{value:()=>player.snapshot(),configurable:true})}catch{}}
 return player
}
