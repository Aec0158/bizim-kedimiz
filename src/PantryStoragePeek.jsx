// Kiler storage card: opens over the house when the fridge or the pantry cabinet is tapped (its door
// opens in 3D at the same time). Lists what that storage holds, with the in-use choice and treats,
// and leads into the full Kiler sheet to buy more.
import {STORES,storeVarieties,amountOf,varietyLine,resolveVariety,portionsOf} from './pantryModel.js'
import './pantry.css'
const SLOT_OF={dry:'food',wet:'food',water:'water',litter:'litter',snack:'treat'}
export default function PantryStoragePeek({kind,pantry,ready,busy,onClose,onOpen,onTreat,onSelect}){
 const store=STORES[kind]
 if(!store)return null
 const list=ready?storeVarieties(kind).filter(v=>amountOf(pantry,v.id)>0):[]
 return <div className="storage-peek" role="dialog" aria-label={store.title} data-storage={kind}>
  <header><span className="storage-badge" aria-hidden="true">{store.icon}</span><div><b>{store.title}</b><small>{store.note}</small></div><button type="button" className="storage-close" onClick={onClose} aria-label={`${store.title} kapağını kapat`}>✕</button></header>
  {!ready?<p className="pantry-empty">Kiler şu an okunamıyor. Biraz sonra yeniden dene.</p>:!list.length?<p className="pantry-empty">{store.empty}</p>:
  <ul className="storage-list">{list.map(v=>{const slot=SLOT_OF[v.type],using=slot!=='treat'&&resolveVariety(pantry,slot)===v.id,low=v.type!=='snack'&&portionsOf(pantry,v.id)<=3;return <li key={v.id} aria-label={`${store.title}: ${v.title}`} className={low?'low':''}>
   <span className="pantry-icon" style={{'--chip':v.color}} aria-hidden="true">{v.icon}</span>
   <span className="storage-name"><b>{v.title}</b><small>{varietyLine(pantry,v.id)}{low&&<em className="pantry-low">Az kaldı</em>}</small></span>
   {slot==='treat'?<button type="button" className="pantry-primary" disabled={busy} onClick={()=>onTreat?.(v.id)} aria-label={`${v.title} ver`}>Ver</button>:using?<span className="pantry-using">Kullanımda</span>:<button type="button" disabled={busy||portionsOf(pantry,v.id)<1} onClick={()=>onSelect?.(slot,v.id)} aria-label={`${v.title} kullan`}>Kullan</button>}
  </li>})}</ul>}
  <footer><button type="button" className="pantry-go" onClick={()=>onOpen?.(store.tab)}>🥫 Kileri aç · Satın al</button></footer>
 </div>
}
