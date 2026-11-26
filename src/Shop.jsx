import {requestToyPlay} from './toyPlay.js'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Subnav} from './MobileNavigation.jsx'
import {useBackLayer,useSectionBack} from './appBack.js'
import {SHOP_CATEGORIES,SHOP_ITEMS,shopState,itemStatus,purchaseTitle} from './shopModel.js'
import {DIAMOND_PACKS,EXCHANGE_PACKS,PASSES,PASS_DAYS,DAILY_REWARDS,formatTry} from './billingCatalog.js'
import {elmasState,passStatus,ledgerList} from './elmasModel.js'
import {createBilling,getBillingMode,TEST_MODE_LABEL} from './billing.js'
import deferredPanel from './deferredPanel.jsx'
import './shop.css'
// Portraits and their styles load only when the section is opened, so startup cost does not grow.
const PremiumCats=deferredPanel(()=>import('./PremiumCats.jsx'))
const PantryPanel=deferredPanel(()=>import('./PantryPanel.jsx'))
// 'food' holds only the retired treats; it is listed while a room still has some of them.
const categoriesFor=stock=>[['elmas','💎 Elmas'],['pass','✨ Pass'],['kediler','🐱 Premium Kediler'],['kiler','🥫 Kiler'],...SHOP_CATEGORIES.filter(([id])=>id!=='food'||SHOP_ITEMS.some(i=>i.category==='food'&&stock[i.id]>0))]
const LEDGER_TEXT={pack:'Elmas paketi',exchange:'Pati Parası takası',pass:'Pass',daily:'Günlük Pass ödülü',collection:'Premium kedi koleksiyonu',cat:'Premium kedi'}
export default function Shop({data,now,online,uid,onBuy,onTreat,onGift,onElmas,cats,pantry,onCustomize,onHome}){
 const [category,setCategory]=useState('decor'),[query,setQuery]=useState(''),[confirm,setConfirm]=useState(null),[busy,setBusy]=useState(false),[burst,setBurst]=useState(null),pending=useRef(false),state=shopState(data,data.shop,now)
 const gem=elmasState(data.elmas,{members:data.members,uid,now}),mode=getBillingMode(),elmasReady=!!onElmas&&mode!=='off'
 const selectCategory=id=>{setCategory(id);setQuery('')}
 useSectionBack(category,selectCategory,'decor');useBackLayer(!!confirm,()=>{if(confirm?.billing&&!confirm.granting){confirm.resolve(false);setConfirm(null)}else if(!pending.current)setConfirm(null)},60)
 useEffect(()=>{if(!burst)return;const t=setTimeout(()=>setBurst(null),1600);return()=>clearTimeout(t)},[burst])
 async function run(action){if(pending.current)return;pending.current=true;setBusy(true);try{await action();setConfirm(null)}catch{}finally{pending.current=false;setBusy(false)}}
 // Real-money purchases go through the billing seam; the test provider asks via this dialog.
 const billing=useMemo(()=>createBilling({mode,confirm:(product,{label}={})=>new Promise(resolve=>setConfirm({billing:product,label,resolve})),grant:async product=>{setConfirm(c=>c&&{...c,granting:true});await onElmas(product.type==='pass'?'pass':product.type==='collection'?'collection':product.type==='cat'?'cat':'pack',product.type==='pass'?product.tier:product.id)}}),[mode,onElmas])
 async function buyReal(productId,reward,quote){if(pending.current)return;pending.current=true;setBusy(true);try{const r=await billing.purchase(productId,quote);if(r.status==='granted')setBurst({text:reward,key:Date.now()})}catch{}finally{pending.current=false;setBusy(false);setConfirm(null)}}
 function answer(ok){confirm?.resolve?.(ok);if(!ok)setConfirm(null)}
 async function exchange(x){await run(async()=>{await onElmas('exchange',x.id);setBurst({text:`+${x.coins} 🐾`,key:Date.now()})})}
 async function claim(){await run(async()=>{await onElmas('claim');const r=gem.reward;setBurst({text:`+${r.coins} 🐾${r.diamonds?`  +${r.diamonds} 💎`:''}`,key:Date.now()})})}
 const categories=categoriesFor(state.stock)
 const categoryLabel=categories.find(([id])=>id===category)?.[1]||''
 const searchable=SHOP_CATEGORIES.some(([id])=>id===category)
 const normalizedQuery=query.trim().toLocaleLowerCase('tr-TR')
 const products=searchable?SHOP_ITEMS.filter(item=>item.category===category&&(!item.retired||(state.stock[item.id]||0)>0)
  &&(!normalizedQuery||`${item.title} ${item.detail}`.toLocaleLowerCase('tr-TR').includes(normalizedQuery))):[]
 const pass=gem.benefit,passMeta=pass&&PASSES.find(p=>p.id===pass.tier)
 return <section className="shop-screen">
  <header className="screen-heading shop-heading"><h1>Mağaza</h1><div className="shop-pills"><span className="shop-pill"><span aria-hidden="true">🐾</span><output aria-label="Pati Parası bakiyesi">{state.balance}</output></span><button type="button" className="shop-pill gem-pill" onClick={()=>selectCategory('elmas')} aria-label="Elmas bölümünü aç"><span aria-hidden="true">💎</span><output aria-label="Elmas bakiyesi">{gem.diamonds}</output></button></div></header>
  <details className="shop-wallet shop-wallet-help"><summary>⭐ {state.stars} yıldız · Nasıl kazanırım? {pass&&<span className={`pass-badge pass-badge-${pass.tier}`}>{passMeta.icon} {passMeta.badge}</span>}</summary><p>Yıldızlar görünüm ve dekor kilitlerini açar, harcanmaz. Her bakım 3, ortak günlük görev 15, oyun rekorundan gelen her yıldız 1 Pati Parası kazandırır. Elmas takası ve Pass günlük ödülü de bakiyene eklenir.</p></details>
  {!online&&<p role="status">Çevrimdışısın. Satın almak, ikram kullanmak ve hediye göndermek için bağlantı gerekiyor.</p>}
  <Subnav label="Mağaza kategorileri" items={categories} value={category} onChange={selectCategory}/>
  {searchable&&<div className="shop-catalog-heading">
   <div><h2>{categoryLabel}</h2><small aria-live="polite">{products.length} ürün</small></div>
   <input type="search" aria-label="Bu kategoride ürün ara" placeholder="Ürün ara" value={query} onChange={event=>setQuery(event.target.value)}/>
  </div>}
  {category==='elmas'?<div className="gem-section">
   <div className="gem-vault"><div className="gem-facet" aria-hidden="true"/><div><span className="gem-count">{gem.diamonds}</span><span className="gem-unit">Elmas</span></div><p>Elmas'ı Pati Parası'na çevirip mağazada harcayabilirsin. Odadaki ikiniz aynı elmas kesesini paylaşırsınız.</p></div>
   {mode==='test'&&<p className="test-mode-note" role="note">🧪 {TEST_MODE_LABEL}. Satın almalar yalnızca deneme içindir.</p>}
   {mode==='off'&&<p className="test-mode-note" role="note">Elmas satışı şu an kapalı.</p>}
   <h2 className="gem-title">Elmas paketleri</h2>
   <div className="gem-packs">{DIAMOND_PACKS.map((p,i)=><article key={p.id} className={`gem-pack gem-pack-${i}`} aria-label={`${p.diamonds} Elmas`}><span className="gem-stack" aria-hidden="true">{'💎'.repeat(i+1)}</span><div><h3>{p.diamonds} Elmas</h3><small>{p.title}</small></div>{p.note&&<em className="gem-note">{p.note}</em>}<button disabled={!online||busy||!elmasReady} onClick={()=>buyReal(p.id,`+${p.diamonds} 💎`)}>{formatTry(p.price)}</button></article>)}</div>
   <h2 className="gem-title">Pati Parası'na çevir</h2>
   <div className="gem-swaps">{EXCHANGE_PACKS.map(x=>{const short=x.diamonds-gem.diamonds;return <article key={x.id} className="gem-swap" aria-label={`${x.diamonds} Elmas takası`}><span className="swap-from">{x.diamonds} 💎</span><span className="swap-arrow" aria-hidden="true">›</span><span className="swap-to">{x.coins} 🐾</span>{x.note&&<em className="gem-note">{x.note}</em>}<button disabled={!online||busy||!onElmas||short>0} onClick={()=>setConfirm({exchange:x})}>{short>0?`${short} Elmas eksik`:'Çevir'}</button></article>})}</div>
   <details className="shop-history"><summary>Elmas geçmişi</summary><ul>{ledgerList(data.elmas).slice(0,8).map(e=><li key={e.n}>{data.profiles?.[e.by]?.name||e.by}: {LEDGER_TEXT[e.kind]||e.kind}{e.diamonds?` · ${e.diamonds>0?'+':''}${e.diamonds} Elmas`:''}{e.coins?` · +${e.coins} Pati Parası`:''}</li>)}</ul>{!ledgerList(data.elmas).length&&<p>Henüz elmas işlemi yok.</p>}</details>
  </div>:category==='pass'?<div className="pass-section">
   {mode==='test'&&<p className="test-mode-note" role="note">🧪 {TEST_MODE_LABEL}. Pass {PASS_DAYS} gün sürer, kendiliğinden yenilenmez.</p>}
   {pass?<div className={`pass-active pass-active-${pass.tier}`} aria-label="Etkin Pass"><div className="pass-active-head"><span className="pass-emblem" aria-hidden="true">{passMeta.icon}</span><div><h2>{passMeta.title} etkin</h2><p>{pass.shared?`${data.profiles?.[pass.pass.by]?.name||'Partnerin'} aldı, sana da geçerli.`:'Senin Pass\'in.'} {pass.daysLeft} gün kaldı.</p></div></div><progress aria-label="Pass kalan gün" max={PASS_DAYS} value={pass.daysLeft}/>
    <button className="claim-button" disabled={!online||busy||!gem.canClaim} onClick={claim}>{gem.claimed?'Bugünün ödülü alındı · Yarın yine gel':`Günlük ödülü al · +${gem.reward.coins} 🐾${gem.reward.diamonds?` +${gem.reward.diamonds} 💎`:''}`}</button></div>
   :<p className="pass-empty">Pass ile her gün ödül alırsın ve kedine özel görünümler açılır.</p>}
   <div className="pass-cards">{PASSES.map(p=>{const s=passStatus(data.elmas,{tier:p.id,members:data.members,uid,now}),reward=DAILY_REWARDS[p.id];return <article key={p.id} className={`pass-card pass-card-${p.id}`} aria-label={p.title}>
    <header><span className="pass-emblem" aria-hidden="true">{p.icon}</span><div><h2>{p.title}</h2><small>{PASS_DAYS} gün · {p.scope}</small></div></header>
    <ul>{p.benefits.map(b=><li key={b}>{b}</li>)}</ul>
    <p className="pass-daily">Her gün: +{reward.coins} Pati Parası{reward.diamonds?` ve +${reward.diamonds} Elmas`:''}</p>
    <button disabled={!online||busy||!elmasReady||!s.can} onClick={()=>buyReal(`pass_${p.id}`,`${p.icon} ${p.title}`)}>{s.can?`${s.upgrade?'Yükselt':'Satın al'} · ${formatTry(p.price)}`:s.active?'Etkin':'Zaten dahil'}</button>{!s.can&&<small>{s.reason}</small>}
   </article>})}</div>
   <p className="pass-fineprint">Pass süresi bitince özel tüy ve aksesuar takılı kalır ama yeniden seçilemez. Günlük ödül her gün İstanbul saatiyle gece yarısı yenilenir.</p>
  </div>:category==='kediler'?<PremiumCats elmas={data.elmas} pet={data.pet} catNames={data.catNames} online={online} busy={busy} billingReady={elmasReady} testMode={mode==='test'} onBuy={(id,{price,reward}={})=>buyReal(id,reward||'🐱 Kedi açıldı',{price})} onSelect={id=>cats?.select(id).catch(()=>{})} onTry={id=>cats?.show(id)} onSignature={(id,index)=>cats?.show(id,true,index)} onOpenCats={cats?.open}/>
  :category==='kiler'?<PantryPanel data={data} now={now} online={online} busy={busy||!!pantry?.busy} onBuy={id=>pantry?.buy(id)} onTreat={id=>pantry?.treat(id)} onSelect={(slot,id)=>pantry?.select(slot,id)}/>
  :products.length===0?<p className="shop-empty" role="status">{normalizedQuery?'Bu aramaya uygun ürün yok.':'Bu kategoride ürün yok.'}</p>:<div className="shop-grid">{products.map(i=>{const status=itemStatus(i,state),stock=state.stock[i.id]||0;return <article className="shop-product" key={i.id} aria-label={i.title}><span className="shop-icon" style={{background:i.color||'var(--soft)'}}>{i.icon}</span><h2>{i.title}</h2><p>{i.detail}</p><b>{i.price} Pati Parası</b>{i.stars>0&&<small>⭐ {i.stars} yıldızla açılır</small>}<button disabled={!online||busy||!status.can} onClick={()=>setConfirm(i)}>{status.owned?'Sahipsin':'Satın al'}</button>{i.slot&&status.owned&&onCustomize&&<button type="button" aria-pressed={data.pet?.[i.slot]===i.value} disabled={busy} onClick={()=>run(async()=>{const saved=await onCustomize(i.slot,i.value);if(saved===false)return;if(i.slot==='toy'){requestToyPlay(i.value);onHome?.()}})}>{i.slot==='toy'?'Birlikte oyna':data.pet?.[i.slot]===i.value?'✓ Takılı':i.slot==='accessory'?'Tak':'Rengi seç'}</button>}{status.reason&&<small>{status.reason}</small>}{i.kind==='consumable'&&<><span>Stok: {stock}</span><button disabled={!online||busy||!stock} onClick={()=>run(()=>i.gift?onGift(i.id):onTreat(i.id))}>{i.gift?'Gönder':'Kullan'}</button></>}</article>})}</div>}
  {confirm?.billing?<div className="shop-confirm billing-confirm" role="dialog" aria-modal="true" aria-label="Test satın alma onayı"><p className="test-mode-banner">🧪 {confirm.label||TEST_MODE_LABEL}</p><h2>{confirm.billing.type==='pass'||confirm.billing.type==='collection'||confirm.billing.type==='cat'?confirm.billing.title:`${confirm.billing.diamonds} Elmas`}</h2>{confirm.billing.subtitle&&<small>{confirm.billing.subtitle}</small>}<p>{formatTry(confirm.billing.price)} · Kartından para çekilmez; ürün deneme amacıyla hesabına eklenir.</p><button autoFocus disabled={confirm.granting||!online} onClick={()=>answer(true)}>{confirm.granting?'Ekleniyor…':'Test satın almasını onayla'}</button><button disabled={confirm.granting} onClick={()=>answer(false)}>Vazgeç</button></div>
  :confirm?.exchange?<div className="shop-confirm" role="dialog" aria-modal="true" aria-label="Takas onayı"><h2>{confirm.exchange.diamonds} Elmas → {confirm.exchange.coins} Pati Parası</h2><p>Takas geri alınamaz. Pati Parası hemen bakiyene eklenir.</p><button autoFocus disabled={busy||!online} onClick={()=>exchange(confirm.exchange)}>Takası onayla</button><button disabled={busy} onClick={()=>setConfirm(null)}>Vazgeç</button></div>
  :confirm&&<div className="shop-confirm" role="dialog" aria-modal="true" aria-label="Satın alma onayı"><h2>{confirm.title}</h2><p>{confirm.price} Pati Parası karşılığında satın alınsın mı?</p><button autoFocus disabled={busy||!online} onClick={()=>run(()=>onBuy(confirm.id))}>Satın almayı onayla</button><button disabled={busy} onClick={()=>setConfirm(null)}>Vazgeç</button></div>}
  {burst&&<div className="shop-burst" key={burst.key} role="status" aria-live="polite"><span>{burst.text}</span></div>}
  {category!=='elmas'&&category!=='pass'&&category!=='kediler'&&category!=='kiler'&&<details className="shop-history"><summary>Son satın almalar</summary><ul>{state.history.slice(0,8).map(p=><li key={p.n}>{data.profiles?.[p.by]?.name||p.by}: {purchaseTitle(p.item)} · {p.price} Pati Parası</li>)}</ul>{!state.history.length&&<p>Henüz alışveriş yapmadınız.</p>}</details>}
 </section>
}
