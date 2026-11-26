// firstPerson: oda içinde karakterinin göz hizasından bakış ("Göz hizası"). autoQuality: 30 fps tutamayan
// telefonda 3B ayrıntıyı kademeli düşürür, kendiliğinden geri yükseltmez (autoQuality.js).
// effects: premium kedilerin küçük efektleri (yaprak, yıldız, parıltı). Azaltılmış hareket tercihinde kapalı başlar.
// music/musicVolume: arka plan müziği; etkileşim seslerinden (sound/volume) bağımsızdır ve ilk dokunuştan sonra yumuşakça başlar.
export const DEFAULT_PREFERENCES={sound:false,volume:.35,music:true,musicVolume:.3,lighting:'auto',lamps:'auto',quality:'balanced',motion:true,effects:true,cameraMode:'inside',firstPerson:false,autoQuality:true}
const reducedMotion=()=>{try{return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}catch{return false}}
export function readPreferences(){try{const reduce=reducedMotion();const quality=globalThis.matchMedia?.('(pointer: coarse)').matches?'economy':DEFAULT_PREFERENCES.quality;return {...DEFAULT_PREFERENCES,quality,motion:!reduce,effects:!reduce,...JSON.parse(localStorage.getItem('bizim-experience'))}}catch{return {...DEFAULT_PREFERENCES}}}
export const PREFERENCES_EVENT='bizim-experience-change'
// Tek yazma noktası: ev ayarları ve müzik düğmesi aynı tercihleri paylaşır.
export function savePreferences(next){
 try{localStorage.setItem('bizim-experience',JSON.stringify(next))}catch{}
 try{window.dispatchEvent(new CustomEvent(PREFERENCES_EVENT,{detail:next}))}catch{}
 return next
}
export function subscribePreferences(listener){
 const changed=event=>listener(event.detail||readPreferences())
 window.addEventListener(PREFERENCES_EVENT,changed)
 return()=>window.removeEventListener(PREFERENCES_EVENT,changed)
}
// Godot'ya giden `effects`: ayar açık ve sistem azaltılmış hareket istemiyorsa.
export const catEffectsEnabled=preferences=>preferences?.effects!==false&&!reducedMotion()
let context
export function playSound(kind,preferences=readPreferences()){
 if(!preferences.sound||document.hidden)return
 try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;context ||=new Audio();if(context.state==='suspended')context.resume().catch(()=>{});const t=context.currentTime,volume=Math.min(.8,Math.max(0,preferences.volume))*.12
 const notes={pet:[330,440,554],water:[700,900,650],litter:[220,330],feed:[440,554],sleep:[330,277,220],door:[196,247],reward:[523,659,784],tap:[440]}[kind]||[330]
 notes.forEach((frequency,i)=>{const oscillator=context.createOscillator(),gain=context.createGain(),start=t+i*.09;oscillator.type=kind==='water'?'sine':'triangle';oscillator.frequency.setValueAtTime(frequency,start);gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume,start+.015);gain.gain.exponentialRampToValueAtTime(.0001,start+.22);oscillator.connect(gain);gain.connect(context.destination);oscillator.start(start);oscillator.stop(start+.24)})
 }catch{/* Audio is optional; care must remain usable on silent devices. */}
}
