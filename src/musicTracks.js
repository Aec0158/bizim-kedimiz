// Arka plan müziği parçaları ve bağlam→parça seçimi (saf; açılış paketinde küçük kalır).
import {lightingFor} from './houseLighting.js'

export const MUSIC_TRACKS=Object.freeze({
 'home-day':{title:'Afternoon Purr',file:'home-day'},
 'home-night':{title:'Paper Lanterns at Midnight',file:'home-night'},
 games:{title:'Sunlight on the Rug',file:'games'},
})
export const MUSIC_FADE_MS=1500
export const MUSIC_DUCK=.2

// Gün batımı ve gece daha sakin parçayı seçer; "Gece Masalı" teması da gece havasıdır.
export function musicTrackFor({tab='ev',gameActive=false,lightingMode='day',theme}={}){
 if(tab==='oyunlar'||gameActive)return 'games'
 // Mağaza ve menüler evin parçasını paylaşır (ayrı bir indirme yok).
 return lightingMode==='night'||lightingMode==='sunset'||theme==='gece'?'home-night':'home-day'
}
export function musicTrackForApp({tab,gameActive,preferences,theme,now=Date.now()}){
 return musicTrackFor({tab,gameActive,theme,lightingMode:lightingFor(preferences,now).mode})
}
export function musicUrl(id,canPlay=()=>''){
 const track=MUSIC_TRACKS[id];if(!track)return null
 // Opus/Ogg: Chrome, Firefox, Android. AAC/m4a: Safari ve iOS (Ogg çalamayan her yer).
 return `/music/${track.file}.${canPlay('audio/ogg; codecs="opus"')?'ogg':'m4a'}`
}
export function musicGain({enabled,volume,unlocked,hidden,ducked}){
 if(!enabled||!unlocked||hidden)return 0
 const level=Math.min(1,Math.max(0,Number(volume)||0))
 return ducked?level*MUSIC_DUCK:level
}
