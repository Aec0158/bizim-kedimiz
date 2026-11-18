import {useEffect,useState} from 'react'
import {PREFERENCES_EVENT,readPreferences,savePreferences,subscribePreferences} from './experiencePreferences.js'
import {musicTrackForApp} from './musicTracks.js'

export function useExperiencePreferences(){
 const [preferences,setPreferences]=useState(readPreferences)
 useEffect(()=>subscribePreferences(setPreferences),[])
 return preferences
}
export function setMusicEnabled(enabled){return savePreferences({...readPreferences(),music:!!enabled})}

// Oynatıcı modülü açılış paketine girmez: müzik açıkken ilk dokunuşta yüklenir.
// AudioContext dokunuşun içinde, eşzamanlı oluşturulur (iOS ses kilidi yalnızca orada açılır).
let pending={active:false,enabled:false},player=null,loading=null,listening=false
function gesture(){
 if(loading||!pending.active||!pending.enabled)return
 let context=null
 try{const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(AudioContextClass){context=new AudioContextClass();context.resume?.().catch(()=>{})}}catch{context=null}
 loading=import('./music.js').then(module=>{player=module.musicPlayer({unlocked:true,context});player?.update(pending);stopListening()}).catch(()=>{loading=null})
}
const GESTURES=['pointerdown','keydown','touchend']
function listen(){if(listening||typeof window==='undefined')return;listening=true;GESTURES.forEach(type=>window.addEventListener(type,gesture,{capture:true,passive:true}))}
function stopListening(){listening=false;GESTURES.forEach(type=>window.removeEventListener(type,gesture,{capture:true}))}
function update(next){pending={...pending,...next};if(player)player.update(pending);else listen()}
// Müziği açan dokunuş (ev düğmesi ya da ayar) kendisi de bir kullanıcı hareketidir: beklemeden başlasın.
if(typeof window!=='undefined')window.addEventListener(PREFERENCES_EVENT,event=>{const value=event.detail||{};update({enabled:value.music!==false,volume:value.musicVolume??.3});if(!player&&navigator.userActivation?.isActive!==false)gesture()})

// App katmanı: bağlam (ev gündüz/gece, oyunlar, mağaza) değişince parça yumuşakça değişir.
export function useBackgroundMusic({active,tab,gameActive,theme,now}){
 const preferences=useExperiencePreferences()
 // Otomatik ışık saatle değişir; dakika hassasiyeti yeterli.
 const minute=Math.floor((now||Date.now())/60000)
 const track=musicTrackForApp({tab,gameActive,preferences,theme,now:minute*60000})
 useEffect(()=>{update({active:!!active,track,enabled:preferences.music!==false,volume:preferences.musicVolume??.3})},[active,track,preferences.music,preferences.musicVolume])
 return preferences
}
