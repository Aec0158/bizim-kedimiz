import {useBackLayer} from './appBack.js'
import {Sun, MoonStars as Moon, Lamp as LampDesk, Check, CheckCircle, X, HouseLine, Couch, Bed, CookingPot, Bathtub, CaretRight, Medal, PaintBrush, DoorOpen, PawPrint, TShirt as Shirt, Camera, Eye, MusicNotes} from '@phosphor-icons/react'
import {careReadyAt} from './domain.js'
import {speechFor,speechDuration,readWelcomeDay,rememberWelcome,WELCOME} from './catSpeech.js'
import {catEmotion} from './catEmotion.js'
import {historyChange,historyStep} from './isometric.js'
import {lightingFor} from './houseLighting.js'
import {lazy,Suspense,useRef,useState,useEffect,useMemo} from 'react'
import {waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
import {accommodateDoors,resolveLayout,defaultRoomLayout,layoutIssue,doorAccessIssue,newPlacement,productById,WALL_SIDES,wallAlong,wallPointAt} from './roomCatalog.js'
import ExperienceSettings from './ExperienceSettings.jsx'
import {COLLECTIONS,collectionLayout,readDraft,keepDraft} from './homeExperience.js'
import {readPreferences,playSound,savePreferences,subscribePreferences} from './experiencePreferences.js'
import deferredPanel from './deferredPanel.jsx'
import {PantryCount} from './PantryStrip.jsx'
import PantryStoragePeek from './PantryStoragePeek.jsx'
import {facing,furnitureBase} from '../functions/world/navigation.js'
import {GESTURES} from '../functions/world/interactions.js'
import {useSharedHome} from './useSharedHome.js'
import {useHomeActors} from './homeActors.js'
import {AvatarWardrobe,GestureMenu,PeerMenu,SharedInvitation} from './SharedHomePanels.jsx'
import {avatarPalette,characterPlayers,lookOf} from './characterModel.js'
import EditorViewBar from './EditorViewBar.jsx'
const RoomDesigner=deferredPanel(()=>import('./RoomDesigner.jsx'))
const ArtPreview=deferredPanel(()=>import('./RoomDesigner.jsx').then(module=>({default:module.ArtPreview})))
const WallEditor=deferredPanel(()=>import('./WallEditor.jsx'))
const HouseRenderer=lazy(()=>import('./GodotHouse.jsx'))
export const rooms={home:'Salon',sleep:'Yatak Odası',feed:'Mutfak',bath:'Banyo'}
const ROOM_ICONS={home:Couch,sleep:Bed,feed:CookingPot,bath:Bathtub}
// Short captions under the room toolbar icons (the aria-labels stay the full sentences).
const LIGHT_CAPTION={day:'Gündüz',sunset:'Akşam',night:'Gece'}
function localStore(){try{return window.localStorage}catch{return null}}
const EMPTY=Object.freeze({})
// Küçük satır içi simge: açılış paketine yeni bir simge kütüphanesi parçası eklemez.
const MusicIcon=({off})=><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 17V5l10-2v12"/><circle cx="6.5" cy="17" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>{off&&<path d="M3 3l18 18"/>}</svg>
function RoomPicker({room,busy,onSelect}){
 const drawer=useRef(null)
 const [open,setOpen]=useState(false)
 const CurrentIcon=ROOM_ICONS[room]||Couch
 const close=()=>drawer.current?.close()
 useBackLayer(open,close,70)

 return <div className="room-picker">
  <button type="button" className="room-picker-trigger" aria-label={`Oda seç · ${rooms[room]}`} aria-haspopup="dialog" aria-expanded={open} onClick={()=>{
   drawer.current.showModal()
   setOpen(true)
  }}>
   <CurrentIcon size={18} weight="duotone" aria-hidden="true"/>
   <span>{rooms[room]}</span>
   <CaretRight size={14} weight="bold" aria-hidden="true"/>
  </button>
  <dialog ref={drawer} className="room-picker-drawer" aria-label="Odalar" onClose={()=>setOpen(drawer.current.open)} onClick={event=>{
   if(event.target===event.currentTarget)close()
  }}>
   <div className="room-picker-panel">
    <header>
     <h2><HouseLine size={21} aria-hidden="true"/> Odalar</h2>
     <button type="button" autoFocus aria-label="Oda menüsünü kapat" onClick={close}><X size={20} aria-hidden="true"/></button>
    </header>
    <nav className="room-picker-options" aria-label="Oda seçimi">
     {Object.entries(rooms).map(([id,name])=>{
      const Icon=ROOM_ICONS[id]
      const current=id===room
      return <button key={id} type="button" aria-current={current?'true':undefined} disabled={busy&&!current} onClick={()=>{
       close()
       onSelect(id)
      }}>
       <Icon size={21} weight={current?'fill':'duotone'} aria-hidden="true"/>
       <span>{name}</span>
       {current&&<Check size={17} weight="bold" aria-hidden="true"/>}
      </button>
     })}
    </nav>
   </div>
  </dialog>
 </div>
}
export default function HouseScene({active=true,room,onRoomChange,shop,premium=false,onShop,pet,onGames,now=Date.now(),houseCare=EMPTY,pantry,pantryReady=false,onPantry,onPantryTreat,onPantrySelect,pantryBusy=false,onMaintain,onFeed,onPet,onSleep,interior=EMPTY,roomLayouts=EMPTY,onSaveLayout,storageScope='demo',personality,stars=0,travelRequest,onTravelComplete,onAchievements,onWidgetRest,today=null,worldConfig=EMPTY}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[speech,setSpeech]=useState(null),speechId=useRef(0),busyRef=useRef(false),[editing,setEditing]=useState(false),[saving,setSaving]=useState(false),[command,setCommand]=useState(null),[draft,setDraft]=useState(null),[selected,setSelected]=useState(null),[dirty,setDirty]=useState(false),[preview,setPreview]=useState(null),sequence=useRef(0),baseRevision=useRef(0),sceneHost=useRef(null),frozenCat=useRef(null),history=useRef({undo:[],redo:[]}),draftRef=useRef(null),gesture=useRef(false),[preferences,setPreferences]=useState(readPreferences),[draftWarning,setDraftWarning]=useState(''),acting=useRef(false),[drawerExpanded,setDrawerExpanded]=useState(false),[furniture,setFurniture]=useState({}),[storage,setStorage]=useState(null)
 const [usingFallback,setUsingFallback]=useState(false)
 const [wardrobe,setWardrobe]=useState(false),[wardrobePreview,setWardrobePreview]=useState(null),[peer,setPeer]=useState('')
 const [editorWall,setEditorWall]=useState(''),[editorView,setEditorView]=useState('plan'),[editorTarget,setEditorTarget]=useState(null)
 const editorEye=editing&&editorView==='eye'&&!usingFallback
 const [gestures,setGestures]=useState(false)
 const [lifeNotice,setLifeNotice]=useState(''),[photoRequest,setPhotoRequest]=useState('')
 const lastLifeNotice=useRef(''),photoInFlight=useRef('')
 const insideView=!editing&&!usingFallback&&preferences.cameraMode==='inside'
 busyRef.current=busy
 useBackLayer(editing,()=>{if(!saving)cancel()},80)
 // Kiler storage: the tapped fridge / pantry cabinet stays open with its card until closed, a second
 // tap, another room, editing or a while without use.
 useBackLayer(!!storage&&!editing,()=>setStorage(null),51)
 useEffect(()=>{if(!storage)return;const timer=setTimeout(()=>setStorage(null),45000);return()=>clearTimeout(timer)},[storage])
 useEffect(()=>{setStorage(null);setSpeech(null);setPeer('')},[room])
 // Speech bubbles: small, at the scene's edge, and gone after a few seconds. Room-switch chatter is
 // skipped and the welcome line is said once a day.
 useEffect(()=>{if(!speech)return;const timer=setTimeout(()=>setSpeech(null),speechDuration(speech.text));return()=>clearTimeout(timer)},[speech])
 function hear(text){const at=Date.now(),shown=speechFor(text,{now:at,welcomeDay:readWelcomeDay(localStore()),traveling:busyRef.current});if(!shown)return;if(shown===WELCOME)rememberWelcome(localStore(),at);setSpeech(current=>({id:++speechId.current,text:shown,mood:current?.mood&&at-current.at<1500?current.mood:'',at}))}
 // Cat taps use the shared care transaction. During cooldown they only play a local reaction.
 function purr(){if(editing)return;setStorage(null);const at=Date.now(),wait=careReadyAt(pet,'pet')-at,mood=catEmotion(pet,at).label
  if(wait<=0&&onPet&&!acting.current){setSpeech({id:++speechId.current,text:'Mırr… ♡',mood,at});interact('pet');return}
  const minutes=Math.ceil(Math.max(0,wait)/60000)
  setSpeech({id:++speechId.current,text:wait>0?`Mırr… · ${minutes>=60?`${Math.floor(minutes/60)} sa ${minutes%60} dk`:`${minutes} dk`} sonra yine sevebilirsin`:'Mırr…',mood,at});setCommand({id:++sequence.current,type:'reaction',action:'pet'});playSound('pet',preferences)}
 function goTo(id){if(id===room||editing||!rooms[id])return;if(life.ready){life.send('room',{room:id});return}if(!busy)send('navigate',id)}
 function toggleStorage(kind){if(editing)return;setStorage(current=>current===kind?null:kind)}
 const preparedLayouts=useMemo(()=>Object.fromEntries(Object.keys(rooms).map(id=>[id,resolveLayout(id,roomLayouts?.[id],interior||{},pet)])),[roomLayouts,interior,pet.roomStyle])
 const personal=worldConfig.mode==='personal'
 const character=worldConfig.character
 const life=useSharedHome({mode:worldConfig.mode,home:worldConfig.home,uid:worldConfig.uid,layouts:preparedLayouts,
  pet,houseCare,personality,visible:active,person:worldConfig.person,localRoom:worldConfig.localRoom,onLocalCare:worldConfig.onLocalCare,
  startRoom:room,appearance:character?.own?{look:character.own,version:character.scene?.avatars?.[worldConfig.uid]?.version}:null,
  onPersonalCare:worldConfig.onPersonalCare})
 const partnerId=character?.scene?.order.find(id=>id!==worldConfig.uid)
 const readPartner=useHomeActors({enabled:active&&worldConfig.online&&worldConfig.mode!=='remote',
  home:worldConfig.home,uid:worldConfig.uid,peer:partnerId,actor:personal&&life.ready?life.actor:null,
  record:character?.scene?.avatars?.[partnerId]})
 useEffect(()=>{if(personal&&life.ready&&editing)life.send('cancel')},[personal,life.ready,editing])
 useEffect(()=>{
  const event=life.ownNotice
  if(!event||lastLifeNotice.current===event.id)return
  lastLifeNotice.current=event.id
  if(event.kind==='wardrobe'){if(personal)character.open();else setWardrobe(true)}
  if(event.kind==='fridge')setStorage('fridge')
  if(event.message)setLifeNotice(event.message)
 },[life.ownNotice?.id])
 useEffect(()=>{if(life.notice)setLifeNotice(life.notice)},[life.notice])
 useEffect(()=>{if(!lifeNotice)return;const timer=setTimeout(()=>setLifeNotice(''),3400);return()=>clearTimeout(timer)},[lifeNotice])
 useEffect(()=>{
  if(!photoRequest)return
  const timer=setTimeout(()=>{if(photoInFlight.current===photoRequest){photoInFlight.current='';setPhotoRequest('');setLifeNotice('Fotoğraf hazırlanamadı.')}},4000)
  return()=>clearTimeout(timer)
 },[photoRequest])
 function takePhoto(){
  if(photoInFlight.current||!life.pair)return
  const id=life.pair.id+'-photo-'+(++sequence.current)
  photoInFlight.current=id
  setPhotoRequest(id)
 }
 async function receivePhoto(id,image){
  if(id!==photoInFlight.current)return
  setPhotoRequest('')
  try {
   const {preparePhoto}=await import('./Album.jsx')
   const file=await fetch(image).then(response=>response.blob())
   await worldConfig.saveMemory?.({image:await preparePhoto(file),caption:'Evimizde birlikte'})
   setLifeNotice('Anınız albüme eklendi.')
  }catch(error){setLifeNotice(error.message||'Anı kaydedilemedi.')}
  finally{photoInFlight.current=''}
 }
 // "Göz hizası": first person at your own character's eyes. Only with a character in this house
 // (life.ready); without one the inside view stays as it is and the toggle is not offered.
 const eyeView=insideView&&life.ready&&preferences.firstPerson===true
 const shared=life.ready?{
  frame:()=>life.sceneFrame(wardrobePreview),send:life.send,personal,
  onPlayer:id=>{if(personal)tapCharacter(id);else if(id===life.id)setWardrobe(true);else setPeer(id)},
  onBlocked:()=>setLifeNotice('Odanın zemininde açık bir noktayı seç.'),
 }:null
 const live=preparedLayouts[room],layout=editing?draft:live
 const characters=life.ready&&!personal?null:character?.scene
 const characterFrame=useMemo(()=>{
  if(!characters)return null
  const ownPlayers=characterPlayers({...characters,order:[characters.self],room,layouts:preparedLayouts})
  const players=ownPlayers[characters.self]?{[characters.self]:ownPlayers[characters.self]}:{}
  const ownRecord=characters.avatars[characters.self]
  const ownLook=characters.preview||lookOf(ownRecord)
  const own=ownLook?{look:avatarPalette(ownLook),appearanceVersion:Number(ownRecord?.version)||0}:null
  return Object.keys(players).length||own?{players,own,waves:characters.waves,focus:characters.focus}:null
 },[characters,room,preparedLayouts])
 const wardrobeRequest=worldConfig.character?.sharedRequest,handledWardrobe=useRef(0)
 useEffect(()=>{
  if(!wardrobeRequest||wardrobeRequest===handledWardrobe.current||!life.ready||editing)return
  handledWardrobe.current=wardrobeRequest
  setWardrobe(true)
 },[wardrobeRequest,life.ready,editing])
 function tapCharacter(id){
  if(editing)return
  if(id===characters?.self){worldConfig.character.open();return}
  if(personal&&readPartner()?.id===id)setPeer(id)
 }
 function actWithPartner(kind){
  if(!personal)return life.send('invite',{peer,kind})
  const partner=readPartner()?.player
  if(!partner||life.local?.room!==partner.room){setLifeNotice('Partnerinle aynı odada buluş.');return}
  life.send('gesture',{kind,rotation:facing(life.local,partner)})
 }
 const issue=editing?layoutIssue(layout.items,room,frozenCat.current):''
 const lighting=lightingFor(preferences,now)
 const furnitureItems=Object.entries(layout.items).filter(([,v])=>['tv','basket','window'].includes(v.product))
 function interactFurniture(id){const item=layout.items[id];if(!item||editing)return;if(life.ready){life.send('object',{item:id});return}const key=`${room}:${id}`,active=!furniture[key];setFurniture(previous=>({...previous,[key]:active}));setNotice(`${{tv:'Televizyon',basket:'Oyuncak sepeti',window:'Pencere'}[item.product]} ${active?'açıldı':'kapandı'}. Bu etkileşim yalnız bu cihazda.`);setCommand({id:++sequence.current,type:'furniture',product:item.product,active})}
 function toggleLights(){changePreferences({lamps:lighting.lampsOn?'off':'on'})}
 const waterDue=waterNeedsChanging(houseCare?.water,now),litterDue=litterNeedsCleaning(houseCare?.litter,now)
 function send(type,target){setCommand({id:++sequence.current,type,room:target})}
 function toggleView(){
  changePreferences({cameraMode:insideView?'plan':'inside'})
  send('overview')
 }
 async function interact(action){if(acting.current)return;if(action==='play'){onGames();return}acting.current=true;try{const result=await ({pet:onPet,feed:onFeed,sleep:onSleep}[action]?.());if(result===true)setCommand({id:++sequence.current,type:'reaction',action})}catch(e){setNotice(e.message||'Bakım tamamlanamadı. Yeniden dene.')}finally{acting.current=false}}
 useEffect(()=>{if(!editing)return;const before=document.body.style.overflow,previous=document.activeElement;document.body.style.overflow='hidden';const root=sceneHost.current?.closest('.cozy-house');const focus=()=>[...(root?.querySelectorAll('button,input,select,summary,[tabindex]')||[])].filter(e=>!e.disabled&&e.tabIndex>=0&&e.offsetParent!==null);const task=requestAnimationFrame(()=>focus()[0]?.focus());const trap=e=>{if(e.key!=='Tab'||document.querySelector('.art-viewer'))return;const list=focus();if(!list.length)return;const first=list[0],last=list.at(-1);if(e.shiftKey&&(document.activeElement===first||!root.contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||!root.contains(document.activeElement))){e.preventDefault();first.focus()}};document.addEventListener('keydown',trap);return()=>{cancelAnimationFrame(task);document.body.style.overflow=before;document.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus()}},[editing])
 const travelSent=useRef(null)
 useEffect(()=>{
  if(!travelRequest||busy||editing)return
  if(room===travelRequest.target){
   const action=travelRequest.action
   if(personal&&life.ready&&['feed','water','litter','pet'].includes(action)){
    if(action==='pet')life.send('cat')
    else{
     const product=action==='feed'?'food':action
     const item=Object.entries(preparedLayouts[room].items).find(([,value])=>furnitureBase(value)===product)
     if(item)life.send('object',{item:item[0]})
     else setLifeNotice('Bu odada bakım kabı bulunamadı.')
    }
    onTravelComplete?.(true)
   }else if(!personal||life.ready)onTravelComplete?.()
   return
  }
  if(life.ready){
   if(travelSent.current===travelRequest.id)return
   travelSent.current=travelRequest.id
   life.send('room',{room:travelRequest.target})
  }else send('navigate',travelRequest.target)
 },[travelRequest?.id,busy,room,editing,life.ready,personal])
 const draftState=useRef(null)
 const draftKey=`bizim-layout-draft-${storageScope}-${room}`
 draftState.current={key:draftKey,dirty,editing}
 useEffect(()=>()=>{const state=draftState.current;if(state?.editing&&state.dirty&&draftRef.current)keepDraft(state.key,{layout:draftRef.current,baseRevision:baseRevision.current})},[])
 // The house stays mounted while another tab is shown so the Godot iframe keeps running.
 // Leaving the tab closes transient UI the way the former remount did; a dirty draft is kept.
 useEffect(()=>{if(active)return;const state=draftState.current;if(state?.editing&&state.dirty&&draftRef.current)keepDraft(state.key,{layout:draftRef.current,baseRevision:baseRevision.current});setEditing(false);setCurrent(null);setSelected(null);setDirty(false);setPreview(null);setSpeech(null);setStorage(null);setNotice('');setWardrobe(false);setWardrobePreview(null);setPeer('');setGestures(false)},[active])
 useEffect(()=>{if(editing&&dirty&&draft){const timer=setTimeout(()=>{if(!keepDraft(draftKey,{layout:draft,baseRevision:baseRevision.current}))setDraftWarning('Cihazda taslak saklanamadı. Kaydetmeden sayfayı kapatma.')},350);return()=>clearTimeout(timer)}},[draft,dirty,editing,draftKey])
 useEffect(()=>{if(!dirty)return;const warn=e=>{keepDraft(draftKey,{layout:draftRef.current,baseRevision:baseRevision.current});e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty,draftKey])
 function changePreferences(patch){const next={...readPreferences(),...preferences,...patch};setPreferences(next);savePreferences(next);if(patch.sound)playSound('pet',next)}
 useEffect(()=>subscribePreferences(setPreferences),[])
 function setCurrent(value){draftRef.current=value;setDraft(value)}
 function replace(next,checkpoint=true){if(saving)return;const old=draftRef.current;const change=historyChange(history.current,old,next,checkpoint);history.current={undo:change.undo,redo:change.redo};setCurrent(change.current);setDirty(true);setNotice('')}
 function undo(){if(saving)return;const h=history.current;if(!h.undo.length)return;const next=historyStep(h,draftRef.current,'undo');history.current={undo:next.undo,redo:next.redo};setCurrent(next.current);setEditorWall(next.current.items[selected]?.wall==='floor'?'':next.current.items[selected]?.wall||editorWall);setDirty(true)}
 function redo(){if(saving)return;const h=history.current;if(!h.redo.length)return;const next=historyStep(h,draftRef.current,'redo');history.current={undo:next.undo,redo:next.redo};setCurrent(next.current);setEditorWall(next.current.items[selected]?.wall==='floor'?'':next.current.items[selected]?.wall||editorWall);setDirty(true)}
 function focusEditor(wall=editorWall,item=selected){
  setEditorTarget({token:++sequence.current,wall,item:item??''})
 }
 function selectItem(id,focus=true){
  setSelected(id)
  if(id==null)return
  setDrawerExpanded(false)
  const side=draftRef.current?.items[id]?.wall
  const wall=Object.hasOwn(WALL_SIDES,side)?side:''
  setEditorWall(wall)
  if(editorEye&&focus)focusEditor(wall,id)
 }
 function inspectWall(side){
  const item=draftRef.current?.items[selected]?.wall===side?selected:null
  setSelected(item)
  setEditorWall(side)
  if(editorEye)focusEditor(side,item)
 }
 function showEditorPlan(){setEditorView('plan');setEditorWall('');send('overview')}
 function showEditorEye(){
  const side=editorEye?'':editorWall
  setEditorView('eye');setEditorWall(side);focusEditor(side,editorEye?null:selected)
 }
 function moveToWall(side){
  const old=draftRef.current,source=old.items[selected]
  if(!source||source.wall===side)return
  const others={...old.items}
  delete others[selected]
  try{
   const {value}=newPlacement(source.product,others,room,source.art,{color:source.color,scale:source.scale},{wall:side})
   patch(selected,value);setEditorWall(side)
   if(editorEye)focusEditor(side,selected)
  }catch(error){setNotice(error.message)}
 }
 function open(){setEditorWall('');setEditorView(eyeView?'eye':'plan');setEditorTarget(null);setDrawerExpanded(false);const pos=sceneHost.current?.querySelector('.illustrated-scene')?.dataset.catPosition?.split(',').map(Number);frozenCat.current=pos?.length===2&&(!personal||sceneHost.current?.querySelector('.illustrated-scene')?.dataset.catRoom===room)?{x:pos[0],z:pos[1]}:null;baseRevision.current=live.revision;const saved=readDraft(draftKey);history.current={undo:[],redo:[]};setDraftWarning('');if(saved&&saved.baseRevision===live.revision){setCurrent({...saved.layout,items:accommodateDoors(saved.layout.items,room)});setDirty(true);setNotice('Cihazındaki kaydedilmemiş taslak geri yüklendi.')}else{setCurrent(structuredClone(live));setDirty(false);setNotice(saved?'Ortak oda değiştiği için eski taslak uygulanmadı. Güncel düzen açıldı.':'')}setSelected(null);setStorage(null);setEditing(true);if(!eyeView)send('overview')}
 function cancel(){if(dirty&&!window.confirm('Kaydedilmemiş düzenlemeler silinsin mi?'))return;keepDraft(draftKey,null);setEditing(false);setCurrent(null);setSelected(null);setDirty(false);setNotice('')}
 function patch(id,changes,dragging=false){if(saving)return;const old=draftRef.current;if(!old?.items[id])return;const checkpoint=!dragging||!gesture.current;if(dragging)gesture.current=true;const value={...old.items[id],...changes};if(Object.hasOwn(WALL_SIDES,value.wall))Object.assign(value,wallPointAt(value.wall,wallAlong(value.wall,value),value.y));replace({...old,items:{...old.items,[id]:value}},checkpoint)}
 function add(product,art){try{const old=draftRef.current,next=newPlacement(product,old.items,room,art,{}, {cat:frozenCat.current,checkDoors:true,wall:editorWall});replace({...old,items:{...old.items,[next.id]:next.value}});selectItem(next.id);setNotice(`${productById(product).title} odaya eklendi.${next.value.scale<1?' Yer açmak için daha küçük boyut seçildi.':''} Düzeni kaydetmeyi unutma.`)}catch(e){setNotice(e.message)}}
 function duplicate(){const old=draftRef.current,source=old.items[selected];if(!source)return;try{const next=newPlacement(source.product,old.items,room,source.art,{rotation:source.rotation,scale:source.scale,color:source.color},{cat:frozenCat.current,checkDoors:true}),value=next.value;replace({...old,items:{...old.items,[next.id]:value}});selectItem(next.id)}catch(e){setNotice(e.message)}}
 function remove(){const items={...draftRef.current.items};delete items[selected];replace({...draftRef.current,items});setSelected(null)}
 function collection(id){const c=COLLECTIONS.find(v=>v.id===id);if(!c||stars<c.stars)return;if(dirty&&!window.confirm('Mevcut taslağın yerine bu koleksiyon yerleşsin mi?'))return;const next=collectionLayout(room,id);replace({...draftRef.current,...next});setSelected(null)}
 useEffect(()=>{if(!editing)return;const key=e=>{if(e.key==='Escape'&&!preview&&!e.defaultPrevented){e.preventDefault();cancel();return}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){e.preventDefault();e.shiftKey?redo():undo()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[editing,saving,preview])
 async function save(){if(saving||issue||!dirty)return;const access=doorAccessIssue(draft.items,room,frozenCat.current||undefined);if(access){setNotice(access);return}setSaving(true);setNotice('');try{await onSaveLayout(room,{items:draft.items,look:draft.look},baseRevision.current);keepDraft(draftKey,null);setEditing(false);setSelected(null);setCurrent(null);setDirty(false);playSound('reward',preferences);setNotice('Oda düzeni ikiniz için kaydedildi.');requestAnimationFrame(()=>sceneHost.current?.closest('.house')?.scrollIntoView({behavior:'smooth',block:'start'}))}catch(e){setNotice(e.message||'Kaydedilemedi. Bağlantını kontrol et.')}finally{setSaving(false)}}
 async function maintain(kind){if(saving)return;setSaving(true);setNotice('');try{await onMaintain(kind);setNotice(kind==='water'?'Su kabı tazelendi.':'Kum kabı temizlendi.')}catch(e){setNotice(e.message||'Bakım kaydedilemedi. Biraz sonra yeniden dene.')}finally{setSaving(false)}}
 return <section role={editing?'dialog':undefined} aria-modal={editing?true:undefined} aria-label={editing?'Oda düzenleme':undefined} data-house-view={insideView||editorEye?'inside':'plan'} data-editor-view={editing?(editorEye?'eye':editorWall?'wall':'plan'):undefined} className={`house immersive-house cozy-house ${life.ready?'house-shared':''} ${editing?'editing-house':''} ${editing&&drawerExpanded?'drawer-is-expanded':''} ${storage&&!editing?'storage-open':''}`}><header className="house-heading">{editing?<><div><h2>{rooms[room]}</h2></div><div className="editor-actions" role="group" aria-label="Düzenleme işlemleri"><button aria-label="Düzenlemeyi iptal et" disabled={saving} onClick={cancel}><X size={17} aria-hidden="true"/><span>İptal</span></button><button className="primary-button" aria-label="Düzeni kaydet" disabled={saving||!!issue||!dirty} onClick={save}><Check size={17} aria-hidden="true"/><span>{saving?'Kaydediliyor':'Kaydet'}</span></button></div></>:<RoomPicker room={room} busy={busy} onSelect={goTo}/>}{!editing&&<div className="room-scene-tools">{(life.ready||worldConfig.character)&&<button type="button" aria-label={life.ready&&!personal?'Karakterin':'Karakterim'} title={life.ready&&!personal?'Karakterin':'Karakterim'} onClick={()=>life.ready&&!personal?setWardrobe(true):character.open()}><Shirt size={20} weight="duotone"/></button>}{onAchievements&&<button aria-label="Görevler ve rozetler" title="Görevler ve rozetler" onClick={onAchievements}><Medal size={20} aria-hidden="true"/></button>}<button disabled={busy||saving} onClick={open} aria-expanded={false} aria-label="Evi düzenle" title="Evi düzenle"><PaintBrush size={20} aria-hidden="true"/></button><ExperienceSettings value={preferences} onChange={changePreferences} onOverview={()=>send('overview')} onFollow={life.ready?undefined:()=>send('follow')} insideView={insideView}><div className="room-quick" role="group" aria-label="Oda kontrolleri"><button aria-label="Oda ışığını değiştir" title={lighting.title} onClick={()=>changePreferences({lighting:({auto:'day',day:'sunset',sunset:'night',night:'day'})[preferences.lighting]||'day'})}>{lighting.mode==='night'?<Moon size={20} aria-hidden="true"/>:<Sun size={20} aria-hidden="true"/>}<span aria-hidden="true">{LIGHT_CAPTION[lighting.mode]||'Işık'}</span></button><button aria-label="Oda lambalarını aç veya kapat" aria-pressed={lighting.lampsOn} onClick={toggleLights}><LampDesk size={20} aria-hidden="true"/><span aria-hidden="true">Lamba</span></button><button className="music-toggle" aria-label={preferences.music!==false?'Müziği kapat':'Müziği aç'} title={preferences.music!==false?'Arka plan müziği açık':'Arka plan müziği kapalı'} onClick={()=>changePreferences({music:preferences.music===false})}><MusicIcon off={preferences.music===false}/><span aria-hidden="true">Müzik</span></button><button className="house-overview-toggle" aria-label="Bütün evi gör veya odaya dön" title="Bütün ev" onClick={e=>{changePreferences({cameraMode:'plan'});send(insideView?'whole-house':'house');e.currentTarget.closest('details')?.removeAttribute('open')}}><HouseLine size={20} aria-hidden="true"/><span aria-hidden="true">Tüm ev</span></button></div>{!storage&&furnitureItems.length>0&&<div className="furniture-interactions" role="group" aria-label="Odadaki eşyalar"><h4>Odadaki eşyalar</h4>{furnitureItems.map(([id,v])=><button key={id} aria-pressed={!!furniture[`${room}:${id}`]} onClick={()=>interactFurniture(id)}>{productById(v.product).title} · {furniture[`${room}:${id}`]?'Kapat':'Aç'}</button>)}</div>}</ExperienceSettings></div>}</header>{!editing&&!life.ready&&worldConfig.character?.prompt}<div ref={sceneHost} className={`house-view ${editing?'placing-items':''}`}>{editing&&<EditorViewBar eye={editorEye} canUseEye={!usingFallback} wall={editorWall} onPlan={showEditorPlan} onEye={showEditorEye} onWall={inspectWall}/>}<Suspense fallback={<div className="house-webgl" role="status">Oda hazırlanıyor…</div>}><HouseRenderer life={shared} avatars={characterFrame} onlineActor={readPartner} onAvatar={tapCharacter} onWardrobe={characters?()=>worldConfig.character.open():undefined} photoRequest={photoRequest} onPhoto={receivePhoto} cameraMode={insideView?'inside':'plan'} firstPerson={eyeView} editorEye={editorEye} editorTarget={editorTarget} onFallback={setUsingFallback} onWidgetRest={onWidgetRest} preparedLayouts={preparedLayouts} traveling={busy} storageScope={storageScope} personality={personality} furniture={furniture} onFurniture={interactFurniture} room={room} onRoomChange={next=>{onRoomChange(next);setNotice('');setSelected(null)}} pet={pet} now={now} layout={layout} editing={editing} placementIssue={issue} onCatMenu={purr} selected={selected} onSelect={id=>selectItem(id,false)} onPlace={(id,changes,dragging)=>patch(id,changes,dragging)} onDragStart={()=>{gesture.current=false}} preferences={preferences} onToggleLights={toggleLights} onArt={setPreview} houseCare={houseCare} pantry={pantry} pantryReady={pantryReady} onTravel={setBusy} onReaction={hear} onPet={onPet} onFeed={()=>interact('feed')} onMaintain={maintain} storageOpen={editing?'':storage||''} onStorage={toggleStorage} command={command}/></Suspense>{editing&&editorWall&&!editorEye&&<WallEditor wall={editorWall} room={room} layout={layout} selected={selected} onSelect={selectItem} onPlace={point=>patch(selected,point)} saving={saving}/>}
 {life.ready&&!editing&&life.invite&&<SharedInvitation key={life.invite.id} invite={life.invite} name={worldConfig.profiles?.[life.invite.from]?.name||'Partnerin'} onReply={accept=>life.send('reply',{invitation:life.invite.id,accept})}/>}
 {life.ready&&!editing&&life.pair?.kind==='photo'&&now>=life.pair.start&&now<life.pair.until&&<button type="button" className="life-photo primary-button" disabled={!!photoRequest} onClick={takePhoto}><Camera size={17}/>Fotoğrafı kaydet</button>}
 {lifeNotice&&!editing&&<p className="life-scene-notice" role="status">{lifeNotice}</p>}
 {life.ready&&wardrobe&&!editing&&<AvatarWardrobe look={life.look} onPreview={setWardrobePreview} onSave={look=>life.send('appearance',{look})} onClose={()=>{setWardrobe(false);setWardrobePreview(null)}}/>}
 {life.ready&&peer&&!editing&&<PeerMenu name={worldConfig.profiles?.[peer]?.name||'Partnerin'} onAction={actWithPartner} actions={personal?GESTURES:undefined} onGift={worldConfig.sendGift} onClose={()=>setPeer('')}/>}
 {life.ready&&gestures&&!editing&&<GestureMenu onAction={kind=>life.send('gesture',{kind})} onClose={()=>setGestures(false)}/>}
 {!editing&&!storage&&(!usingFallback||life.ready)&&<>
  {insideView&&<span className="house-look-hint">{eyeView?'Yürümek için zemine dokun · bakmak için sürükle':life.ready?'Yürümek için zemine dokun':'Etrafa bakmak için sürükle'}</span>}
  <div className="house-look-controls" role="group" aria-label="Ev kontrolleri">
   {life.ready&&<button type="button" className="house-gesture-toggle" aria-label="Karakter hareketleri" title="Karakter hareketleri" onClick={()=>setGestures(true)}><MusicNotes size={20} weight="duotone" aria-hidden="true"/></button>}
   {insideView&&!life.ready&&<button type="button" aria-label="Kediye bak" title="Kediye bak" onClick={()=>send('follow')}><PawPrint size={20} weight="duotone" aria-hidden="true"/></button>}
   {insideView&&life.ready&&<button type="button" className="house-eye-toggle" aria-pressed={eyeView} aria-label="Birinci şahıs: göz hizası" title="Birinci şahıs" onClick={()=>changePreferences({firstPerson:!eyeView})}><Eye size={19} weight={eyeView?'fill':'duotone'} aria-hidden="true"/>Göz hizası</button>}
   {!usingFallback&&<button type="button" className="house-view-toggle" onClick={toggleView}>
    {insideView?<HouseLine size={19} aria-hidden="true"/>:<DoorOpen size={19} aria-hidden="true"/>}
    {insideView?'Ev planı':'Odaya gir'}
   </button>}
  </div>
 </>}{!editing&&!storage&&today}{speech&&!editing&&<p key={speech.id} className="house-3d-reaction cat-speech" role="status"><b>{pet.name||'Misket'}{speech.mood&&<em> · {speech.mood}</em>}</b><span>{speech.text}</span></p>}</div>{storage&&!editing&&<PantryStoragePeek kind={storage} pantry={pantry} ready={pantryReady} busy={pantryBusy} onClose={()=>setStorage(null)} onOpen={tab=>{setStorage(null);onPantry?.(tab)}} onTreat={onPantryTreat} onSelect={onPantrySelect}/>}{!editing&&!storage&&<><nav className="house-compass room-switcher" aria-label="Odalar">{Object.keys(rooms).map(id=>{const Icon=ROOM_ICONS[id],here=id===room;return <button key={id} className={here?'is-current':''} aria-current={here?'true':undefined} disabled={busy&&!here} onClick={()=>goTo(id)}><Icon size={16} weight={here?'fill':'regular'} aria-hidden="true"/><span>{rooms[id]}</span></button>})}</nav><p className="house-caption">Bir odaya dokun ya da sahnede odanın üstüne dokun; iki parmakla uzaklaşıp bütün evi gör.</p></>}
 {editing&&<RoomDesigner room={room} wall={editorWall} eye={editorEye} onWall={moveToWall} onFocus={()=>focusEditor()} shop={shop} premium={premium} onShop={()=>{if(dirty)keepDraft(draftKey,{layout:draftRef.current,baseRevision:baseRevision.current});setEditing(false);onShop()}} expanded={drawerExpanded} onExpandedChange={setDrawerExpanded} layout={draft} selected={selected} onSelect={selectItem} onAdd={add} onPatch={changes=>patch(selected,changes)} onMoveStart={()=>{gesture.current=false}} onMove={changes=>patch(selected,changes,true)} onRemove={remove} onLook={look=>replace({...draftRef.current,look:{...draftRef.current.look,...look}})} onReset={()=>{if(window.confirm('Bu odadaki eşya düzeni varsayılana dönsün mü?')){replace({...draftRef.current,items:defaultRoomLayout(room)});setSelected(null)}}} onUndo={undo} onRedo={redo} canUndo={history.current.undo.length>0} canRedo={history.current.redo.length>0} onDuplicate={duplicate} onCollection={collection} stars={stars} onPreview={setPreview} issue={issue} saving={saving} dirty={dirty} notice={draftWarning||notice}/>}
 {!editing&&!storage&&(room==='feed'||room==='bath')&&<div className={`house-maintenance ${(room==='feed'?waterDue:litterDue)?'is-due':'is-done'}`}><span>{room==='feed'?waterDue?'Bugünün bakımı: taze su':'Su bugün tazelendi':litterDue?'Kum kabını temizleyelim':'Kum kabı temiz'}</span>{(room==='feed'?waterDue:litterDue)?<button disabled={saving||busy} onClick={()=>{const kind=room==='feed'?'water':'litter';const item=Object.entries(layout.items).find(([,v])=>furnitureBase(v)===kind);if(personal&&life.ready&&item)life.send('object',{item:item[0]});else maintain(kind)}}>{saving?'Kaydediliyor…':room==='feed'?'Suyu değiştir':'Kumu temizle'}</button>:<em className="care-done"><CheckCircle size={16} weight="fill" aria-hidden="true"/>Bugün tamam</em>}<PantryCount pantry={pantry} slot={room==='feed'?'water':'litter'} ready={pantryReady}/></div>}{!editing&&room==='home'&&(waterDue||litterDue)&&<div className="daily-care-hint">{waterDue&&<span>Mutfak · Suyu yenile</span>}{litterDue&&<span>Banyo · Kumu temizle</span>}</div>}{!editing&&notice&&<p className="maintenance-notice" role="status">{notice}</p>}{preview&&<ArtPreview id={preview} onClose={()=>setPreview(null)}/>}</section>
}
