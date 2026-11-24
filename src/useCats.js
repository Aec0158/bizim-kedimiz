// Kedi seçimi, adlandırma, "Evde dene" ve partner bildirimi; App.jsx'i küçük tutmak için burada.
// Karar: iki partner de kediyi değiştirebilir (tüy/aksesuar gibi). Değişiklik canlı eşitlenir ve
// partnere "Eda kediyi Sakura yaptı" bildirimi gösterilir.
import {useEffect,useRef} from 'react'
import {runCatAction} from './catActions.js'
import {catDisplayName,partnerSwitchNotice,selectedCat} from './catModel.js'
import {tryOnCat,playCatSignature,endTryOn} from './catPreview.js'
export default function useCats({data,firebaseReady,room,uid,online,commit,setToast,goHome,goCats}){
 const seen=useRef(null),latest=useRef(data);latest.current=data
 // The last shown switch is remembered per room so a reload does not repeat the notice.
 const seenKey=`bizim-cat-switch-${room}`
 useEffect(()=>{
  if(seen.current===null){try{seen.current=Number(localStorage.getItem(seenKey))||0}catch{seen.current=0}}
  const notice=partnerSwitchNotice(data.pet,{me:uid,profiles:data.profiles,catNames:data.catNames,now:Date.now(),seenAt:seen.current})
  if(Number.isFinite(data.pet?.characterAt)&&data.pet.characterAt!==seen.current){seen.current=data.pet.characterAt;try{localStorage.setItem(seenKey,String(seen.current))}catch{}}
  if(notice)setToast(notice.text)
 },[data.pet?.characterAt,data.pet?.characterBy,uid,room])
 async function run(kind,arg){
  if(firebaseReady&&!online)throw new Error('Kediyi değiştirmek için bağlantı gerekiyor.')
  await runCatAction(kind,arg,{firebaseReady,room,uid,data:latest.current,commit})
 }
 return {
  async select(id){try{await run('select',{id});endTryOn();setToast(`Artık evde ${catDisplayName(id,{pet:latest.current.pet,catNames:latest.current.catNames})} var 💛`)}catch(e){setToast(e.message||'Kedi değiştirilemedi.');throw e}},
  async rename(id,name){try{await run('rename',{id,name});setToast('Kedinin adı güncellendi.')}catch(e){setToast(e.message||'Ad kaydedilemedi.');throw e}},
  // Local-only: a 50-second try-on shows all three performances; each named button plays one.
  open:goCats,
  show(id,signature=false,index=0){if(signature&&id===selectedCat(latest.current.pet)){endTryOn();playCatSignature(Date.now(),index)}else tryOnCat(id,{signature,signatureVariant:index});goHome()},
 }
}
