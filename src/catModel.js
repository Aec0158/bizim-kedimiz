// Premium kediler: saf sahiplik/seçim/ad mantığı. Veritabanı erişimi catActions.js içinde.
// Veri modeli (oda düzeyi, iki partner paylaşır):
//  rooms/{room}/elmas/collections/{koleksiyon} = {by, at, n}   // paket alımı (elmas defterindeki n. satır)
//  rooms/{room}/elmas/cats/{kediId}           = {by, at, n}   // tek kedi alımı
//  rooms/{room}/pet/character   = kedi kimliği ('misket' varsayılan)  // seçili görünüm
//  rooms/{room}/pet/characterBy = uid, pet/characterAt = sunucu zamanı // partner bildirimi için
//  rooms/{room}/catNames/{kediId} = özel görünen ad (en çok 24 karakter); kimlik asla değişmez.
// Misket'in adı geriye dönük uyumluluk için pet/name'de kalır (en çok 18 karakter).
// Kedi değiştirmek yalnızca görünümü değiştirir: bakım değerleri, dekor ve ilerleme pet düğümünde kalır.
import {FREE_CAT,CAT_INDEX,COLLECTION_INDEX,PREMIUM_CATS,catsIn,isKnownCat} from './catCollections.js'
import {catOwned,catOwnedSingly,collectionOwned} from './elmasModel.js'
export {FREE_CAT}
export const CAT_NAME_MAX=24,MISKET_NAME_MAX=18
export const MISKET={id:FREE_CAT,name:'Misket',collection:null,mood:'Sevecen, oyuncu',description:'Sizin ilk kediniz. Her zaman ücretsiz ve her zaman evde.',palette:{fur:'#efa04b',accent:'#fff0d5',eyes:['#8caa58','#8caa58']},accessories:[],signature:{id:'misket_stretch',label:'Gerinir ve mırlar'},effect:null}
export const catById=id=>id===FREE_CAT?MISKET:CAT_INDEX[id]||null
export const portraitUrl=id=>`/cats/${id}.webp`
export const selectedCat=pet=>isKnownCat(pet?.character)?pet.character:FREE_CAT
// Kedi bu odada kullanılabilir mi? Misket her zaman; premium kedi koleksiyonu alınmışsa ya da tek başına alınmışsa.
export function catUnlocked(id,elmas){
 if(id===FREE_CAT)return true
 return catOwned(elmas,id)
}
export const ownedCatIds=elmas=>[FREE_CAT,...PREMIUM_CATS.filter(c=>catOwned(elmas,c.id)).map(c=>c.id)]
// Sahipliğin kaynağı: 'free' (Misket), 'single' (tek alım; paket sonradan alınsa da), 'collection' (paket) ya da null.
export const catSource=(id,elmas)=>id===FREE_CAT?'free':!CAT_INDEX[id]?null:catOwnedSingly(elmas,id)?'single':collectionOwned(elmas,CAT_INDEX[id].collection)?'collection':null
export function catStatus(id,{elmas,pet}){
 const cat=catById(id);if(!cat)return {known:false,unlocked:false,selected:false}
 return {known:true,cat,unlocked:catUnlocked(id,elmas),source:catSource(id,elmas),selected:selectedCat(pet)===id,collection:cat.collection?COLLECTION_INDEX[cat.collection]:null}
}
// Kontrol karakterlerini ve açılı ayraçları atar, boşlukları sadeleştirir, sınırı uygular.
export function sanitizeCatName(text,max=CAT_NAME_MAX){
 return Array.from(String(text??'').replace(/[\u0000-\u001f\u007f<>]/g,'').replace(/\s+/g,' ').trim()).slice(0,max).join('').trim()
}
export function catDisplayName(id,{pet,catNames}={}){
 if(id===FREE_CAT)return pet?.name?.trim()||MISKET.name
 return (typeof catNames?.[id]==='string'&&catNames[id].trim())||catById(id)?.name||MISKET.name
}
// Ekranda görünen ad: seçili kedinin (özel) adı.
export const petDisplayName=(pet,catNames)=>catDisplayName(selectedCat(pet),{pet,catNames})
// Seçim için oda güncellemesi (çok yollu). at: sunucu zamanı (serverTimestamp) veya demo modunda Date.now().
export function selectionUpdate(id,{elmas,uid,at}){
 if(!isKnownCat(id))throw new Error('Bu kedi bulunamadı.')
 if(!catUnlocked(id,elmas))throw new Error(`${catById(id).name} için kediyi ya da ${COLLECTION_INDEX[CAT_INDEX[id].collection].title}'nu almanız gerekiyor.`)
 if(typeof uid!=='string'||!uid)throw new Error('Oturum bilgisi eksik. Yeniden giriş yap.')
 return {'pet/character':id,'pet/characterBy':uid,'pet/characterAt':at}
}
export function renameUpdate(id,name,{elmas}){
 if(!catUnlocked(id,elmas))throw new Error('Yalnızca sahip olduğunuz kedilerin adını değiştirebilirsiniz.')
 if(id===FREE_CAT){const clean=sanitizeCatName(name,MISKET_NAME_MAX);if(!clean)throw new Error('Bir ad yaz.');return {'pet/name':clean}}
 const clean=sanitizeCatName(name);return {[`catNames/${id}`]:clean&&clean!==CAT_INDEX[id].name?clean:null}
}
// Partner kedi değiştirince gösterilecek kısa bildirim (yalnızca yeni ve partnerden gelen değişiklik).
export function partnerSwitchNotice(pet,{me,profiles,catNames,now,seenAt}){
 const by=pet?.characterBy,at=pet?.characterAt
 if(!by||by===me||!Number.isFinite(at)||at===seenAt||Math.abs(now-at)>120000)return null
 return {at,text:`${profiles?.[by]?.name||'Partnerin'} kediyi ${petDisplayName(pet,catNames)} yaptı`}
}
export {catsIn,PREMIUM_CATS,COLLECTION_INDEX}
