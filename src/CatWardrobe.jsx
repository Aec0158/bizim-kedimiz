import {useState} from 'react'
import {catDisplayName,selectedCat,catById,FREE_CAT} from './catModel.js'
import {CatPortrait} from './PremiumCats.jsx'
import {wardrobeOptions} from './catWardrobeModel.js'
import {requestToyPlay} from './toyPlay.js'
import {Subnav} from './MobileNavigation.jsx'
import './catWardrobe.css'
export default function CatWardrobe({data,now,uid,onCustomize,onHome,onShop}){
 const [slot,setSlot]=useState('accessory'),[busy,setBusy]=useState(''),[message,setMessage]=useState('')
 const pet=data.pet||{},character=selectedCat(pet),name=catDisplayName(character,{pet,catNames:data.catNames}),options=wardrobeOptions(slot,{...data,uid,now})
 const equipped=wardrobeOptions('accessory',{...data,uid,now}).find(i=>i.selected),toy=wardrobeOptions('toy',{...data,uid,now}).find(i=>i.selected)
 async function choose(item,play=false){
  if(busy)return
  if(!item.open&&!item.selected){if(item.source)onShop?.();return}
  setBusy(item.value);setMessage('')
  try{
   const saved=await onCustomize(slot,item.value)
   if(saved===false){setMessage('Kaydedilemedi. Yeniden dene.');return}
   setMessage(slot==='accessory'?(item.value==='none'?'Aksesuar çıkarıldı.':`${item.title} takıldı.`):slot==='toy'?`${item.title} hazır.`:'Tüy rengi güncellendi.')
   if(play){requestToyPlay(item.value);onHome()}
  }catch{setMessage('Kaydedilemedi. Yeniden dene.')}finally{setBusy('')}
 }
 return <section className="cat-wardrobe" aria-label="Kedinin görünümü ve oyuncakları">
  <header className="wardrobe-summary"><CatPortrait cat={catById(character)} size="row"/><div><span className="eyebrow">KEDİNİN KÖŞESİ</span><h2>{name}</h2><p>{equipped?.icon} {equipped?.value==='none'?'Aksesuar takılı değil':equipped?.title} <span>·</span> {toy?.icon} {toy?.title}</p></div><button type="button" onClick={onHome}>Evde gör ↗</button></header>
  <Subnav label="Kedi eşyaları" items={[["accessory","Aksesuarlar"],["toy","Oyuncaklar"],["coat","Tüyler"]]} value={slot} onChange={setSlot}/>
  <div className="wardrobe-heading"><h3>{{accessory:'Minik detaylar, ona özel',toy:'Birlikte oyun zamanı',coat:'Kedinin renkleri'}[slot]}</h3><p>{slot==='accessory'?'Bir aksesuar seçip takabilir, Sade ile çıkarabilirsin.':slot==='toy'?'Oyuncağını seç; Birlikte oyna ile evde patileriyle oynasın.':'Tüy seçimi Misket ve klasik renkler için geçerlidir.'}</p></div>
  {slot==='coat'&&character!==FREE_CAT&&<p className="wardrobe-note">{name} kendi özel tüylerini korur. Renk seçimin Misket için saklanır.</p>}
  <div className="wardrobe-grid">{options.map(item=>{const usable=item.open||item.selected;return <article className={`wardrobe-item ${item.selected?'is-equipped':''} ${usable?'':'is-locked'}`} key={item.value} aria-label={item.title}>
   <div className="wardrobe-item-top"><span className="wardrobe-icon" style={item.color?{background:item.color}:undefined}>{item.icon}</span><small>{item.selected?(slot==='accessory'?(item.value==='none'?'Sade':'Takılı'):slot==='toy'?'Seçili oyuncak':'Seçili renk'):usable?'Sende var':item.reason}</small></div>
   <h4>{item.title}</h4><p>{item.detail}</p>
   <button type="button" aria-pressed={item.selected} disabled={!!busy||(!usable&&!item.source)} onClick={()=>choose(item)}>{busy===item.value?'Kaydediliyor…':!usable?(item.source?'Mağazada gör':`${item.reason} ile açılır`):item.selected?'✓ Seçili':slot==='accessory'?(item.value==='none'?'Aksesuarı çıkar':'Tak'):slot==='toy'?'Oyuncağı seç':'Rengi seç'}</button>
   {slot==='toy'&&usable&&<button type="button" className="wardrobe-play" disabled={!!busy} onClick={()=>choose(item,true)} aria-label={`${item.title} ile birlikte oyna`}>Birlikte oyna ↗</button>}
  </article>})}</div>
  <p className="wardrobe-status" role="status">{message}</p>
 </section>
}
