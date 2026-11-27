import {pendingToyPlay,acknowledgeToyPlay} from './toyPlay.js'
import {HomeLoading} from './StartupLoader.jsx'
import {traceStartup} from './startupTrace.js'
import {startupEngineStart,startupSceneStart,startupStage,startupSnapshot,subscribeStartup} from './startupProgress.js'
import {themedExterior,readTheme} from './themes.js'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {createCatBehavior} from './catBehavior.js'
import {dimensions,bounds} from './roomCatalog.js'
import {lightingFor} from './houseLighting.js'
import {bowlHasFood,waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
import IllustratedHouse from './IllustratedHouse.jsx'
import bundle from './godotBundle.json'
import {prepareHomeFiles,requestHomePersistence,previewSignature,readHomePreview,saveHomePreview} from './homeFiles.js'
import {subscribeCatPreview,catPreviewSnapshot,presentedCharacter,pendingSignature,acknowledgeSignature} from './catPreview.js'
import {selectedCat} from './catModel.js'
import {catEffectsEnabled} from './experiencePreferences.js'
import {godotPantrySummary} from './pantryModel.js'
import {storageSpots,STORAGE_ROOM} from './pantryStorage.js'
import {holdFrames,watchFrames} from './godotFrameGate.js'
import {createAutoQuality,effectiveRendering,readRenderLevel,saveRenderLevel} from './autoQuality.js'
import {hasObjectAction} from '../functions/world/interactions.js'
import {withWaves} from './characterModel.js'

// Firebase and domain rules stay in the authenticated parent. The iframe receives
// only render data, never credentials, tokens, messages or write capabilities.
export default function GodotHouse(props){
 const startup=useSyncExternalStore(subscribeStartup,startupSnapshot)
 const host=useRef(null),frame=useRef(null),latest=useRef(props),[failed,setFailed]=useState(false),[paintedRoom,setPaintedRoom]=useState(null)
 const exterior=themedExterior(props.layout?.look?.background,readTheme())
 // "Evde dene" is local-only: the tried cat replaces the room's selected cat on this device until it expires.
 const catPreview=useSyncExternalStore(subscribeCatPreview,catPreviewSnapshot)
 props={...props,pet:{...props.pet,character:presentedCharacter(selectedCat(props.pet),catPreview)},layout:{...props.layout,look:{...props.layout?.look,background:exterior}}}
 const [installation,setInstallation]=useState({ready:false,done:0,total:bundle.files.length,error:''}),[retry,setRetry]=useState(0),[captureVersion,setCaptureVersion]=useState(0)
 const signature=previewSignature(props),scope=props.storageScope||'demo'
 // The whole house is built once: after the first draw a room switch only moves the camera, so
 // the house stays visible (no loading cover) while the next room is focused.
 const painted=paintedRoom!==null
 const [show3D,setShow3D]=useState(false)
 const quickView=startup.dataReady&&!show3D
 latest.current={...props,show3D}
 useEffect(()=>{
  if(paintedRoom===props.room&&!props.editing&&!props.traveling)setShow3D(true)
 },[paintedRoom,props.room,props.editing,props.traveling])
 useEffect(()=>{props.onFallback?.(failed||quickView)},[failed,quickView,props.onFallback])
 useEffect(()=>{startupSceneStart()},[props.room])
 useEffect(()=>{traceStartup('mount');return()=>traceStartup('unmount')},[])
 useEffect(()=>{
  let alive=true
  setInstallation({ready:false,done:0,total:bundle.files.length,error:''})
  prepareHomeFiles(bundle,{onProgress:progress=>{if(alive){setInstallation(previous=>({...previous,...progress}));startupStage('files',progress.totalBytes?progress.loadedBytes/progress.totalBytes:progress.done/progress.total)}}}).then(result=>{if(alive){startupStage('files',1);setInstallation(previous=>({...previous,ready:true,persisted:result.persisted}))}}).catch(()=>{if(alive)setInstallation(previous=>({...previous,error:'3B ev indirilemedi.'}))})
  const persist=()=>{requestHomePersistence()}
  window.addEventListener('pointerdown',persist,{once:true})
  return()=>{alive=false;window.removeEventListener('pointerdown',persist)}
 },[retry])
 useEffect(()=>{
  if(!painted||props.editing||props.traveling||readHomePreview(localStorage,scope,props.room,signature))return
  const timer=setTimeout(()=>{if(!document.hidden)frame.current?.contentWindow?.postMessage({type:'bizim-capture'},location.origin)},1800)
  return()=>clearTimeout(timer)
 },[painted,props.editing,props.traveling,props.command?.id,signature,captureVersion])
 useEffect(()=>{
  if(!painted||props.editing||!props.photoRequest)return
  const timer=setTimeout(()=>frame.current?.contentWindow?.postMessage({type:'bizim-capture',id:props.photoRequest},location.origin),90)
  return()=>clearTimeout(timer)
 },[painted,props.editing,props.photoRequest])
 useEffect(()=>{
  if(failed||!installation.ready||!startup.dataReady)return
  startupEngineStart();setPaintedRoom(null)
  let cat=createCatBehavior(props.room,{walkThrough:true})
  let ready=false,alive=true,last=performance.now(),elapsed=0,layoutSource=null,layout=null,layoutSignature='',raf=0,nextSend=0,sceneKey='',sceneRevision=0,pantrySource=null,pantry,spots=null,spotsSource=null,roomsSource=null,roomsSignature=''
  const origin=location.origin;let scenePainted=false,resting=false,lastTravel=false,lastLifeToy=''
  // Automatic quality steps (autoQuality.js): judged from the engine's own frame pacing once the
  // whole house is built and visible; while it is not, the controller keeps settling.
  let auto=null,autoKey='',autoQuality='',renderLevel=0,prewarmed=false,framePaused=true,stopFrames=()=>{}
  const engineFrame=(ms,at)=>{
   if(!auto)return
   if(!scenePainted||!prewarmed||!visible||document.hidden){framePaused=true;return}
   if(framePaused){auto.settle(at);framePaused=false;return}
   const step=auto.sample(at,ms)
   if(step!==null){renderLevel=step;saveRenderLevel(localStorage,autoQuality,step)}
  }
  function receive(e){
   if(!alive||!host.current||e.origin!==origin||e.source!==frame.current?.contentWindow||e.data?.type!=='bizim-3d')return
   const p=latest.current,{action,id,point}=e.data
   if(action==='boot'){stopFrames();holdFrames(frame.current?.contentWindow,false);startupEngineStart(true);setPaintedRoom(null);ready=false;scenePainted=false;prewarmed=false;framePaused=true;layoutSource=null;layoutSignature='';roomsSource=null;roomsSignature='';armTimeout();return}
   if(action==='ready'){if(ready){armTimeout();startupEngineStart(true);setPaintedRoom(null);scenePainted=false;}startupStage('engine',1);ready=true;stopFrames();stopFrames=watchFrames(frame.current?.contentWindow,engineFrame);layoutSource=null;layoutSignature='';roomsSource=null;roomsSignature='';host.current.dataset.ready='true';syncVisibility();return}
   if(action==='prewarmProgress'){startupStage('rooms',e.data.done/(e.data.total+1));return}
   if(action==='prewarmReady'){startupStage('rooms',1);prewarmed=true;host.current.dataset.prewarm=JSON.stringify(e.data);return}
   if(action==='sceneReady'||action==='resumed'){if(e.data.room!==p.room)return;startupStage('scene',1);scenePainted=true;clearTimeout(timeout);setPaintedRoom(e.data.room);setCaptureVersion(value=>value+1);host.current.dataset.renderedRoom=e.data.room;host.current.dataset.cacheHit=String(e.data.cacheHit);host.current.dataset.buildMs=String(e.data.buildMs);return}
   if(action==='preview'){
    if(e.data.captureId&&p.photoRequest===e.data.captureId){p.onPhoto?.(e.data.captureId,e.data.image);return}
    if(!p.editing&&e.data.room===p.room&&e.data.revision===sceneRevision)saveHomePreview(localStorage,p.storageScope||'demo',p.room,previewSignature(p),e.data.image)
    return
   }
   if(action==='error'){startupStage('fallback',1);setFailed(true);return}
   // Godot consumed a signature request: stop sending it and hold the cat still while it plays.
   if(action==='signature'){acknowledgeSignature(Number(e.data.at));if(e.data.played&&!p.life)cat.perform(Number(e.data.length));host.current.dataset.signature=`${e.data.id||''}:${e.data.played?'played':'skipped'}`;host.current.dataset.signatureCount=String(Number(host.current.dataset.signatureCount||0)+1);return}
   if(action==='glide'){host.current.dataset.glide=String(e.data.t);host.current.dataset.glideRoom=String(e.data.room||'');return}
   if(action==='camera'){
    const data=host.current.dataset
    data.cameraMode=e.data.mode||'plan'
    data.cameraZoom=String(e.data.zoom)
    data.cameraYaw=String(e.data.yaw||0)
    data.overview=String(!!e.data.overview)
    data.cameraView=e.data.view||''
    if(e.data.mode==='inside'&&(e.data.yaw||e.data.pitch))data.lookMoved='true'
    return
   }
   if(action==='projection'&&Array.isArray(point)){host.current.dataset.selectionScreen=[Number(point[0])*host.current.clientWidth,Number(point[1])*host.current.clientHeight].map(v=>v.toFixed(1)).join(',');return}
   // Members' characters in the normal house: which looks Godot has actually dressed.
   if(action==='avatars'){host.current.dataset.avatarsDressed=String(e.data.dressed||'');return}
   if(action==='peerProjection'&&Array.isArray(point)){host.current.dataset.peerScreen=point.length===2?point.join(','):'';host.current.dataset.peerProjectionMode=e.data.mode;return}
   if(!p.show3D)return
   if(p.editing){
    if(action==='select'&&p.layout.items[id]){p.onDragStart?.();p.onSelect(id)}
    if(action==='place'&&p.layout.items[id]&&point&&['x','y','z'].every(k=>Number.isFinite(point[k]))){p.onPlace(id,point,e.data.drag===true)}
    return
   }
   if(p.life){
    if(action==='player'){p.life.onPlayer(id);return}
    if(action==='blocked'){p.life.onBlocked();return}
    if(action==='walk'&&point&&Number.isFinite(point.x)&&Number.isFinite(point.z)){p.life.send('move',{room:p.room,point});return}
    if(['door','room'].includes(action)&&p.preparedLayouts?.[id]&&id!==p.room){p.life.send(action,{room:id});return}
    if(action==='cat'){p.life.send('cat');return}
    if(action==='storage'&&id==='fridge'){
     const entry=Object.entries(p.layout.items).find(([,item])=>item.product==='fridge')
     if(entry){p.life.send('object',{item:entry[0]});return}
    }
    if(action==='item'&&hasObjectAction(p.layout.items[id]?.product)){p.life.send('object',{item:id});return}
    if(action==='item'&&point&&Number.isFinite(point.x)&&Number.isFinite(point.z)){p.life.send('move',{room:p.room,point});return}
    if(['walk','door','room'].includes(action))return
   }
   // A tap on a member's character: your own opens "Karakterim".
   if(action==='player'){p.onAvatar?.(id);return}
   // Kiler storage: a tap on the drawn pantry cabinet / fridge, or on the kitchen's fridge item.
   if(action==='storage'){const kind=e.data.storage||id;if(kind==='fridge'||kind==='pantry')p.onStorage?.(kind);return}
   if(cat.state.journey)return
   // A tap on another room of the house (or its floor) focuses it; the cat follows through its door.
   if(action==='room'){if(id!==p.room&&p.preparedLayouts?.[id])cat.go(id);return}
   if(action==='cat')p.onCatMenu?.()
   if(action==='door')cat.travel(id)
   if(action==='walk'&&point&&Number.isFinite(point.x)&&Number.isFinite(point.z))cat.moveTo(point)
   if(action==='item'){
    const v=p.layout.items[id];if(!v)return
    // The wardrobe (dolap) changes clothes, as it does in the shared world.
    if(v.product==='cabinet'&&p.onWardrobe){p.onWardrobe();return}
    if(['tv','basket','window'].includes(v.product))p.onFurniture?.(id)
    if(['lamp','tableLamp','starLamp','stringLights','moonLamp'].includes(v.product))p.onToggleLights?.()
    if(v.product==='painting')p.onArt?.(v.art)
    if(v.product==='food')p.onFeed?.()
    if(['water','litter'].includes(v.product))p.onMaintain?.(v.product)
    if(v.product==='fridge')p.onStorage?.('fridge')
    if(!p.life&&!['tv','basket','window','lamp','tableLamp','starLamp','stringLights','moonLamp','painting','food','water','litter','fridge'].includes(v.product))cat.moveTo({x:v.x,z:v.z})
   }
  }
  window.addEventListener('message',receive)
  let visible=true
  // While the house is hidden (another tab, a full-screen game) Godot's tree and render loop are paused,
  // but its main loop keeps iterating on every animation frame and on the web its frame limiter
  // busy-waits on performance.now(). The same-origin frame shares our main thread, so that spin
  // starved timers and the game screen. Hold the engine's frame callbacks until the house is visible.
  const syncVisibility=()=>{const paused=document.hidden||!visible,win=frame.current?.contentWindow;if(paused)framePaused=true;if(ready)holdFrames(win,paused);win?.postMessage({type:'bizim-visibility',paused},origin)}
  const visibility=()=>{scenePainted=false;setPaintedRoom(null);startupSceneStart();if(!document.hidden)armTimeout();syncVisibility()}
  const pageshow=e=>{if(e.persisted){scenePainted=false;setPaintedRoom(null);startupSceneStart();armTimeout()}syncVisibility()}
  const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;syncVisibility()})
  observer.observe(host.current)
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('pageshow',pageshow)
  let timeout
  function armTimeout(){clearTimeout(timeout);timeout=setTimeout(()=>{if(alive&&!document.hidden){traceStartup('timeout');startupStage('fallback',1);setFailed(true)}},90000)}
  armTimeout()
  function tick(now){
   if(!alive||!host.current)return;raf=requestAnimationFrame(tick)
   if(document.hidden||!visible||!ready){last=now;return}
   if(now<nextSend)return
   const dt=Math.min((now-last)/1000,1);last=now
   const p=latest.current,chosen=p.preferences?.quality||'balanced',autoOn=p.preferences?.autoQuality!==false
   const renderKey=`${chosen}:${autoOn}`
   if(autoKey!==renderKey){
    // A quality picked in the settings starts over at full detail; the first launch reads this device's level.
    if(autoKey&&autoOn)saveRenderLevel(localStorage,chosen,0)
    autoKey=renderKey;autoQuality=chosen;renderLevel=autoOn?readRenderLevel(localStorage,chosen,navigator):0
    auto=autoOn?createAutoQuality({quality:chosen,level:renderLevel}):null
    framePaused=true
   }
   const render=effectiveRendering(chosen,renderLevel)
   nextSend=now+1000/(render.quality==='economy'?20:30)
   const travelMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches;elapsed+=dt
   const life=p.life?.frame()
   const toyRequest=pendingToyPlay()
   let state
   if(life){
    const player=life.players[life.uid]
    if(p.show3D&&player.traveling!==lastTravel){lastTravel=player.traveling;p.onTravel?.(lastTravel)}
    if(p.show3D&&player.room!==p.room&&!p.editing)p.onRoomChange?.(player.room)
    if(p.show3D&&scenePainted&&toyRequest&&String(toyRequest.token)!==lastLifeToy){
     lastLifeToy=String(toyRequest.token)
     p.life.send('toy').then(ok=>{if(ok)acknowledgeToyPlay(toyRequest.token)})
    }
    state=life.cat
   }else{
    if(p.show3D&&scenePainted&&toyRequest&&toyRequest.toy===(p.pet.toy||'yarn')&&cat.playToy(toyRequest.toy,toyRequest.token))acknowledgeToyPlay(toyRequest.token)
    if(!p.show3D&&cat.state.room!==p.room)cat=createCatBehavior(p.room,{walkThrough:true})
    state=cat.state
    if(p.show3D){
     let remaining=Math.min(dt,.1)
     while(remaining>0){const step=Math.min(remaining,.05);state=cat.update({...p,motion:travelMotion,animationsReady:scenePainted},step);remaining-=step}
    }
   }
   const sleeping=state.mode==='sleep'&&state.route.length===0
   if(p.show3D&&scenePainted&&p.onWidgetRest&&sleeping!==resting){
    resting=sleeping
    p.onWidgetRest(sleeping?(life?state.restUntil:Date.now()+Math.max(0,state.poseUntil-cat.elapsed)*1000):Date.now())
   }
   let layoutChanged=false
   if(layoutSource!==p.layout){layoutSource=p.layout;const signature=JSON.stringify([p.room,p.layout]);if(signature!==layoutSignature){layoutSignature=signature;layoutChanged=true;layout={...p.layout,items:Object.fromEntries(Object.entries(p.layout.items).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}]))}}}
   // Kiler lives in the kitchen whichever room is focused (the whole house is drawn).
   const kitchenItems=p.room===STORAGE_ROOM?p.layout.items:p.preparedLayouts?.[STORAGE_ROOM]?.items
   if(spotsSource!==kitchenItems){spotsSource=kitchenItems;spots=kitchenItems?storageSpots(STORAGE_ROOM,kitchenItems):null}
   // Every other room's layout, sent only when one changes; Godot keeps them all built.
   let rooms
   if(roomsSource!==p.preparedLayouts||layoutChanged){roomsSource=p.preparedLayouts;const others=Object.entries(p.preparedLayouts||{}).filter(([id])=>id!==p.room),signature=JSON.stringify([p.room,others]);if(signature!==roomsSignature){roomsSignature=signature;rooms=Object.fromEntries(others.map(([room,value])=>[room,{...value,look:{...value.look,background:themedExterior(value.look?.background,readTheme())},items:Object.fromEntries(Object.entries(value.items||{}).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}]))}]))}}
   const lighting=lightingFor(p.editing?{...p.preferences,lighting:'day',lamps:'off'}:p.preferences,p.now)
   // character: selected (or locally tried) cat id; effects: graphics setting; signatureAt: pending one-shot
   // signature request, sent only once this room is painted and visible (see catPreview.pendingSignature).
   const pet={name:p.pet.name,coat:p.pet.coat,accessory:p.pet.accessory,toy:p.pet.toy,character:p.pet.character,effects:catEffectsEnabled(p.preferences),signatureVariant:catPreviewSnapshot().signatureVariant||0,signatureAt:scenePainted?pendingSignature():0},care={food:bowlHasFood(p.pet,p.now),waterDue:waterNeedsChanging(p.houseCare?.water,p.now),litterDue:litterNeedsCleaning(p.houseCare?.litter,p.now)},key=JSON.stringify([p.room,{...pet,signatureAt:0,signatureVariant:0},care])
   if(layoutChanged||sceneKey!==key){sceneKey=key;sceneRevision++}
   // Kiler summary rides next to pet/care but stays out of the scene key: stock changes, the storage
   // spots (derived from the layout) and the open door never rebuild the room.
   if(pantrySource!==p.pantry||pantry===undefined){pantrySource=p.pantry;pantry=p.pantryReady?godotPantrySummary(p.pantry):undefined}
   // A live remote pose is sampled on the same render tick as the local player.
   const online=p.onlineActor?.()
   if(life&&online){life.players[online.id]=online.player;life.doors.push(...online.doors)}
   let avatars=null
   if((p.avatars||online)&&(!life||p.life.personal)){
    let focus=null
    if(p.avatars?.focus&&(life?.players?.[p.avatars.focus]||p.avatars.players?.[p.avatars.focus])){
     const box=host.current.getBoundingClientRect(),sheet=document.querySelector('.character-sheet[open]')
     const top=Math.max(box.top,document.querySelector('.topbar')?.getBoundingClientRect().bottom||0),bottom=Math.min(box.bottom,sheet?sheet.getBoundingClientRect().top:innerHeight)
     if(box.height>0&&bottom-top>box.height*.12)focus={id:p.avatars.focus,top:(top-box.top)/box.height,bottom:(bottom-box.top)/box.height}
    }
    const posed=withWaves(p.avatars?.players,p.avatars?.waves)
    if(life){
     const own=life.players[life.uid]
     life.players={...posed,...life.players,[life.uid]:{...own,...p.avatars?.own}}
    }
    const players=life?.players||(online?{...posed,[online.id]:online.player}:posed)
    avatars={players,focus,doors:online?.doors||[]}
   }
   const data={room:p.room,sceneRevision,avatars,...(rooms?{rooms}:{}),...(layoutChanged?{layout}:{}),editing:p.editing,editorEye:p.editorEye,editorTarget:p.editorTarget,cameraMode:p.cameraMode,selected:p.selected,issue:p.placementIssue||'',cat:{...state,elapsed:life?state.elapsed:elapsed},lighting,pet,care,...(pantry?{pantry:{...pantry,spot:spots,open:p.storageOpen||''}}:{}),furniture:life?.objects||p.furniture,life:life?{uid:life.uid,players:life.players,doors:life.doors,marker:life.marker,photo:life.photo}:null,catMotion:p.preferences?.motion!==false,travelMotion,motion:travelMotion&&p.preferences?.motion!==false,quality:render.quality,renderScale:render.renderScale,perfLevel:render.perfLevel,firstPerson:!!p.firstPerson,command:p.command}
   frame.current?.contentWindow?.postMessage({type:'bizim-state',payload:data},origin)
   const diagnostics={renderer:'godot-3d',storage:p.storageOpen||'',room:p.room,catRoom:state.room,character:p.pet.character||'misket',catPosition:`${state.x.toFixed(2)},${state.z.toFixed(2)}`,catId:state.id,emotion:state.emotion,toy:p.pet.toy||'yarn',toyPlaying:state.toyInteraction?.toy||'',accessory:p.pet.accessory||'none',performance:state.performance?.id||'',performanceToken:state.performance?.token||'',behavior:state.route.length?'walk':state.mode,journey:state.journey?.stage||'idle',selected:p.selected??'',itemCount:String(Object.keys(p.layout.items).length),light:lighting.mode,lamps:lighting.lampsOn?'on':'off',activeLights:String(lighting.lampsOn?Math.max(1,Object.values(p.layout.items).filter(v=>['lamp','tableLamp','starLamp','stringLights','moonLamp'].includes(v.product)).length):0),quality:render.quality,renderScale:String(render.renderScale),autoQuality:String(renderLevel)}
   if(!scenePainted)diagnostics.renderer='godot-loading'
   if(life){
    const player=life.players[life.uid]
    diagnostics.lifePlayerPosition=`${player.x.toFixed(2)},${player.z.toFixed(2)}`
    diagnostics.lifePlayerState=player.state
    diagnostics.lifePlayerRoom=player.room
    diagnostics.lifePlayers=String(Object.keys(life.players).length)
    diagnostics.lifeVisiblePlayers=String(Object.values(life.players).filter(other=>other.room===player.room).length)
    diagnostics.lifeAppearance=String(player.appearanceVersion)
   }
   if(!life||p.life.personal){
    diagnostics.avatars=Object.entries(avatars?.players||{}).map(([id,player])=>`${id}:${player.appearanceVersion}:${player.look.hair}`).sort().join(',')
    diagnostics.avatarFocus=avatars?.focus?'framed':''
   }
   diagnostics.partnerRoom=online?.player.room||''
   diagnostics.partnerPosition=online?`${online.player.x.toFixed(2)},${online.player.z.toFixed(2)}`:''
   diagnostics.partnerAction=online?.player.state||''
   for(const [key,value] of Object.entries(diagnostics))if(host.current.dataset[key]!==value)host.current.dataset[key]=value
  }
  raf=requestAnimationFrame(tick)
  return()=>{alive=false;stopFrames();cancelAnimationFrame(raf);clearTimeout(timeout);observer.disconnect();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pageshow',pageshow);window.removeEventListener('message',receive)}
 },[failed,installation.ready,startup.dataReady])
 if(failed)return <><IllustratedHouse {...props}/><span role="status" style={{position:'absolute',bottom:4,left:8,fontSize:11,background:'var(--card)',padding:4,borderRadius:6}}>3D açılamadı; uyumlu görünüm etkin.</span></>
 return <div ref={host} className={quickView?'house-webgl godot-scene':'house-webgl illustrated-scene godot-scene'} style={{background:exterior}} data-renderer="godot-loading" role="group" aria-busy={!painted&&!quickView} aria-label={quickView?'Oda':'Düzenlenebilir gerçek 3D oda'}>
  {quickView&&<div className="home-quick-view"><IllustratedHouse {...props}/></div>}
  {!painted&&<HomeLoading state={startup} inline={quickView} error={installation.error} onRetry={()=>setRetry(value=>value+1)}/>}
  {installation.ready&&startup.dataReady&&<iframe ref={frame} src={'/godot/'+bundle.entry} title="Bizim Kedimiz 3D ev" style={{width:'100%',height:'100%',border:0,display:'block',visibility:painted&&show3D?'visible':'hidden',background:exterior}} allow="autoplay"/>}
  {painted&&installation.persisted===false&&<span role="status" style={{position:'absolute',bottom:8,left:8,right:8,background:'var(--card)',padding:8,borderRadius:8,fontSize:12}}>Cihaz depolaması kullanılamadı; ev dosyaları sonraki açılışta yeniden indirilebilir.</span>}
 </div>
}
