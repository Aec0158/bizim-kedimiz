// Character glue for App.jsx and HouseScene: the members' saved looks (rooms/{room}/avatars),
// the onboarding draft, the gentle home prompt, the editor sheet and what the house should draw.
// Works without Cloud Functions; keeps App.jsx edits small.
import {useEffect,useRef,useState} from 'react'
import {DiceFive,MagicWand,PencilSimple,X} from '@phosphor-icons/react'
import deferredPanel from './deferredPanel.jsx'
import CharacterPortrait from './CharacterPortrait.jsx'
import {avatarRecord,defaultAvatar,dismissPrompt,lookOf,promptDismissed,randomAvatar,readDraft,writeDraft} from './characterModel.js'
import './character.css'
const CharacterEditor=deferredPanel(()=>import('./CharacterEditor.jsx'))

const localKey=room=>`bizim-avatars-${room}`
function readLocal(room){try{const value=JSON.parse(localStorage.getItem(localKey(room))||'{}');return value&&typeof value==='object'?value:{}}catch{return {}}}
function writeLocal(room,value){try{localStorage.setItem(localKey(room),JSON.stringify(value))}catch{}}
const versionOf=record=>Number(record?.version)||0

export default function useCharacters({firebaseReady,room,uid,person,members,member,shared=false,setToast,goHome}){
 const [remote,setRemote]=useState(null)
 const [status,setStatus]=useState('idle')
 const [local,setLocal]=useState(()=>room?readLocal(room):{})
 const [draft,setDraft]=useState(()=>readDraft())
 const [editor,setEditor]=useState(null)
 const [preview,setPreview]=useState(null)
 const [waves,setWaves]=useState({})
 const [sharedRequest,setSharedRequest]=useState(0)
 const [hidden,setHidden]=useState(false)
 const seen=useRef(null),syncing=useRef('')
 const latest=useRef(null)

 useEffect(()=>{setLocal(room?readLocal(room):{});setRemote(null);setStatus('idle');seen.current=null;setHidden(false)},[room,uid])
 useEffect(()=>{
  if(!room||!uid||!member)return
  if(!firebaseReady){
   const sync=()=>setLocal(readLocal(room))
   sync();setStatus('ready')
   window.addEventListener('storage',sync)
   return()=>window.removeEventListener('storage',sync)
  }
  let off,cancelled=false
  Promise.all([import('./firebase.js'),import('firebase/database')]).then(([client,database])=>{
   if(cancelled||!client.db)return
   // Own listener: a denied read (rules not deployed yet) keeps the look on this device only.
   off=database.onValue(database.ref(client.db,`rooms/${room}/avatars`),snapshot=>{setRemote(snapshot.val()||{});setStatus('ready')},()=>setStatus('denied'))
   if(cancelled)off()
  }).catch(()=>{if(!cancelled)setStatus('denied')})
  return()=>{cancelled=true;off?.()}
 },[firebaseReady,room,uid,member])

 // The house shows the newest of the shared record and a not-yet-synced copy on this device.
 const avatars={...(remote||{})}
 for(const [id,record] of Object.entries(local))if(versionOf(record)>versionOf(avatars[id]))avatars[id]=record
 const own=lookOf(avatars[uid])
 const ready=status==='ready'||status==='denied'

 // A member's character waves once whenever a newer version arrives (their own save included).
 const stamp=Object.entries(avatars).map(([id,record])=>id+':'+versionOf(record)).sort().join(',')
 useEffect(()=>{
  if(!ready)return
  const versions=Object.fromEntries(Object.entries(avatars).map(([id,record])=>[id,versionOf(record)]))
  if(seen.current){
   const fresh=Object.entries(versions).filter(([id,version])=>version>(seen.current[id]||0)).map(([id])=>id)
   if(fresh.length){const at=Date.now();setWaves(previous=>({...previous,...Object.fromEntries(fresh.map(id=>[id,at]))}))}
  }
  seen.current=versions
 },[stamp,ready])

 async function write(look,retry=false){
  const previous=Math.max(versionOf(remote?.[uid]),versionOf(local[uid])-(retry?1:0))
  const keepHere=()=>{const next={...readLocal(room),[uid]:avatarRecord(look,previous)};writeLocal(room,next);setLocal(next)}
  if(!firebaseReady){keepHere();return 'local'}
  try{
   const [client,database]=await Promise.all([import('./firebase.js'),import('firebase/database')])
   await database.set(database.ref(client.db,`rooms/${room}/avatars/${uid}`),avatarRecord(look,previous,database.serverTimestamp()))
   if(local[uid]){const next={...readLocal(room)};delete next[uid];writeLocal(room,next);setLocal(next)}
   return 'shared'
  }catch{if(!retry)keepHere();return 'device'}
 }
 async function save(look){
  const result=await write(look)
  if(result==='device')setToast?.('Karakterin bu cihazda saklandı; bağlantı gelince partnerinle eşitlenecek.')
  else setToast?.('Karakterin kaydedildi ✨')
  return true
 }
 latest.current={write,draft,own,local,remote}

 // The look chosen on the welcome screen is saved once the room membership exists; a look kept
 // only on this device is retried whenever the shared list is readable again.
 useEffect(()=>{
  if(!ready||!room)return
  const {draft,remote,local}=latest.current
  const key=room+':'+uid+':'+versionOf(local[uid])
  if(syncing.current===key)return
  const pending=status==='ready'&&firebaseReady&&versionOf(local[uid])>versionOf(remote?.[uid])?lookOf(local[uid]):null
  const first=draft&&!lookOf(remote?.[uid])&&!lookOf(local[uid])?draft:null
  const look=pending||first
  if(!look)return
  syncing.current=key
  latest.current.write(look,!!pending).then(()=>{if(first){writeDraft(null);setDraft(null)}})
 },[status,room,uid,stamp,draft])

 function open(){
  goHome?.()
  if(shared){setSharedRequest(value=>value+1);return}
  setPreview(null)
  setEditor({id:Date.now(),mode:own?'edit':'create',docked:true})
 }
 function close(){setEditor(null);setPreview(null)}
 const promptVisible=!shared&&!!room&&member&&ready&&!own&&!draft&&!editor&&!hidden&&!promptDismissed(room,uid)
 function dismiss(){dismissPrompt(room,uid);setHidden(true)}

 const onboarding=shared?null:<div className="character-card">
  <div className="character-card-figure" aria-hidden="true"><CharacterPortrait look={draft||defaultAvatar()} size={68}/></div>
  <div>
   <b>{draft?'Karakterin hazır':'Karakterini oluştur'}</b>
   <p>{draft?'Odaya girince evde seni bu minik hâlin karşılayacak.':'Evde seni temsil edecek minik hâlini seç. İstersen atlayıp sonra da yapabilirsin.'}</p>
   <div className="character-card-actions">
    <button type="button" className="character-card-main" onClick={()=>setEditor({id:Date.now(),mode:'create',onboarding:true})}>
     {draft?<PencilSimple size={16} aria-hidden="true"/>:<MagicWand size={16} aria-hidden="true"/>}{draft?'Düzenle':'Tasarla'}</button>
    <button type="button" className="character-card-alt" aria-label="Rastgele bir karakter seç" onClick={()=>{const look=randomAvatar();writeDraft(look);setDraft(look)}}>
     <DiceFive size={16} aria-hidden="true"/>Rastgele</button>
   </div>
  </div>
 </div>

 const prompt=promptVisible?<aside className="character-prompt" aria-label="Karakter önerisi">
  <span className="character-prompt-figure" aria-hidden="true"><CharacterPortrait look={defaultAvatar()} size={44}/></span>
  <span className="character-prompt-copy"><b>Karakterini oluştur</b><span>Evde seni temsil etsin</span></span>
  <button type="button" className="primary-button" onClick={open}><MagicWand size={15} aria-hidden="true"/><span>Oluştur</span></button>
  <button type="button" className="character-prompt-close" aria-label="Karakter önerisini kapat" onClick={dismiss}><X size={17}/></button>
 </aside>:null

 const ui=editor?<CharacterEditor key={editor.id} mode={editor.mode} name={person} docked={!!editor.docked}
  look={editor.onboarding?(draft||defaultAvatar()):(own||draft||defaultAvatar())}
  onPreview={editor.docked?setPreview:undefined} onClose={close}
  onSkip={editor.onboarding?close:()=>{dismissPrompt(room,uid);setHidden(true);close()}}
  onSave={editor.onboarding?async look=>{writeDraft(look);setDraft(look);setToast?.('Karakterin hazır ✨');return true}:save}/>:null

 const order=[...new Set([members?.ownerUid,members?.partnerUid,uid].filter(Boolean))]
 return {
  open,close,ui,onboarding,prompt,sharedRequest,own,ready,avatars,
  portrait:own?size=><CharacterPortrait look={own} size={size} bust/>:null,
  // Render data for the house: whose look goes where, the open editor's preview and the waves.
  scene:shared?null:{self:uid,order,avatars,preview:editor?.docked?(preview||own||defaultAvatar()):null,focus:editor?.docked?uid:'',waves},
 }
}
