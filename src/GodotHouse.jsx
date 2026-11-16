import {useEffect,useRef,useState} from 'react'
import {createCatBehavior} from './catBehavior.js'
import {dimensions,bounds} from './roomCatalog.js'
import {lightingFor} from './houseLighting.js'
import {bowlHasFood,waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
import IllustratedHouse from './IllustratedHouse.jsx'

// Firebase and domain rules stay in the authenticated parent. The iframe receives
// only render data, never credentials, tokens, messages or write capabilities.
export default function GodotHouse(props){
 const host=useRef(null),frame=useRef(null),latest=useRef(props),[failed,setFailed]=useState(false),[painted,setPainted]=useState(false)
 latest.current=props
 useEffect(()=>{
  if(failed)return
  const cat=createCatBehavior(props.room);let ready=false,alive=true,last=performance.now(),elapsed=0,layoutSource=null,layout=null,layoutSignature='',raf=0,nextSend=0,sceneKey='',sceneRevision=0
  const origin=location.origin;let scenePainted=false
  function receive(e){
   if(e.origin!==origin||e.source!==frame.current?.contentWindow||e.data?.type!=='bizim-3d')return
   const p=latest.current,{action,id,point}=e.data
   if(action==='ready'){ready=true;layoutSource=null;layoutSignature='';host.current.dataset.ready='true';return}
   if(action==='sceneReady'){scenePainted=true;setPainted(true);host.current.dataset.renderedRoom=e.data.room;host.current.dataset.cacheHit=String(e.data.cacheHit);host.current.dataset.buildMs=String(e.data.buildMs);return}
   if(action==='error'){setFailed(true);return}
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
  const timeout=setTimeout(()=>{if(!scenePainted&&alive)setFailed(true)},45000)
  function tick(now){
   if(!alive)return;raf=requestAnimationFrame(tick)
   if(document.hidden||!ready){last=now;return}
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
   const data={room:p.room,sceneRevision,...(layoutChanged?{layout}:{}),editing:p.editing,selected:p.selected,issue:p.placementIssue||'',cat:{...state,elapsed},lighting,pet,care,furniture:p.furniture,motion:p.preferences?.motion!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches,quality:p.preferences?.quality||'balanced',command:p.command}
   frame.current?.contentWindow?.postMessage({type:'bizim-state',payload:data},origin)
   const diagnostics={renderer:'godot-3d',room:p.room,catPosition:`${state.x.toFixed(2)},${state.z.toFixed(2)}`,catId:state.id,emotion:state.emotion,behavior:state.route.length?'walk':state.mode,journey:state.journey?.stage||'idle',selected:p.selected??'',itemCount:String(Object.keys(p.layout.items).length),light:lighting.mode,lamps:lighting.lampsOn?'on':'off',activeLights:String(lighting.lampsOn?Math.max(1,Object.values(p.layout.items).filter(v=>['lamp','tableLamp','starLamp','stringLights'].includes(v.product)).length):0)}
   if(!scenePainted)diagnostics.renderer='godot-loading'
   for(const [key,value] of Object.entries(diagnostics))if(host.current.dataset[key]!==value)host.current.dataset[key]=value
  }
  raf=requestAnimationFrame(tick)
  return()=>{alive=false;cancelAnimationFrame(raf);clearTimeout(timeout);window.removeEventListener('message',receive)}
 },[failed])
 if(failed)return <><IllustratedHouse {...props}/><span role="status" style={{position:'absolute',bottom:4,left:8,fontSize:11,background:'#fff8eb',padding:4,borderRadius:6}}>3D açılamadı; uyumlu görünüm etkin.</span></>
 return <div ref={host} className="house-webgl illustrated-scene godot-scene" data-renderer="godot-loading" role="img" aria-label="Düzenlenebilir gerçek 3D oda">
  {!painted&&<div role="status" style={{position:'absolute',inset:0,display:'grid',placeContent:'center',background:'#e8cbb0',color:'#5b4537',textAlign:'center',padding:24}}>Evimiz hazırlanıyor…</div>}
  <iframe ref={frame} src="/godot/index.html" title="Bizim Kedimiz 3D ev" style={{width:'100%',height:'100%',border:0,display:'block',visibility:painted?'visible':'hidden',background:'#e8cbb0'}} allow="autoplay"/>
 </div>
}
