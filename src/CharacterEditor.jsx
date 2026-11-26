// "Karakterim": the chibi editor, used for the first character (onboarding), later edits in the
// normal house and the shared world's wardrobe. Docked, it leaves the house visible above the
// sheet so the Godot camera can show the live 3D preview.
import {useEffect,useRef,useState} from 'react'
import {Check,DiceFive,Eyeglasses,MagicWand,PersonSimple,Scissors,Smiley,Sparkle,TShirt,X} from '@phosphor-icons/react'
import {AVATAR_OPTIONS,AVATAR_PRESETS,CHARACTER_TABS,FIELD_TITLES,GENDER_FIELDS,SWATCH_FIELDS,applyPreset,avatarChoices,chooseOption,
 defaultAvatar,lookOf,randomAvatar,sameLook,withAvatarGender} from './characterModel.js'
import CharacterPortrait from './CharacterPortrait.jsx'
import CharacterPreview from './CharacterPreview.jsx'
import {useBackLayer} from './appBack.js'
import './character.css'

const TAB_ICONS={hair:Scissors,face:Smiley,body:PersonSimple,grooming:Sparkle,outfit:TShirt,extras:Eyeglasses,presets:MagicWand}
const SWATCHES=new Set(SWATCH_FIELDS)
const tabLabel=(id,label,gender)=>id==='grooming'&&gender==='male'?'Sakal':label

export default function CharacterEditor({mode='edit',title,name,look,docked=false,onPreview,onSave,onClose,onSkip}){
 const ref=useRef(null),options=useRef(null),strip=useRef(null)
 const [draft,setDraft]=useState(()=>lookOf(look)||defaultAvatar())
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
 useEffect(()=>{
  options.current?.scrollTo?.({top:0})
  strip.current?.querySelector('[aria-selected=true]')?.scrollIntoView?.({block:'nearest',inline:'nearest'})
 },[tab])
 function update(next){
  setDraft(next)
  setNotice('')
  onPreview?.(next)
 }
 function shuffle(){
  let next=randomAvatar(Math.random,draft.gender)
  for(let i=0;i<4&&sameLook(next,draft);i++)next=randomAvatar(Math.random,draft.gender)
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
 function keyTabs(event){
  const step={ArrowRight:1,ArrowLeft:-1}[event.key]
  if(!step)return
  event.preventDefault()
  const next=(tab+step+CHARACTER_TABS.length)%CHARACTER_TABS.length
  setTab(next)
  strip.current?.querySelectorAll('[role=tab]')[next]?.focus()
 }
 const [tabId,,fields]=CHARACTER_TABS[tab]
 const presets=AVATAR_PRESETS[draft.gender]||[]
 return <dialog ref={ref} className={`character-sheet ${docked?'is-docked':''}`} aria-label={heading}
  onCancel={event=>{event.preventDefault();onClose()}} onClick={event=>{if(event.target===event.currentTarget)onClose()}}>
  <section>
   <header className="character-head">
    {docked&&<div className="character-figure" key={spin} aria-hidden="true"><CharacterPortrait look={draft} size={52} bust/></div>}
    <div className="character-titles">
     <h2>{heading}</h2>
     <p>{docked?'Evde canlı önizleme':name?`${name}, evde seni bu karakter temsil edecek.`:'Evde seni bu karakter temsil edecek.'}</p>
    </div>
    <button type="button" className="character-close" aria-label="Kapat" onClick={onClose}><X size={20}/></button>
   </header>
   {!docked&&<CharacterPreview look={draft}/>}
   <div className="character-gender" role="group" aria-label="Cinsiyet">
    <span>Cinsiyet</span>
    {AVATAR_OPTIONS.gender.map(([id,label])=><button key={id} type="button" aria-pressed={draft.gender===id}
      onClick={()=>update(withAvatarGender(draft,id))}>{label}</button>)}
    <button type="button" className="character-random" onClick={shuffle} aria-label="Rastgele karakter"><DiceFive size={19} weight="duotone" aria-hidden="true"/><span>Rastgele</span></button>
   </div>
   <div className="character-tabs" role="tablist" aria-label="Karakter bölümleri" ref={strip} onKeyDown={keyTabs}>
    {CHARACTER_TABS.map(([id,label],index)=>{
     const Icon=TAB_ICONS[id]
     return <button key={id} type="button" role="tab" id={`character-tab-${id}`} aria-selected={tab===index} aria-controls="character-options"
      tabIndex={tab===index?0:-1} onClick={()=>setTab(index)}><Icon size={18} weight={tab===index?'fill':'duotone'} aria-hidden="true"/><span>{tabLabel(id,label,draft.gender)}</span></button>
    })}
   </div>
   <div className="character-options" id="character-options" role="tabpanel" aria-labelledby={`character-tab-${tabId}`} ref={options}>
    {tabId==='presets'&&<fieldset>
     <legend>Hazır stiller<small>Saç, kıyafet ve aksesuar birlikte</small></legend>
     <div className="character-presets">
      {presets.map(([id,label,preset])=>{
       const styled=applyPreset(draft,preset)
       return <button type="button" key={id} aria-label={label} aria-pressed={sameLook(styled,draft)} onClick={()=>update(styled)}>
        <span className="character-preset-figure" aria-hidden="true"><CharacterPortrait look={styled} size={62} bust/></span>
        <span>{label}</span>
       </button>
      })}
     </div>
    </fieldset>}
    {fields.filter(field=>!GENDER_FIELDS[field]||GENDER_FIELDS[field]===draft.gender).map(field=>{
     const choices=avatarChoices(field,draft.gender),colored=SWATCHES.has(field)
     return <fieldset key={field}>
      <legend>{FIELD_TITLES[field]}<small>{choices.find(([id])=>id===draft[field])?.[1]}</small></legend>
      <div className={colored?'character-swatches':'character-chips'}>
       {choices.map(([id,label,color])=><button type="button" key={id} aria-label={label} title={label} aria-pressed={draft[field]===id}
        onClick={()=>update(chooseOption(draft,field,id))}>
        {colored?<i className={color?undefined:'is-plain'} style={color?{background:color}:undefined}/>:<>{color&&<i style={{background:color}}/>}<span>{label}</span></>}
        {colored&&draft[field]===id&&<Check className="character-tick" size={14} weight="bold" aria-hidden="true"/>}
       </button>)}
      </div>
      {field==='headband'&&draft.hat!=='none'&&<p className="character-hint">Bir taç ya da toka seçersen şapka çıkarılır.</p>}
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
