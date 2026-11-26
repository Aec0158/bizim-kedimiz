// "Karakterim": the chibi editor, used for the first character (onboarding), later edits in the
// normal house and the shared world's wardrobe. Docked, it leaves the house visible above the
// sheet so the Godot camera can show the live 3D preview.
import {useEffect,useRef,useState} from 'react'
import {Check,DiceFive,Eyeglasses,Scissors,Smiley,TShirt,X} from '@phosphor-icons/react'
import {AVATAR_OPTIONS,CHARACTER_TABS,FIELD_TITLES,randomAvatar,sameLook} from './characterModel.js'
import CharacterPortrait from './CharacterPortrait.jsx'
import {useBackLayer} from './appBack.js'
import './character.css'

const TAB_ICONS={hair:Scissors,face:Smiley,outfit:TShirt,extras:Eyeglasses}
// Pure colour choices are round swatches; styles (and coloured styles such as Şort) are labelled chips.
const SWATCHES=new Set(['skin','eyes','hairColor','topColor','shoes'])

export default function CharacterEditor({mode='edit',title,name,look,docked=false,onPreview,onSave,onClose,onSkip}){
 const ref=useRef(null),options=useRef(null)
 const [draft,setDraft]=useState(look)
 const [busy,setBusy]=useState(false)
 const [tab,setTab]=useState(0)
 const [notice,setNotice]=useState('')
 const [spin,setSpin]=useState(0)
 const creating=mode==='create'
 const heading=title||(creating?'Karakterini oluştur':'Karakterim')
 useBackLayer(true,onClose,72)
 useEffect(()=>{
  const dialog=ref.current
  if(!dialog.open)dialog.showModal()
  return()=>{if(dialog.open)dialog.close()}
 },[])
 useEffect(()=>{options.current?.scrollTo?.({top:0})},[tab])
 function update(next){
  setDraft(next)
  setNotice('')
  onPreview?.(next)
 }
 function shuffle(){
  let next=randomAvatar()
  for(let i=0;i<4&&sameLook(next,draft);i++)next=randomAvatar()
  setSpin(value=>value+1)
  update(next)
 }
 async function save(action){
  if(busy)return
  setBusy(true)
  setNotice('')
  try{if(await action())onClose()}
  catch(error){setNotice(error?.message||'Karakterin kaydedilemedi.')}
  finally{setBusy(false)}
 }
 const fields=CHARACTER_TABS[tab][2]
 return <dialog ref={ref} className={`character-sheet ${docked?'is-docked':''}`} aria-label={heading}
  onCancel={event=>{event.preventDefault();onClose()}} onClick={event=>{if(event.target===event.currentTarget)onClose()}}>
  <section>
   <header className="character-head">
    <div className="character-figure" key={spin} aria-hidden="true"><CharacterPortrait look={draft} size={docked?52:92} bust={docked}/></div>
    <div className="character-titles">
     <span className="eyebrow">{creating?'MİNİK HÂLİN':'GARDIROP'}</span>
     <h2>{heading}</h2>
     <p>{docked?'Evde canlı önizleme':name?`${name}, evde seni bu karakter temsil edecek.`:'Evde seni bu karakter temsil edecek.'}</p>
    </div>
    <button type="button" className="character-close" aria-label="Kapat" onClick={onClose}><X size={20}/></button>
   </header>
   <div className="character-toolbar">
    <div className="character-tabs" role="tablist" aria-label="Karakter bölümleri">
     {CHARACTER_TABS.map(([id,label],index)=>{
      const Icon=TAB_ICONS[id]
      return <button key={id} type="button" role="tab" id={`character-tab-${id}`} aria-selected={tab===index} aria-controls="character-options"
       onClick={()=>setTab(index)}><Icon size={18} weight={tab===index?'fill':'duotone'} aria-hidden="true"/><span>{label}</span></button>
     })}
    </div>
    <button type="button" className="character-random" onClick={shuffle} aria-label="Rastgele karakter"><DiceFive size={19} weight="duotone" aria-hidden="true"/><span>Rastgele</span></button>
   </div>
   <div className="character-options" id="character-options" role="tabpanel" aria-labelledby={`character-tab-${CHARACTER_TABS[tab][0]}`} ref={options}>
    {fields.map(field=>{
     const choices=AVATAR_OPTIONS[field],colored=SWATCHES.has(field)
     return <fieldset key={field}>
      <legend>{FIELD_TITLES[field]}<small>{choices.find(([id])=>id===draft[field])?.[1]}</small></legend>
      <div className={colored?'character-swatches':'character-chips'}>
       {choices.map(([id,label,color])=><button type="button" key={id} aria-label={label} title={label} aria-pressed={draft[field]===id}
        onClick={()=>update({...draft,[field]:id})}>
        {colored?<i style={{background:color}}/>:<>{color&&<i style={{background:color}}/>}<span>{label}</span></>}
        {colored&&draft[field]===id&&<Check className="character-tick" size={14} weight="bold" aria-hidden="true"/>}
       </button>)}
      </div>
     </fieldset>
    })}
   </div>
   {notice&&<p className="character-notice" role="alert">{notice}</p>}
   <footer className="character-foot">
    {creating&&onSkip?<button type="button" className="character-secondary" disabled={busy} onClick={()=>save(onSkip)}>Şimdilik atla</button>:
     <button type="button" className="character-secondary" onClick={onClose}>Vazgeç</button>}
    <button type="button" className="primary-button" disabled={busy} onClick={()=>save(()=>onSave(draft))}>
     <Check size={17} weight="bold" aria-hidden="true"/>{busy?'Kaydediliyor':creating?'Karakterimi kaydet':'Görünümü kaydet'}</button>
   </footer>
  </section>
 </dialog>
}
