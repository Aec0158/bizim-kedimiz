import {useEffect,useRef,useState} from 'react'
import {BowlFood as Utensils,Camera,CaretDown,Gift,Heart,Lightning,MusicNotes,X} from '@phosphor-icons/react'
import {GESTURES,SOCIAL_ACTIONS} from '../functions/world/interactions.js'
import {GIFT_KINDS} from './sharedLife.js'
import {useBackLayer} from './appBack.js'
import deferredPanel from './deferredPanel.jsx'
import './shared-home.css'
const CharacterEditor=deferredPanel(()=>import('./CharacterEditor.jsx'))

function Sheet({title,icon:Icon,onClose,children}){
 const ref=useRef(null)
 useBackLayer(true,onClose,72)
 useEffect(()=>{
  const dialog=ref.current
  if(!dialog.open)dialog.showModal()
  return()=>{if(dialog.open)dialog.close()}
 },[])
 return <dialog ref={ref} className="life-sheet" aria-label={title} onCancel={event=>{event.preventDefault();onClose()}}
  onClick={event=>{if(event.target===event.currentTarget)onClose()}}>
  <section>
   <header><h2>{Icon&&<Icon size={22} weight="duotone" aria-hidden="true"/>}{title}</h2>
    <button aria-label="Kapat" className="life-icon" type="button" onClick={onClose}><X size={20}/></button></header>
   {children}
  </section>
 </dialog>
}

export function CompactNeeds({value,onCare}){
 return <details className="life-needs">
  <summary aria-label="Bakım durumunu aç">
   {[['hunger','Yemek',Utensils],['joy','Mutluluk',Heart],['energy','Enerji',Lightning]].map(([id,title,Icon])=>
    <span className={'life-need-'+id} key={id} style={{'--need':value(id)+'%'}}>
     <Icon size={15} weight="duotone" aria-hidden="true"/><small>{title}</small><b>%{value(id)}</b>
    </span>)}
   <CaretDown size={13} aria-hidden="true"/>
  </summary>
  <div className="life-needs-details">
   {[['hunger','Yemek'],['joy','Mutluluk'],['energy','Enerji']].map(([id,title])=>
    <span key={id}>{title}<em>{value(id)<30?'İlgi istiyor':value(id)<60?'İyi':'Harika'}</em></span>)}
   <button type="button" onClick={onCare}>Bakıma git</button>
  </div>
 </details>
}

// The shared world's wardrobe is the same editor as "Karakterim" in the normal house.
export function AvatarWardrobe({look,onPreview,onSave,onClose}){
 return <CharacterEditor mode="edit" title="Karakterin" look={look} docked onPreview={onPreview} onSave={onSave} onClose={onClose}/>
}

export function GestureMenu({onAction,onClose}){
 return <Sheet title="Karakter hareketleri" icon={MusicNotes} onClose={onClose}>
  <div className="life-social-actions">
   {Object.entries(GESTURES).map(([kind,{label}])=><button key={kind} type="button" onClick={()=>{onAction(kind);onClose()}}>{label}</button>)}
  </div>
 </Sheet>
}

export function PeerMenu({name,onAction,onGift,onClose,actions=SOCIAL_ACTIONS}){
 const [gifting,setGifting]=useState(false)
 const [notice,setNotice]=useState('')
 const [busy,setBusy]=useState(false)
 async function selectGift(kind){
  setBusy(true)
  setNotice('')
  try{await onGift({kind,note:''});onClose()}
  catch(error){setNotice(error.message||'Hediye gönderilemedi.')}
  finally{setBusy(false)}
 }
 return <Sheet title={gifting?'Küçük bir hediye':name} icon={gifting?Gift:Heart} onClose={onClose}>
  <div className="life-social-actions">
   {gifting?Object.entries(GIFT_KINDS).map(([kind,title])=>
    <button key={kind} type="button" disabled={busy} onClick={()=>selectGift(kind)}>{title}</button>):
    <>
     {Object.entries(actions).map(([kind,{label}])=>
      <button key={kind} type="button" data-life-action={kind} onClick={()=>{onAction(kind);onClose()}}>
       {kind==='photo'&&<Camera size={18} aria-hidden="true"/>}{label}
      </button>)}
     {onGift&&<button type="button" onClick={()=>setGifting(true)}><Gift size={19} aria-hidden="true"/>Hediye ver</button>}
    </>}
  </div>
  {notice&&<p className="life-sheet-notice" role="status">{notice}</p>}
 </Sheet>
}

export function SharedInvitation({invite,name,onReply}){
 const [busy,setBusy]=useState(false)
 async function reply(value){setBusy(true);try{await onReply(value)}finally{setBusy(false)}}
 return <aside className="life-invitation" aria-label="Birlikte etkileşim isteği">
  <Heart size={20} weight="duotone" aria-hidden="true"/>
  <div><b>{name}</b><span>{SOCIAL_ACTIONS[invite.kind]?.label}</span></div>
  <button type="button" className="life-icon" aria-label="İsteği reddet" disabled={busy} onClick={()=>reply(false)}><X size={18}/></button>
  <button type="button" className="primary-button" disabled={busy} onClick={()=>reply(true)}>Kabul et</button>
 </aside>
}
