import {catAnimations} from './catAnimationSets.js'
import {useState} from 'react'
import {CatPortrait} from './PremiumCats.jsx'
import {ownedCatIds,catSource,catById,catDisplayName,selectedCat,CAT_NAME_MAX,MISKET_NAME_MAX,FREE_CAT,COLLECTION_INDEX,PREMIUM_CATS} from './catModel.js'
import './cats.css'

// "Kedilerim": Misket and the cats the room owns. Selecting or renaming is shared with the partner;
// "Evde dene" and the signature animation only play on this device.
export default function MyCats({pet,elmas,catNames,online,onSelect,onRename,onTry,onSignature,onShop}){
 const [editing,setEditing]=useState(null),[draft,setDraft]=useState(''),[saving,setSaving]=useState(false)
 const ids=ownedCatIds(elmas),current=selectedCat(pet),missing=PREMIUM_CATS.length-(ids.length-1)
 async function save(e,id){e.preventDefault();if(saving)return;setSaving(true);try{await onRename(id,draft);setEditing(null)}catch{}finally{setSaving(false)}}
 return <section className="my-cats" aria-label="Kedilerim">
  <p className="my-cats-intro">Seçtiğiniz kedi ikinizin evinde görünür. Kedi değiştirmek bakım değerlerini, dekoru ve ilerlemeyi korur; eski kediniz burada bekler.</p>
  <div className="my-cats-list">{ids.map(id=>{const cat=catById(id),name=catDisplayName(id,{pet,catNames}),selected=current===id,max=id===FREE_CAT?MISKET_NAME_MAX:CAT_NAME_MAX
   return <article key={id} className={`my-cat ${selected?'is-selected':''} ${cat.collection?`my-cat-${COLLECTION_INDEX[cat.collection].theme}`:'my-cat-free'}`} aria-label={name}>
    <CatPortrait cat={cat} size="row"/>
    <div className="my-cat-body">
     {editing===id?<form className="my-cat-rename" onSubmit={e=>save(e,id)}><input autoFocus aria-label={`${cat.name} için yeni ad`} maxLength={max} value={draft} onChange={e=>setDraft(e.target.value)}/><button disabled={saving||!online||(id===FREE_CAT&&!draft.trim())}>Kaydet</button><button type="button" onClick={()=>setEditing(null)}>Vazgeç</button></form>
      :<h2>{name}{selected&&<span className="my-cat-badge">Evde</span>}</h2>}
     <small>{cat.collection?COLLECTION_INDEX[cat.collection].short:'Ücretsiz'}{catSource(id,elmas)==='single'?' · tek alındı':''}{name!==cat.name?` · ${cat.name}`:''}</small>
     <p className="cat-signature"><span aria-hidden="true">✦</span> {cat.signature.label}</p>
     <div className="my-cat-actions">
      <button type="button" className="cat-use" disabled={selected||!online} onClick={()=>onSelect(id)} aria-label={selected?`${name} seçili`:`${name} kedisini seç`}>{selected?'Seçili':'Seç'}</button>
      <button type="button" disabled={!online} onClick={()=>{setDraft(name);setEditing(id)}} aria-label={`${name} adını değiştir`}>Adını değiştir</button>
      <button type="button" onClick={()=>onTry(id)} aria-label={`${name} kedisini evde dene`}>Evde dene</button>
      {catAnimations(id).map((animation,index)=><button key={animation.id} type="button" onClick={()=>onSignature(id,index)} aria-label={index===0?`${name} imza hareketini oynat`:`${name} · ${animation.label}`}>{animation.label}</button>)}
     </div>
    </div>
   </article>})}</div>
  {missing>0&&<button type="button" className="cat-open-mine" onClick={onShop}>{missing} kedi daha · Mağaza › Premium Kediler</button>}
 </section>
}
