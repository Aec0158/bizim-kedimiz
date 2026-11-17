import {startupStage,startupSnapshot,subscribeStartup} from './startupProgress.js'
import {themedExterior,readTheme} from './themes.js'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {createCatBehavior} from './catBehavior.js'
import {dimensions,bounds} from './roomCatalog.js'
import {lightingFor} from './houseLighting.js'
import {bowlHasFood,waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
import IllustratedHouse from './IllustratedHouse.jsx'
import bundle from './godotBundle.json'
import {prepareHomeFiles,requestHomePersistence,previewSignature,readHomePreview,saveHomePreview} from './homeFiles.js'

// Firebase and domain rules stay in the authenticated parent. The iframe receives
// only render data, never credentials, tokens, messages or write capabilities.
export default function GodotHouse(props){
 const startup=useSyncExternalStore(subscribeStartup,startupSnapshot)
 const host=useRef(null),frame=useRef(null),latest=useRef(props),[failed,setFailed]=useState(false),[painted,setPainted]=useState(false),[prewarmed,setPrewarmed]=useState(false)
 const exterior=themedExterior(props.layout?.look?.background,readTheme())
 props={...props,layout:{...props.layout,look:{...props.layout?.look,background:exterior}}}
 latest.current=props
 const [installation,setInstallation]=useState({ready:false,done:0,total:bundle.files.length,error:''}),[retry,setRetry]=useState(0),[captureVersion,setCaptureVersion]=useState(0)
 const signature=previewSignature(props),scope=props.storageScope||'demo'
 const preview=painted?null:readHomePreview(localStorage,scope,props.room,signature)
 useEffect(()=>{
  let alive=true
  setInstallation({ready:false,done:0,total:bundle.files.length,error:''})
  prepareHomeFiles(bundle,{onProgress:progress=>{if(alive){setInstallation(previous=>({...previous,...progress}));startupStage('files',progress.totalBytes?progress.loadedBytes/progress.totalBytes:progress.done/progress.total)}}}).then(result=>{if(alive)setInstallation(previous=>({...previous,ready:true,persisted:result.persisted}))}).catch(()=>{if(alive)setInstallation(previous=>({...previous,error:'Ev dosyaları alınamadı. Bağlantını kontrol edip yeniden dene.'}))})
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
  if(failed||!installation.ready||!startup.dataReady)return
  const cat=createCatBehavior(props.room);let ready=false,alive=true,last=performance.now(),elapsed=0,layoutSource=null,layout=null,layoutSignature='',raf=0,nextSend=0,sceneKey='',sceneRevision=0
  const origin=location.origin;let scenePainted=false,warmComplete=false
  function receive(e){
   if(e.origin!==origin||e.source!==frame.current?.contentWindow||e.data?.type!=='bizim-3d')return
   const p=latest.current,{action,id,point}=e.data
   if(action==='ready'){startupStage('engine',1);ready=true;layoutSource=null;layoutSignature='';host.current.dataset.ready='true';return}
   if(action==='prewarmProgress'){startupStage('rooms',e.data.done/(e.data.total+1));return}
   if(action==='prewarmReady'){warmComplete=true;setPrewarmed(true);startupStage('rooms',1);host.current.dataset.prewarm=JSON.stringify(e.data);return}
   if(action==='sceneReady'){startupStage('scene',1);scenePainted=true;setPainted(true);setCaptureVersion(value=>value+1);host.current.dataset.renderedRoom=e.data.room;host.current.dataset.cacheHit=String(e.data.cacheHit);host.current.dataset.buildMs=String(e.data.buildMs);return}
   if(action==='preview'){if(!p.editing&&e.data.room===p.room&&e.data.revision===sceneRevision)saveHomePreview(localStorage,p.storageScope||'demo',p.room,previewSignature(p),e.data.image);return}
   if(action==='error'){startupStage('fallback',1);setFailed(true);return}
   if(action==='projection'&&Array.isArray(point)){host.current.dataset.selectionScreen=[Number(point[0])*host.current.clientWidth,Number(point[1])*host.current.clientHeight].map(v=>v.toFixed(1)).join(',');return}
   if(p.editing){
    if(action==='select'&&p.layout.items[id]){p.onDragStart?.();p.onSelect(id)}
    if(action==='place'&&p.layout.items[id]&&point&&['x','y','z'].every(k=>Number.isFinite(point[k]))){p.onPlace(id,point)}
    return
   }
   if(cat.state.journey)return
   if(action==='cat')p.onCatMenu?.()
   if(action==='door')cat.travel(id)
   if(action==='walk'&&point&&Number.isFinite(point.x)&&Number.isFinite(point.z))cat.moveTo(point)
   if(action==='item'){
    const v=p.layout.items[id];if(!v)return
    if(['tv','basket','window'].includes(v.product))p.onFurniture?.(id)
    if(['lamp','tableLamp','starLamp','stringLights'].includes(v.product))p.onToggleLights?.()
    if(v.product==='painting')p.onArt?.(v.art)
    if(v.product==='food')p.onFeed?.()
    if(['water','litter'].includes(v.product))p.onMaintain?.(v.product)
    if(!['tv','basket','window','lamp','tableLamp','starLamp','stringLights','painting','food','water','litter'].includes(v.product))cat.moveTo({x:v.x,z:v.z})
   }
  }
  window.addEventListener('message',receive)
  let visible=true
  const syncVisibility=()=>frame.current?.contentWindow?.postMessage({type:'bizim-visibility',paused:document.hidden||!visible},origin)
  const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;syncVisibility()})
  observer.observe(host.current)
  document.addEventListener('visibilitychange',syncVisibility)
  const timeout=setTimeout(()=>{if(!scenePainted&&alive){startupStage('fallback',1);setFailed(true)}},45000)
  function tick(now){
   if(!alive)return;raf=requestAnimationFrame(tick)
   if(document.hidden||!visible||!ready){last=now;return}
   if(now<nextSend)return
   const dt=Math.min((now-last)/1000,1);last=now
   nextSend=now+1000/(latest.current.preferences?.quality==='economy'?20:30)
   const p=latest.current;elapsed+=dt
   let remaining=dt,state=cat.state
   while(remaining>0){const step=Math.min(remaining,.05);state=cat.update(p,step);remaining-=step}
   let layoutChanged=false
   if(layoutSource!==p.layout){layoutSource=p.layout;const signature=JSON.stringify([p.room,p.layout]);if(signature!==layoutSignature){layoutSignature=signature;layoutChanged=true;layout={...p.layout,items:Object.fromEntries(Object.entries(p.layout.items).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}]))}}}
   const lighting=lightingFor(p.preferences,p.now)
   const pet={name:p.pet.name,coat:p.pet.coat,accessory:p.pet.accessory},care={food:bowlHasFood(p.pet,p.now),waterDue:waterNeedsChanging(p.houseCare?.water,p.now),litterDue:litterNeedsCleaning(p.houseCare?.litter,p.now)},key=JSON.stringify([p.room,pet,care])
   if(layoutChanged||sceneKey!==key){sceneKey=key;sceneRevision++}
   const prewarm=!warmComplete&&p.preparedLayouts?Object.entries(p.preparedLayouts).filter(([id])=>id!==p.room).map(([room,value])=>({room,layout:{...value,look:{...value.look,background:themedExterior(value.look?.background,readTheme())},items:Object.fromEntries(Object.entries(value.items).map(([id,v])=>[id,{...v,dimensions:dimensions(v),bounds:bounds(v)}]))}})):[]
   const data={room:p.room,sceneRevision,prewarm,...(layoutChanged?{layout}:{}),editing:p.editing,selected:p.selected,issue:p.placementIssue||'',cat:{...state,elapsed},lighting,pet,care,furniture:p.furniture,motion:p.preferences?.motion!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches,quality:p.preferences?.quality||'balanced',command:p.command}
   frame.current?.contentWindow?.postMessage({type:'bizim-state',payload:data},origin)
   const diagnostics={renderer:'godot-3d',room:p.room,catPosition:`${state.x.toFixed(2)},${state.z.toFixed(2)}`,catId:state.id,emotion:state.emotion,behavior:state.route.length?'walk':state.mode,journey:state.journey?.stage||'idle',selected:p.selected??'',itemCount:String(Object.keys(p.layout.items).length),light:lighting.mode,lamps:lighting.lampsOn?'on':'off',activeLights:String(lighting.lampsOn?Math.max(1,Object.values(p.layout.items).filter(v=>['lamp','tableLamp','starLamp','stringLights'].includes(v.product)).length):0)}
   if(!scenePainted)diagnostics.renderer='godot-loading'
   for(const [key,value] of Object.entries(diagnostics))if(host.current.dataset[key]!==value)host.current.dataset[key]=value
  }
  raf=requestAnimationFrame(tick)
  return()=>{alive=false;cancelAnimationFrame(raf);clearTimeout(timeout);observer.disconnect();document.removeEventListener('visibilitychange',syncVisibility);window.removeEventListener('message',receive)}
 },[failed,installation.ready,startup.dataReady])
 if(failed)return <><IllustratedHouse {...props}/><span role="status" style={{position:'absolute',bottom:4,left:8,fontSize:11,background:'var(--card)',padding:4,borderRadius:6}}>3D açılamadı; uyumlu görünüm etkin.</span></>
 return <div ref={host} className="house-webgl illustrated-scene godot-scene" style={{background:exterior}} data-renderer="godot-loading" role="group" aria-busy={!painted} aria-label="Düzenlenebilir gerçek 3D oda">
  {!painted&&<div role="status" className="home-local-preview" style={{position:'absolute',inset:0,display:'grid',placeContent:'center',background:exterior,color:'var(--text)',textAlign:'center'}}>
   {preview&&<img src={preview} alt="Evimizin cihazda saklanan son görünümü" style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'contain'}}/>}
   <div style={{position:preview?'absolute':'relative',bottom:preview?12:undefined,left:preview?12:undefined,right:preview?12:undefined,background:'var(--card)',borderRadius:12,padding:12}}>{installation.error||(installation.ready?'Evimiz hazırlanıyor…':`Ev dosyaları cihaza alınıyor… ${installation.done}/${installation.total}`)}{installation.error&&<button onClick={()=>setRetry(value=>value+1)}>Yeniden dene</button>}</div>
  </div>}
  {installation.ready&&startup.dataReady&&<iframe ref={frame} src={'/godot/'+bundle.entry} title="Bizim Kedimiz 3D ev" style={{width:'100%',height:'100%',border:0,display:'block',visibility:painted&&(!props.preparedLayouts||prewarmed)?'visible':'hidden',background:exterior}} allow="autoplay"/>}
  {painted&&installation.persisted===false&&<span role="status" style={{position:'absolute',bottom:8,left:8,right:8,background:'var(--card)',padding:8,borderRadius:8,fontSize:12}}>Cihaz depolaması kullanılamadı; ev dosyaları sonraki açılışta yeniden indirilebilir.</span>}
 </div>
}
