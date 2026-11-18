// Kiler panel: what is in stock (fill bar, amount left, in-use choice, treats) and the catalogue
// with a size picker (price and per-kg / L / piece price). Used in the shop and as a sheet.
import {useState} from 'react'
import {PANTRY_TYPES,PANTRY_TYPE_INDEX,PANTRY_VARIETIES,PANTRY_SKUS,amountOf,fillOf,varietyLine,unitPrice,resolveVariety,slotSummary,formatAmount} from './pantryModel.js'
import {shopState} from './shopModel.js'
import './pantry.css'
const SLOT_OF={dry:'food',wet:'food',water:'water',litter:'litter',snack:'treat'}
export default function PantryPanel({data,now,online,busy,initialTab='dry',onBuy,onTreat,onSelect}){
 const [tab,setTab]=useState(initialTab),[sizes,setSizes]=useState({}),[confirm,setConfirm]=useState(null),[working,setWorking]=useState(false)
 const pantry=data.pantry,balance=shopState(data,data.shop,now).balance,disabled=!online||busy||working
 const owned=PANTRY_VARIETIES.filter(v=>amountOf(pantry,v.id)>0)
 async function act(run){if(working)return;setWorking(true);try{await run()}catch{}finally{setWorking(false)}}
 const inUse=slot=>resolveVariety(pantry,slot)
 function shop(v){setTab(v.type);requestAnimationFrame(()=>document.getElementById(`kiler-${v.id}`)?.scrollIntoView({behavior:'smooth',block:'center'}))}
 return <section className="pantry-panel" aria-label="Kiler paneli">
  <header className="pantry-head"><div><span className="eyebrow">ORTAK KİLERİMİZ</span><h2>🥫 Kiler</h2></div><span className="shop-pill"><span aria-hidden="true">🐾</span><output aria-label="Kiler Pati Parası">{balance}</output></span></header>
  <div className="pantry-summary">{['food','water','litter','treat'].map(slot=>{const s=slotSummary(pantry,slot);return <span key={slot} className={s.empty?'empty':s.low?'low':''}>{({food:'🥣 Mama',water:'💧 Su',litter:'🪣 Kum',treat:'🍬 Ödül'})[slot]} · {s.portions} {s.name}</span>})}</div>
  <h3 className="pantry-title">Stoktakiler</h3>
  {!owned.length&&<p className="pantry-empty">Kiler bomboş. Aşağıdan mama, su ve kum alalım.</p>}
  <ul className="pantry-stock">{owned.map(v=>{const t=PANTRY_TYPE_INDEX[v.type],slot=SLOT_OF[v.type],using=slot!=='treat'&&inUse(slot)===v.id,fill=fillOf(pantry,v.id),portions=Math.floor(amountOf(pantry,v.id)/t.portion);return <li key={v.id} aria-label={`Kilerde ${v.title}`} className={portions<=3?'low':''}>
   <span className="pantry-icon" style={{'--chip':v.color}} aria-hidden="true">{v.icon}</span>
   <div className="pantry-info"><b>{v.title}<small>{t.title}</small></b><div className="pantry-bar" role="progressbar" aria-label={`${v.title} doluluk`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill*100)}><i style={{width:`${Math.max(4,fill*100)}%`,background:v.color}}/></div><span className="pantry-left">{varietyLine(pantry,v.id)}{portions<=3&&<em className="pantry-low">Az kaldı</em>}</span></div>
   <div className="pantry-actions">{slot==='treat'?<button className="pantry-primary" disabled={disabled} onClick={()=>act(()=>onTreat(v.id))}>Ver</button>:using?<span className="pantry-using">Kullanımda</span>:<button disabled={disabled} onClick={()=>act(()=>onSelect(slot,v.id))}>Kullan</button>}<button disabled={!online} onClick={()=>shop(v)} aria-label={`${v.title} satın al`}>+ Al</button></div>
  </li>})}</ul>
  <h3 className="pantry-title">Kilere ekle</h3>
  <nav className="pantry-tabs" aria-label="Kiler kategorileri">{PANTRY_TYPES.map(t=><button type="button" key={t.id} aria-current={tab===t.id?'page':undefined} onClick={()=>setTab(t.id)}><span aria-hidden="true">{t.icon}</span> {t.title}</button>)}</nav>
  <p className="pantry-note">{({dry:'Her öğün 60 g. Büyük paket kilogramda daha ucuz.',wet:'Her öğün bir poşet (85 g). Yaş mama biraz daha mutlu eder.',snack:'Ödüller öğün yerine geçmez; istediğin an verilir. Aynı saatlerde art arda verilenlerin etkisi azalır.',water:'Her su değişimi 0,5 L kullanır.',litter:'Her kum değişimi 2,5 L kullanır.'})[tab]}</p>
  <div className="pantry-catalog">{PANTRY_VARIETIES.filter(v=>v.type===tab).map(v=>{const skus=PANTRY_SKUS.filter(s=>s.variety===v.id),pick=skus.find(s=>s.id===sizes[v.id])||skus[Math.min(1,skus.length-1)],short=pick.price-balance;return <article key={v.id} id={`kiler-${v.id}`} className="pantry-card" aria-label={v.title}>
   <header><span className="pantry-icon" style={{'--chip':v.color}} aria-hidden="true">{v.icon}</span><div><h4>{v.title}</h4><p>{v.detail}</p></div></header>
   {amountOf(pantry,v.id)>0&&<small className="pantry-have">Kilerde: {formatAmount(v.type,amountOf(pantry,v.id))}</small>}
   <div className="pantry-sizes" role="radiogroup" aria-label={`${v.title} boyut`}>{skus.map(s=><button type="button" role="radio" aria-checked={s.id===pick.id} key={s.id} onClick={()=>setSizes(o=>({...o,[v.id]:s.id}))} aria-label={`${s.label} · ${s.price} Pati Parası`}><b>{s.label}</b><span>{s.price} 🐾</span><small>{unitPrice(s)}</small></button>)}</div>
   <button className="pantry-buy" disabled={disabled||short>0} onClick={()=>setConfirm(pick)}>{short>0?`${short} Pati Parası eksik`:`Satın al · ${pick.price} 🐾`}</button>
  </article>})}</div>
  {confirm&&<div className="shop-confirm pantry-confirm" role="dialog" aria-modal="true" aria-label="Kiler satın alma onayı"><h2>{confirm.title}</h2><p>{confirm.price} Pati Parası karşılığında kilere eklensin mi? İkiniz de kullanabilirsiniz.</p><button autoFocus disabled={disabled} onClick={()=>act(async()=>{await onBuy(confirm.id);setConfirm(null)})}>Satın almayı onayla</button><button disabled={working} onClick={()=>setConfirm(null)}>Vazgeç</button></div>}
 </section>
}
