import {ArrowArcLeft,ArrowArcRight,CaretDown,CaretUp,Crosshair,LockSimple,MagnifyingGlass,Plus,X} from '@phosphor-icons/react'
import {useMemo,useState,useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import {ARTWORKS,PRODUCTS,COLORS,MAX_ITEMS,WALL_SIDES,artworkById,productById} from './roomCatalog.js'
import {SHOP_INDEX,SHOP_ITEMS,ownsItem} from './shopModel.js'
import {passItemsFor} from './elmasModel.js'
import {useBackLayer} from './appBack.js'
import HoldButton from './HoldButton.jsx'
import useScreenTransition from './useScreenTransition.js'
import {COLLECTIONS} from './homeExperience.js'
import {drawPrinceArt} from './princeArt.js'

export function ArtImage({art,large=false}){
 const src=useMemo(()=>art.src?(large?art.src:art.thumb):drawPrinceArt(art.scene,large?2560:320).toDataURL('image/webp',.94),[art.id,large])
 return <img src={src} alt={art.title} loading={large?'eager':'lazy'} decoding="async"/>
}
export function ArtPreview({id,onClose}){
 const art=artworkById(id),[zoom,setZoom]=useState(false)
 useBackLayer(true,onClose,100)
 useEffect(()=>{
  const old=document.body.style.overflow
  document.body.style.overflow='hidden'
  const close=e=>{if(e.key==='Escape')onClose()}
  document.addEventListener('keydown',close)
  return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',close)}
 },[])
 if(!art)return null
 return createPortal(<div className="art-viewer" role="dialog" aria-modal="true" aria-label={art.title}>
  <header><div><h2>{art.title}</h2><p>{art.artist||art.collection} · {art.width} × {art.height} px</p></div><button autoFocus onClick={onClose}>✕ Kapat</button></header>
  <div className={`art-viewer-image ${zoom?'zoomed':''}`}><ArtImage art={art} large/></div>
  <footer><button onClick={()=>setZoom(v=>!v)}>{zoom?'Tamamını göster':'Ayrıntıya yaklaş'}</button><p>{art.credit}</p>{art.source&&<a href={art.source} target="_blank" rel="noreferrer">Eser bilgisi ve kaynak ↗</a>}</footer>
 </div>,document.body)
}

const ROOM_PICKS={
 home:['sideboard','recordPlayer','sofa','chair'],
 sleep:['dresser','bedThrow','bed','nightstand'],
 feed:['kitchenIsland','spiceRack','counter','dining'],
 bath:['linenTower','towelRail','vanity','bath']
}
const CATALOG_GROUPS=[
 ['room','Bu oda için'],['all','Tümü'],['wall','Duvar eşyaları'],['art','Tablolar'],
 ['seating','Oturma',['sofa','chair','bench','pouf','bed']],
 ['tables','Masalar',['table','dining','desk','nightstand']],
 ['storage','Dolap ve tezgâh',['sideboard','dresser','linenTower','kitchenIsland','shelf','cabinet','fridge','counter','vanity','piano','tv','bath']],
 ['lights','Aydınlatma',['lamp','tableLamp','starLamp','stringLights']],
 ['plants','Bitkiler',['plant','palm','cactus','flowers']],
 ['decor','Dekor',['recordPlayer','bedThrow','spiceRack','towelRail','clock','mirror','window','rug','artEasel']],
 ['cat','Kedi eşyaları',['cushion','catHouse','food','water','litter','basket','scratchingPost']]
]
const ART_COLLECTIONS=[...new Set(ARTWORKS.map(art=>art.collection))]
const tidyText=text=>text.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Mark}/gu,'').replaceAll('ı','i')
const thumb=product=>`/catalog-illustrated/${product.base||product.id}.webp`

function catalogProducts(category,room,products){
 if(category==='all')return products
 if(category==='wall')return products.filter(p=>p.mount==='wall')
 const ids=category==='room'?(ROOM_PICKS[room]||[]):CATALOG_GROUPS.find(([id])=>id===category)?.[2]||[]
 const suggested=products.filter(p=>category==='room'?p.room===room:p.group===category)
 return [...new Set([...suggested,...products.filter(p=>ids.includes(p.id)||ids.includes(p.base))])]
}

function Catalog({room,wall,category,onCategory,query,onQuery,artCollection,onArtCollection,shop,onShop,onAdd,onPreview,full,saving}){
 const scope=PRODUCTS.filter(p=>p.id!=='painting'&&(!wall||p.mount==='wall'))
 const categories=CATALOG_GROUPS.filter(([id])=>!wall||id==='wall'||id==='art'||(['lights','decor','storage'].includes(id)&&catalogProducts(id,room,scope).length))
 const current=categories.some(([id])=>id===category)?category:'wall'
 const term=tidyText(query.trim())
 const products=term?scope.filter(p=>tidyText(p.title).includes(term)):catalogProducts(current,room,scope)
 const artwork=term?ARTWORKS.filter(a=>tidyText([a.title,a.artist,a.collection].filter(Boolean).join(' ')).includes(term)):
  ['art','decor'].includes(current)?ARTWORKS.filter(a=>a.collection===artCollection):[]
 const count=products.length+artwork.length
 return <>
  <div className="catalog-search-row">
   <label className="catalog-search"><MagnifyingGlass size={17} aria-hidden="true"/>
    <input type="search" aria-label="Katalogda ara" placeholder="Eşya veya tablo ara" value={query} onChange={e=>onQuery(e.target.value)} autoComplete="off"/>
   </label>
   <span className="catalog-count" role="status">{count} ürün</span>
  </div>
  <div className="catalog-filters" role="group" aria-label="Eşya kategorisi">
   {categories.map(([id,title])=><button key={id} type="button" aria-pressed={!term&&current===id} onClick={()=>{onQuery('');onCategory(id)}}>{title}</button>)}
  </div>
  {!count&&<p className="editor-empty">Aramana uygun eşya bulunamadı.</p>}
  {products.length>0&&<div className="catalog-grid">
   {products.map(p=>{
    const locked=SHOP_INDEX[p.id]&&!ownsItem(shop,p.id)
    return <article key={p.id}>
     <button className="catalog-product-button" type="button" disabled={saving||full&&!locked} onClick={()=>locked?onShop():onAdd(p.id)}
      aria-label={locked?`${p.title} mağazada`:`${p.title} ekle`}>
      <img className="product-thumb" src={thumb(p)} alt="" loading="lazy" decoding="async"/>
      <b>{p.title}</b>
      <span>{locked?<LockSimple size={14} aria-hidden="true"/>:<Plus size={14} aria-hidden="true"/>}{locked?`${SHOP_INDEX[p.id].price} Pati Parası`:wall?'Duvara ekle':'Odaya ekle'}</span>
     </button>
    </article>
   })}
  </div>}
  {!term&&['art','decor'].includes(current)&&<div className="catalog-filters catalog-art-filter" role="group" aria-label="Tablo koleksiyonları">
   {ART_COLLECTIONS.map(title=><button key={title} type="button" aria-pressed={artCollection===title} onClick={()=>onArtCollection(title)}>{title}</button>)}
  </div>}
  {artwork.length>0&&<div className="catalog-grid catalog-art-grid">
   {artwork.map(art=><article key={art.id}>
    <button className="art-thumb" type="button" onClick={()=>onPreview(art.id)} aria-label={`${art.title} ayrıntıları`}><ArtImage art={art}/></button>
    <b>{art.title}</b>
    <button type="button" disabled={saving||full} aria-label={`${art.title} tablosunu ekle`} onClick={()=>onAdd('painting',art.id)}><Plus size={14} aria-hidden="true"/>Duvara ekle</button>
   </article>)}
  </div>}
 </>
}

function Swatches({value,label,colors=COLORS,onChange}){
 return <div className="color-swatches" role="group" aria-label={label}>
  {colors.map(color=><button key={color} type="button" style={{background:color}} aria-label={`${label} ${color}`} aria-pressed={value===color} onClick={()=>onChange(color)}/>)}
 </div>
}

function Surfaces({look,section,onSection,shop,premium,onShop,onLook}){
 const wallpaper=[
  ...[['plain','Sade'],['panels','Keten çizgiler'],['dots','Puantiyeler'],['stars','Yıldızlar'],['bricks','Tuğla']].map(([id,title])=>({id,title})),
  ...SHOP_ITEMS.filter(i=>i.wallpaper).map(i=>({id:i.wallpaper,title:i.title,price:i.price,locked:!ownsItem(shop,i.id)})),
  ...passItemsFor('wallpaper').map(i=>({id:i.value,title:i.title,locked:!premium&&look.wallpaper!==i.value}))
 ]
 return <div className="surface-options">
  <div className="catalog-filters" role="group" aria-label="Yüzeyler">
   {[['wall','Duvar'],['floor','Zemin'],['background','Dış fon']].map(([id,title])=><button key={id} type="button" aria-pressed={section===id} onClick={()=>onSection(id)}>{title}</button>)}
  </div>
  {section==='wall'&&<>
   <h4>Duvar rengi</h4>
   <Swatches value={look.wall} label="Duvar" onChange={wall=>onLook({wall})}/>
   <h4>Duvar kâğıdı</h4>
   <div className="surface-tiles">{wallpaper.map(({id,title,locked,price})=><button key={id} type="button"
    aria-pressed={(look.wallpaper||'plain')===id} onClick={()=>locked?onShop():onLook({wallpaper:id})}>
    <span className="surface-sample" data-pattern={id} style={{'--sample-color':look.wall}} aria-hidden="true"/>
    <b>{title}</b>{locked&&<small><LockSimple size={12} aria-hidden="true"/>{price?`${price} Pati Parası`:'Premium Pass'}</small>}
   </button>)}</div>
  </>}
  {section==='floor'&&<>
   <h4>Zemin rengi</h4>
   <Swatches value={look.floorColor} label="Zemin" onChange={floorColor=>onLook({floorColor})}/>
   <h4>Parke ve karo</h4>
   <div className="surface-tiles">{[['oak','Açık parke'],['walnut','Ceviz parke'],['stone','Karo']].map(([id,title])=>
    <button key={id} type="button" aria-pressed={look.floor===id} onClick={()=>onLook({floor:id})}>
     <span className="surface-sample" data-pattern={id} style={{'--sample-color':look.floorColor}} aria-hidden="true"/><b>{title}</b>
    </button>)}</div>
  </>}
  {section==='background'&&<>
   <button type="button" className="surface-theme-button" aria-pressed={!look.background||look.background==='#e8cbb0'} onClick={()=>onLook({background:'#e8cbb0'})}>Temama uy</button>
   <Swatches value={look.background} label="Dış fon" onChange={background=>onLook({background})}/>
  </>}
 </div>
}

function SelectedItem({value,product,eye,saving,onCatalog,onFocus,onMove,onMoveStart,onPatch,onDuplicate,onRemove,onWall,onPreview}){
 const onFloor=product.mount==='floor'
 const horizontal=value.wall==='left'||value.wall==='front'?-1:1
 const shift=amount=>WALL_SIDES[value.wall]?.axis==='x'?{z:value.z+amount*horizontal}:{x:value.x+amount*horizontal}
 return <div className="designer-selection">
  <div className="selection-header">
   <button type="button" className="add-another-product" onClick={onCatalog}><Plus size={15} aria-hidden="true"/>Başka eşya ekle</button>
   {eye&&<button type="button" onClick={onFocus}><Crosshair size={15} aria-hidden="true"/>Eşyaya bak</button>}
  </div>
  <p>{eye?(onFloor?'Zemine dokunarak taşı. Etrafa bakmak için sürükle.':'Duvara dokunarak taşı. Etrafa bakmak için sürükle.'):
   onFloor?'Eşyayı sürükle veya zeminde bir yer seç.':'Duvar üzerinde bir yer seç veya okları kullan.'}</p>
  <div className="placement-buttons">
   <HoldButton disabled={saving} onStart={onMoveStart} aria-label="Sola taşı" onAction={()=>onMove(shift(-.25))}>←</HoldButton>
   <HoldButton disabled={saving} onStart={onMoveStart} aria-label="İleri taşı" onAction={()=>onMove(onFloor?{z:value.z-.25}:{y:value.y+.25})}>↑</HoldButton>
   <HoldButton disabled={saving} onStart={onMoveStart} aria-label="Geri taşı" onAction={()=>onMove(onFloor?{z:value.z+.25}:{y:value.y-.25})}>↓</HoldButton>
   <HoldButton disabled={saving} onStart={onMoveStart} aria-label="Sağa taşı" onAction={()=>onMove(shift(.25))}>→</HoldButton>
   {onFloor&&<><button type="button" disabled={saving} onClick={()=>onPatch({rotation:(value.rotation+90)%360})}>Döndür ↻</button><output aria-label="Eşyanın yönü">{value.rotation}°</output></>}
  </div>
  <Swatches value={value.color} label="Eşya" onChange={color=>onPatch({color})}/>
  <div className="selection-tools">
   <label>Boyut<select aria-label="Eşya boyutu" value={value.scale} onChange={e=>onPatch({scale:Number(e.target.value)})}>{[.5,.75,1,1.25,1.5].map(v=><option key={v} value={v}>{Math.round(v*100)}%</option>)}</select></label>
   <button type="button" disabled={saving} onClick={onDuplicate}>Çoğalt</button>
   <button type="button" disabled={saving} onClick={onRemove}>Odadan kaldır</button>
  </div>
  {!onFloor&&<div className="wall-move-buttons" role="group" aria-label="Eşyayı başka duvara taşı">
   {Object.entries(WALL_SIDES).map(([side,{label}])=><button key={side} type="button" disabled={saving} onClick={()=>onWall(side)} aria-pressed={value.wall===side}>{label}</button>)}
  </div>}
  {value.product==='painting'&&<div className="selection-tools">
   <button type="button" onClick={()=>onPreview(value.art)}>Tabloyu yakından gör</button>
   <select aria-label="Tablo seçimi" value={value.art} onChange={e=>onPatch({art:e.target.value})}>{ARTWORKS.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select>
  </div>}
  {value.product==='tableLamp'&&<label>Yükseklik<input type="range" aria-label="Lamba yüksekliği" min="0" max="1.8" step=".1" value={value.y} onChange={e=>onPatch({y:Number(e.target.value)})}/></label>}
 </div>
}

export default function RoomDesigner({room,wall,eye,onWall,onFocus,layout,selected,onSelect,onAdd,onPatch,onMove,onMoveStart,onRemove,onLook,onReset,onPreview,issue,saving,dirty,notice,onUndo,onRedo,canUndo,canRedo,onDuplicate,onCollection,stars=0,shop,premium=false,onShop,expanded=false,onExpandedChange}){
 const [category,setCategory]=useState('room'),[query,setQuery]=useState(''),[artCollection,setArtCollection]=useState('Küçük Prens')
 const [section,setSection]=useState('catalog'),[surface,setSurface]=useState('wall')
 const value=layout.items[selected],product=value&&productById(value.product)
 const activeSection=section==='selection'&&!value?'catalog':section
 function showSection(next){
  if(next!=='selection'&&activeSection==='selection')onSelect(null)
  setSection(next)
 }
 useBackLayer(activeSection!=='catalog',()=>showSection('catalog'),90)
 const drawer=useRef(null),drag=useRef(null),settleFrame=useRef(null)
 const contentMotion=useScreenTransition(`${activeSection}:${wall}:${category}:${artCollection}:${surface}`)
 useEffect(()=>()=>cancelAnimationFrame(settleFrame.current),[])
 useEffect(()=>{if(contentMotion.current)contentMotion.current.scrollTop=0},[activeSection,wall,category,artCollection,surface])
 function startDrag(e){
  if(matchMedia('(min-width:900px)').matches||e.button!==0)return
  cancelAnimationFrame(settleFrame.current)
  drag.current={y:e.clientY,height:drawer.current.getBoundingClientRect().height,moved:false}
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 const viewportHeight=()=>drawer.current.closest('.editing-house').getBoundingClientRect().height
 function moveDrag(e){
  const d=drag.current
  if(!d||d.suppressClick)return
  const delta=d.y-e.clientY
  if(Math.abs(delta)<=4&&!d.moved)return
  d.moved=true
  const viewport=viewportHeight()
  drawer.current.classList.add('drawer-dragging')
  drawer.current.style.height=`${Math.max(viewport*.38,Math.min(viewport*.68,viewport-210,d.height+delta))}px`
 }
 function finishDrag(cancelled=false){
  const d=drag.current
  if(!d)return
  drawer.current.classList.remove('drawer-dragging')
  if(!d.moved){drag.current=null;return}
  onExpandedChange(cancelled?expanded:drawer.current.getBoundingClientRect().height>viewportHeight()*.55)
  settleFrame.current=requestAnimationFrame(()=>drawer.current?.style.removeProperty('height'))
  drag.current=cancelled?null:{suppressClick:true}
 }

 const items=Object.entries(layout.items),full=items.length>=MAX_ITEMS
 const mounted=wall?items.filter(([,item])=>item.wall===wall):items
 const title=value?.product==='painting'?artworkById(value.art)?.title||product.title:product?.title
 useEffect(()=>{if(selected!=null)setSection('selection')},[selected])
 const DrawerCaret=expanded?CaretDown:CaretUp
 const message=issue||notice||(full?'Oda dolu. Yer açmak için Odadakiler bölümünden eşya kaldır.':dirty?'Kaydedilmemiş değişiklikler var.':'')
 return <aside ref={drawer} className={`room-designer illustrated-drawer ${expanded?'drawer-expanded':''}`} aria-label="Oda düzenleme kataloğu">
  <header className="drawer-heading">
   <button type="button" className="drawer-grip" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={()=>finishDrag()} onPointerCancel={()=>finishDrag(true)}
    onClick={()=>{if(drag.current?.suppressClick){drag.current=null;return}onExpandedChange(!expanded)}}
    aria-expanded={expanded} aria-label={expanded?'Kataloğu küçült':'Kataloğu büyüt'}>
    <span className="drawer-handle"/><b>{activeSection==='selection'&&title?title:WALL_SIDES[wall]?.label||'Oda düzeni'}</b>
    <small>{items.length}/{MAX_ITEMS} eşya</small><DrawerCaret size={16} aria-hidden="true"/>
   </button>
   <button type="button" onClick={onUndo} disabled={!canUndo||saving} aria-label="Geri al"><ArrowArcLeft size={20} aria-hidden="true"/></button>
   <button type="button" onClick={onRedo} disabled={!canRedo||saving} aria-label="İleri al"><ArrowArcRight size={20} aria-hidden="true"/></button>
  </header>
  <nav className="drawer-sections" aria-label="Düzenleme bölümleri">
   {[['catalog','Katalog'],['items','Odadakiler'],['surfaces','Yüzeyler'],['collections','Koleksiyonlar'],...(value?[['selection','Eşya']]:[])].map(([id,label])=>
    <button type="button" key={id} aria-current={activeSection===id?'page':undefined} onClick={()=>showSection(id)}>{label}</button>)}
  </nav>
  <div ref={contentMotion} className="drawer-content">
   {activeSection==='catalog'&&<Catalog {...{room,wall,category,query,artCollection,shop,onShop,onAdd,onPreview,full,saving}} onCategory={setCategory} onQuery={setQuery} onArtCollection={setArtCollection}/>}
   {activeSection==='items'&&<div className="room-item-list">
    {!mounted.length&&<p className="editor-empty">{wall?'Bu duvarda eşya yok.':'Bu odada eşya yok.'}</p>}
    {mounted.map(([id,item])=>{
     const p=productById(item.product)
     if(!p)return null
     const art=p.id==='painting'?artworkById(item.art):null
     return <button key={id} type="button" aria-pressed={id===selected} onClick={()=>{onSelect(id);setSection('selection')}}>
      {art?<img alt="" src={art.thumb||thumb(p)} loading="lazy"/>:<img alt="" src={thumb(p)} loading="lazy"/>}
      <span>{art?.title||p.title}</span><small>{WALL_SIDES[item.wall]?.label||'Zemin'}</small>
     </button>
    })}
    <button type="button" className="reset-layout" disabled={saving} onClick={onReset}>Odayı başlangıç düzenine döndür</button>
   </div>}
   {activeSection==='selection'&&value&&<SelectedItem {...{value,product,eye,saving,onFocus,onMove,onMoveStart,onPatch,onDuplicate,onRemove,onWall,onPreview}} onCatalog={()=>showSection('catalog')}/>}
   {activeSection==='surfaces'&&<Surfaces look={layout.look} section={surface} onSection={setSurface} {...{shop,premium,onShop,onLook}}/>}
   {activeSection==='collections'&&<div className="collection-grid">
    {COLLECTIONS.map(c=><article key={c.id}>
     <div className="collection-palette" aria-hidden="true">{[c.wall,c.floorColor,c.fabric,c.plant].map((color,i)=><span key={i} style={{background:color}}/>)}</div>
     <b>{c.title}</b>
     <button type="button" disabled={saving||stars<c.stars} onClick={()=>onCollection(c.id)}>{stars<c.stars?<><LockSimple size={14} aria-hidden="true"/>{c.stars} yıldız</>:'Odaya uygula'}</button>
    </article>)}
   </div>}
  </div>
  <footer className="drawer-footer" data-empty={!message}><p role="status" className={issue?'placement-error':''}>{message}</p></footer>
 </aside>
}
