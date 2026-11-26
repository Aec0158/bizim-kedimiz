import {useEffect,useMemo,useRef,useState} from 'react'
import {DiceFive,MagicWand,PencilSimple,X} from '@phosphor-icons/react'
import deferredPanel from './deferredPanel.jsx'
import CharacterPortrait from './CharacterPortrait.jsx'
import {avatarRecord,defaultAvatar,dismissPrompt,lookOf,promptDismissed,randomAvatar,readDraft,sameLook,writeDraft} from './characterModel.js'
import './character.css'
const CharacterEditor=deferredPanel(()=>import('./CharacterEditor.jsx'))

const localKey=room=>`bizim-avatars-${room}`
const avatarPath=(room,uid)=>`rooms/${room}/avatars/${uid}`
const EMPTY=Object.freeze({})
function readLocal(room){
 try{const value=JSON.parse(localStorage.getItem(localKey(room))||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{}}catch{return {}}
}
function writeLocal(room,value){localStorage.setItem(localKey(room),JSON.stringify(value))}
const versionOf=record=>Number(record?.version)||0

export default function useCharacters({firebaseReady,room,uid,person,members,member,shared=false,setToast,goHome}){
 const account=firebaseReady?uid:'demo'
 const scope=room&&uid&&member?`${room}:${uid}`:''
 const owner=members?.ownerUid
 const partner=members?.partnerUid
 const peer=owner===uid?partner:owner
 const [remote,setRemote]=useState(null),[remotePeer,setRemotePeer]=useState(null)
 const [connection,setConnection]=useState(null)
 const [device,setDevice]=useState(null)
 const [draftState,setDraftState]=useState(null)
 const [editor,setEditor]=useState(null)
 const [preview,setPreview]=useState(null)
 const [waveState,setWaveState]=useState(null)
 const [sharedRequest,setSharedRequest]=useState(0)
 const [hidden,setHidden]=useState(false)
 const seen=useRef(null),activeScope=useRef(scope)
 activeScope.current=scope

 const draft=draftState?.account===account?draftState.look:null
 function keepDraft(look){
  try{writeDraft(account,look);setDraftState({account,look})}
  catch{throw new Error('Karakter taslağı bu cihazda saklanamadı.')}
 }
 useEffect(()=>{setDraftState(account?{account,look:readDraft(account)}:null);close()},[account])
 useEffect(()=>{seen.current=null;setHidden(false)},[scope])

 useEffect(()=>{
  if(!scope)return
  let active=true
  const offs=[]
  const loadDevice=()=>setDevice({scope,records:readLocal(room)})
  const onStorage=event=>{if(!event.key||event.key===localKey(room))loadDevice()}
  const readDenied=()=>{if(active)setRemote({scope,record:null,allowed:false})}
  loadDevice()
  window.addEventListener('storage',onStorage)
  if(firebaseReady)Promise.all([import('./firebase.js'),import('firebase/database')]).then(([client,database])=>{
   if(!active)return
   offs.push(database.onValue(database.ref(client.db,avatarPath(room,uid)),snapshot=>{
    if(active)setRemote({scope,record:snapshot.val(),allowed:true})
   },readDenied))
   offs.push(database.onValue(database.ref(client.db,'.info/connected'),snapshot=>{
    if(active)setConnection({scope,online:snapshot.val()===true})
   }))
   if(peer)offs.push(database.onValue(database.ref(client.db,avatarPath(room,peer)),snapshot=>{
    if(active)setRemotePeer({scope,uid:peer,record:snapshot.val()})
   },()=>{if(active)setRemotePeer(null)}))
  }).catch(readDenied)
  return()=>{active=false;window.removeEventListener('storage',onStorage);offs.forEach(off=>off())}
 },[firebaseReady,scope,room,uid,peer])

 const local=device?.scope===scope?device.records:EMPTY
 const record=remote?.scope===scope?remote.record:null
 const pending=firebaseReady?local[uid]:null
 const peerRecord=remotePeer?.scope===scope&&remotePeer.uid===peer?remotePeer.record:null
 const connected=connection?.scope===scope&&connection.online
 const allowed=remote?.scope===scope&&remote.allowed
 const ready=!!scope&&(firebaseReady?remote?.scope===scope:device?.scope===scope)
 const avatars=useMemo(()=>{
  if(!firebaseReady)return local
  const saved=lookOf(pending)&&!sameLook(pending,record)?{...pending,version:versionOf(record)+1}:record
  return {...(saved&&{[uid]:saved}),...(peerRecord&&{[peer]:peerRecord})}
 },[firebaseReady,local,pending,record,uid,peerRecord,peer])
 const own=useMemo(()=>lookOf(avatars[uid]),[avatars,uid])

 const stamp=Object.entries(avatars).map(([id,record])=>id+':'+versionOf(record)).sort().join(',')
 useEffect(()=>{
  if(!ready)return
  const versions=Object.fromEntries(Object.entries(avatars).map(([id,record])=>[id,versionOf(record)]))
  if(seen.current){
   const fresh=Object.entries(versions).filter(([id,version])=>version>(seen.current[id]||0)).map(([id])=>id)
   if(fresh.length){const at=Date.now();setWaveState({scope,waves:Object.fromEntries(fresh.map(id=>[id,at]))})}
  }
  seen.current=versions
 },[stamp,ready,scope])

 function persist(look){
  if(!scope)throw new Error('Karakterini kaydetmek için evin açılmasını bekle.')
  if(sameLook(look,own))return
  const saved=readLocal(room)
  const next={...saved,[uid]:avatarRecord(look,Math.max(versionOf(saved[uid]),versionOf(record)))}
  try{writeLocal(room,next)}catch{throw new Error('Karakterin bu cihazda saklanamadı.')}
  setDevice({scope,records:next})
 }
 async function save(look){
  persist(look)
  setToast?.(firebaseReady&&!allowed&&ready?'Karakterin bu cihazda saklandı. Şu anda paylaşılamıyor.':
   firebaseReady&&!connected?'Karakterin saklandı. Bağlantı gelince partnerinle eşitlenecek.':'Karakterin kaydedildi ✨')
  return true
 }

 // Persist before asking the SDK to write: a web SDK transaction can wait for connectivity,
 // and its pending writes would otherwise disappear when the tab is closed.
 useEffect(()=>{
  const look=lookOf(pending)
  if(!allowed||!connected||!look)return
  Promise.all([import('./firebase.js'),import('firebase/database')]).then(async ([client,database])=>{
   if(activeScope.current!==scope||client.auth.currentUser?.uid!==uid)return
   const result=await database.runTransaction(database.ref(client.db,avatarPath(room,uid)),current=>
    sameLook(look,current)?undefined:avatarRecord(look,versionOf(current),database.serverTimestamp()),{applyLocally:false})
   const saved=result.snapshot.val()
   if(!sameLook(saved,look))return
   const next=readLocal(room),queued=next[uid]
   if(versionOf(queued)!==pending.version||queued.updatedAt!==pending.updatedAt||!sameLook(queued,pending))return
   delete next[uid]
   writeLocal(room,next)
   if(activeScope.current!==scope)return
   setRemote(previous=>previous?.scope===scope&&versionOf(previous.record)>versionOf(saved)?previous:{scope,record:saved,allowed:true})
   setDevice({scope,records:next})
  }).catch(()=>{})
 },[allowed,connected,pending,room,scope,uid])

 useEffect(()=>{
  if(!ready||!draft||shared)return
  try{if(!own)persist(draft);keepDraft(null)}
  catch(error){setToast?.(error.message)}
 },[ready,draft,shared,scope,own])

 function open(){
  goHome?.()
  if(shared){setSharedRequest(value=>value+1);return}
  setPreview(null)
  setEditor({id:Date.now(),account,scope,mode:own?'edit':'create',docked:true})
 }
 function close(){setEditor(null);setPreview(null)}
 const currentEditor=editor&&editor.account===account&&editor.scope===scope?editor:null
 const promptVisible=!shared&&ready&&!own&&!draft&&!currentEditor&&!hidden&&!promptDismissed(room,uid)
 function dismiss(){dismissPrompt(room,uid);setHidden(true)}

 const onboarding=shared||!account?null:<div className="character-card">
  <div className="character-card-figure" aria-hidden="true"><CharacterPortrait look={draft||defaultAvatar()} size={68}/></div>
  <div>
   <b>{draft?'Karakterin hazır':'Karakterini oluştur'}</b>
   <p>{draft?'Odaya girince evde seni bu minik hâlin karşılayacak.':'Evde seni temsil edecek minik hâlini seç. İstersen atlayıp sonra da yapabilirsin.'}</p>
   <div className="character-card-actions">
    <button type="button" className="character-card-main" onClick={()=>setEditor({id:Date.now(),account,scope,mode:'create',onboarding:true})}>
     {draft?<PencilSimple size={16} aria-hidden="true"/>:<MagicWand size={16} aria-hidden="true"/>}{draft?'Düzenle':'Tasarla'}</button>
    <button type="button" className="character-card-alt" aria-label="Rastgele bir karakter seç" onClick={()=>{try{keepDraft(randomAvatar())}catch(error){setToast?.(error.message)}}}>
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

 const ui=currentEditor?<CharacterEditor key={currentEditor.id} mode={currentEditor.mode} name={person} docked={!!currentEditor.docked}
  look={currentEditor.onboarding?(draft||defaultAvatar()):(own||draft||defaultAvatar())}
  onPreview={currentEditor.docked?setPreview:undefined} onClose={close}
  onSkip={currentEditor.onboarding?()=>{if(!draft)keepDraft(defaultAvatar());return true}:()=>save(defaultAvatar(uid===partner))}
  onSave={currentEditor.onboarding?look=>{keepDraft(look);setToast?.('Karakterin hazır ✨');return true}:save}/>:null

 const focused=!!currentEditor?.docked
 const waves=waveState?.scope===scope?waveState.waves:EMPTY
 const scene=useMemo(()=>shared?null:{self:uid,order:[...new Set([owner,partner,uid].filter(Boolean))],
  avatars,preview:focused?(preview||own||defaultAvatar()):null,focus:focused?uid:'',waves},
 [shared,uid,owner,partner,avatars,focused,preview,own,waves])
 return {
  open,ui,onboarding,prompt,sharedRequest,own,
  portrait:own?size=><CharacterPortrait look={own} size={size} bust/>:null,
  scene,
 }
}
