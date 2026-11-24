// "Evde dene": premium kediyi yalnızca bu cihazda, kısa bir süre evde gösterir.
// Hiçbir şey kaydedilmez veya partnere gönderilmez; süre bitince seçili kedi geri gelir.
// signatureAt: kedinin imza hareketini bir kez oynatmak için yerel zaman damgası (Godot bunu okur).
export const TRY_ON_MS=50000
let state={character:null,until:0,signatureAt:0,signatureVariant:0},timer=0
const listeners=new Set()
function emit(){for(const l of listeners)l()}
export function subscribeCatPreview(listener){listeners.add(listener);return()=>listeners.delete(listener)}
export const catPreviewSnapshot=()=>state
export function tryOnCat(id,{ms=TRY_ON_MS,signature=false,signatureVariant=0,now=Date.now()}={}){
 clearTimeout(timer)
 state={character:id,until:now+ms,signatureVariant,signatureAt:signature?now:state.signatureAt}
 timer=setTimeout(endTryOn,ms)
 emit()
}
export function endTryOn(){
 clearTimeout(timer)
 if(!state.character)return
 state={...state,character:null,until:0}
 emit()
}
export function playCatSignature(now=Date.now(),signatureVariant=0){state={...state,signatureAt:now,signatureVariant};emit()}
// signatureAt is a request token, not a clock. The house sends it to Godot only while the
// room is painted and visible, and keeps sending it until Godot acknowledges it
// ({action:'signature',at}); then it sends 0. A slow tab switch or cat rebuild can no longer
// make the request expire, and a rebooted engine never replays an old one.
let acknowledged=0
export const pendingSignature=(preview=state,done=acknowledged)=>preview.signatureAt>0&&preview.signatureAt!==done?preview.signatureAt:0
export function acknowledgeSignature(at){if(Number.isFinite(at)&&at>0)acknowledged=at}
// Şu an evde görünen kedi: etkin deneme varsa o, yoksa odanın seçili kedisi.
export function presentedCharacter(selected,preview=state,now=Date.now()){return preview.character&&preview.until>now?preview.character:selected}
export const tryOnActive=(preview=state,now=Date.now())=>!!preview.character&&preview.until>now
