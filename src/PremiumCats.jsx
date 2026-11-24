import {catAnimations} from './catAnimationSets.js'
import {useState} from 'react'
import {CAT_COLLECTIONS,catsIn,catPrice,collectionSinglesTotal} from './catCollections.js'
import {catStatus,catDisplayName,portraitUrl} from './catModel.js'
import {collectionStatus,catPurchaseStatus} from './elmasModel.js'
import {formatTry} from './billingCatalog.js'
import {TEST_PURCHASE_LABEL} from './billing.js'
import './cats.css'

// Portrait from /cats/<id>.webp (lazy). Until it loads, or if it is missing, a CSS cat in the
// cat's own palette is shown, so the card never looks broken.
export function CatPortrait({cat,size='card'}){
 const [state,setState]=useState('loading'),p=cat.palette
 return <span className={`cat-portrait cat-portrait-${size}`} style={{'--fur':p.fur,'--fur-accent':p.accent,'--eye-l':p.eyes[0],'--eye-r':p.eyes[1]}} data-portrait={state}>
  <span className="cat-portrait-fallback" aria-hidden="true"><i className="cat-ear cat-ear-l"/><i className="cat-ear cat-ear-r"/><i className="cat-face"><i className="cat-eye cat-eye-l"/><i className="cat-eye cat-eye-r"/><i className="cat-nose"/></i></span>
  {state!=='missing'&&<img src={portraitUrl(cat.id)} alt="" loading="lazy" decoding="async" width="160" height="160" onLoad={()=>setState('ready')} onError={()=>setState('missing')}/>}
 </span>
}

// Shop "Premium Kediler" section: one card per collection, every cat visible; only owned ones selectable.
// Each cat can also be bought on its own; the rest of the pack then costs PACK_PRICES[collection][remaining].
// onBuy(productId, {price, reward}): price is the quote shown in the confirm step (the rules check the real one).
export default function PremiumCats({elmas,pet,catNames,online,busy,billingReady,testMode,onBuy,onSelect,onTry,onSignature,onOpenCats}){
 return <div className="premium-cats">
  <p className="premium-cats-intro">Premium kediler yalnızca görünümdür: açlık, Pati Parası ve oyunlar değişmez. Bir koleksiyonu ya da tek bir kediyi aldığınızda ikinize birden açılır.</p>
  {testMode&&<p className="test-mode-note" role="note">🧪 {TEST_PURCHASE_LABEL}. Koleksiyonlar ve kediler deneme amacıyla odanıza eklenir.</p>}
  {CAT_COLLECTIONS.map(c=>{const status=collectionStatus(elmas,c.id),cats=catsIn(c.id),singles=collectionSinglesTotal(c.id),partial=status.can&&status.remaining<cats.length
   return <section key={c.id} className={`cat-collection cat-collection-${c.theme}`} aria-label={c.title}>
    <header className="cat-collection-head">
     <span className="cat-collection-ornament" aria-hidden="true"/>
     <div><h2>{c.title}</h2><p>{c.description}</p><small>{cats.length} kedi · tek seferlik · ikinize birden</small>
      {!status.owned&&<p className="cat-pack-price"><span>Paket: {partial?<s>{formatTry(c.price)}</s>:<b>{formatTry(c.price)}</b>}</span> <span>Tek tek: {formatTry(singles)}{singles>c.price&&` · Paketle tasarruf ${formatTry(singles-c.price)}`}</span>{partial&&<span className="cat-pack-left">Kalan {status.remaining} kedi · {formatTry(status.price)}{status.remainingSaving>0&&` (tek tek ${formatTry(status.remainingSingles)})`}</span>}</p>}
      {status.complete&&<p className="cat-pack-price">Bütün kedileri tek tek aldınız; koleksiyon tamam.</p>}</div>
     {status.owned?<b className="cat-owned-chip">✓ Sahip Olundu</b>:<button className="cat-buy" disabled={!online||busy||!billingReady||!status.can} onClick={()=>onBuy(c.id,{price:status.price,reward:'🐱 Koleksiyon açıldı'})}>{partial?`Kalan ${status.remaining} kediyi al · ${formatTry(status.price)}`:`Satın al · ${formatTry(status.price)}`}</button>}
    </header>
    <div className="cat-grid">{cats.map(cat=>{const s=catStatus(cat.id,{elmas,pet}),name=catDisplayName(cat.id,{pet,catNames}),buy=catPurchaseStatus(elmas,cat.id),price=formatTry(catPrice(cat.id))
     return <article key={cat.id} className={`cat-card ${s.unlocked?'is-owned':'is-locked'} ${s.selected?'is-selected':''}`} aria-label={cat.name}>
      <CatPortrait cat={cat}/>
      <span className={`cat-lock ${s.unlocked?'open':''}`}>{s.selected?'★ Evde':s.unlocked?'Sahip Olundu':'🔒 Kilitli'}</span>
      <h3>{name}</h3>
      {name!==cat.name&&<small className="cat-original">{cat.name}</small>}
      <small className="cat-collection-name">{c.short} · {s.source==='single'?'tek alındı':s.source==='collection'?'pakete dahil':`tek ${price} · pakette de var`}</small>
      <p>{cat.description}</p>
      <p className="cat-signature"><span aria-hidden="true">✦</span> {cat.signature.label}</p>
      <div className="cat-actions">
       <button type="button" onClick={()=>onTry(cat.id)} aria-label={`${cat.name} kedisini evde dene`}>Evde dene</button>
       {catAnimations(cat.id).map((animation,index)=><button key={animation.id} type="button" onClick={()=>onSignature(cat.id,index)} aria-label={index===0?`${cat.name} imza hareketini oynat`:`${cat.name} · ${animation.label}`}>{animation.label}</button>)}
      </div>
      {buy.can?<button type="button" className="cat-use cat-buy-one" disabled={!online||busy||!billingReady} onClick={()=>onBuy(cat.id,{price:buy.price,reward:`🐱 ${cat.name} sizin`})} aria-label={`${cat.name} · Satın al · ${price}`}>Satın al · {price}</button>
       :<button type="button" className="cat-use" disabled={!s.unlocked||s.selected||!online||busy} onClick={()=>onSelect(cat.id)} aria-label={s.selected?`${cat.name} seçili`:`${cat.name} kedisini seç`}>{s.selected?'Seçili':s.unlocked?'Kullan':'Kilitli'}</button>}
     </article>})}</div>
   </section>})}
  {onOpenCats&&<button type="button" className="cat-open-mine" onClick={onOpenCats}>Kedilerim ›</button>}
 </div>
}
