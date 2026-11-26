import {useEffect,useRef} from 'react'
import {makeView,project,unproject,wallPoint,snapPosition} from './isometric.js'
import {IllustratedAssets,drawRoomBase,drawScene,hitTest} from './illustratedSceneRenderer.js'
import {createCatBehavior} from './catBehavior.js'
import {hasObjectAction} from '../functions/world/interactions.js'
import {lightingFor} from './houseLighting.js'
export default function IllustratedHouse(props){
 const host=useRef(null),latest=useRef(props);latest.current=props
 useEffect(()=>{
  const el=host.current,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false}),base=document.createElement('canvas'),baseCtx=base.getContext('2d',{alpha:false}),assets=new IllustratedAssets(),cat=createCatBehavior(props.room,{walkThrough:true})
  canvas.setAttribute('aria-hidden','true');el.appendChild(canvas);let width=0,height=0,dpr=1,view,frame=0,last=performance.now(),lastPaint=0,alive=true,visible=true,baseKey='',hits=[],drag=null,zoom=1,commandId=0,samples=[],metricsAt=0,resting=false
  function resize(){
   const nextWidth=el.clientWidth,nextHeight=el.clientHeight,nextDpr=Math.min(devicePixelRatio||1,latest.current.preferences?.quality==='economy'?1:2)
   if(nextWidth===width&&nextHeight===height&&nextDpr===dpr)return
   width=nextWidth;height=nextHeight;dpr=nextDpr
   if(!width||!height)return
   for(const c of [canvas,base]){c.width=Math.round(width*dpr);c.height=Math.round(height*dpr)}
   ctx.setTransform(dpr,0,0,dpr,0,0);baseCtx.setTransform(dpr,0,0,dpr,0,0);baseKey=''
   // Resizing an opaque canvas erases it to black. Repaint in this same observer
   // callback: a throttled animation frame must never expose the erased buffer.
   paint(performance.now(),0)
   active()
  }
  const observer=new ResizeObserver(resize);observer.observe(el)
  function animate(now){frame=0;if(!alive||document.hidden||(!visible&&!latest.current.editing))return;frame=requestAnimationFrame(animate);const p=latest.current,fps=p.preferences?.quality==='high'?60:p.preferences?.quality==='economy'?24:30;if(now-lastPaint<1000/fps-1)return;const dt=Math.min((now-last)/1000,.06);last=now;lastPaint=now;paint(now,dt)}
  let lastTravel=false
  function paint(now,dt){if(!alive||!width||!height)return;const p=latest.current
   if(p.command&&p.command.id!==commandId){commandId=p.command.id;if(p.command.type==='follow')zoom=zoom===1?1.25:1;if(p.command.type==='overview')zoom=1}
   const paintStarted=import.meta.env.DEV?performance.now():0;const life=p.life?.frame(),player=life?.players[life.uid]
   const state=life?.cat||cat.update(p,dt)
   if(player){
    if(lastTravel!==player.traveling){lastTravel=player.traveling;p.onTravel?.(lastTravel)}
    if(player.room!==p.room&&!p.editing)p.onRoomChange?.(player.room)
   }
   const online=p.onlineActor?.()
   const actors={...p.avatars?.players,...(online?{[online.id]:online.player}:{}),...life?.players}
   if(player)actors[life.uid]={...player,...p.avatars?.own}
   const baseScene=life||state.room===p.room?p:{...p,room:state.room,layout:p.preparedLayouts[state.room]}
   const scene={...baseScene,actors,activeDoors:[...(life?.doors||[]),...(online?.doors||[])]}
   view=makeView(width,height,zoom,zoom>1?(player||{x:state.x,z:state.z,y:0}):null)
   const sleeping=state.mode==='sleep'&&state.route.length===0
   if(p.onWidgetRest&&sleeping!==resting){
    resting=sleeping
    p.onWidgetRest(sleeping&&life?state.restUntil:Date.now()+(sleeping?Math.max(0,state.poseUntil-cat.elapsed)*1000:0))
   }
   const key=JSON.stringify([width,height,scene.room,scene.layout.look,view.cx,view.cy,view.scale,assets.revision]);if(key!==baseKey){baseKey=key;drawRoomBase(baseCtx,view,scene.layout,scene.room,assets)}
   hits=drawScene(ctx,width,height,view,scene,state,cat.elapsed,assets,base);const lighting=lightingFor(p.preferences,p.now)
   const diagnostics={renderer:'canvas-2d',catId:state.id,room:scene.room,catRoom:state.room,...(player?{lifePlayerState:player.state,lifePlayerRoom:player.room,lifePlayerPosition:`${player.x.toFixed(2)},${player.z.toFixed(2)}`}:{}),catPosition:`${state.x.toFixed(2)},${state.z.toFixed(2)}`,behavior:state.route.length?'walk':state.mode,emotion:state.emotion,journey:state.journey?.stage||'idle',light:lighting.mode,lamps:lighting.lampsOn?'on':'off',activeLights:lighting.lampsOn?String(Math.max(1,Object.values(p.layout.items).filter(v=>['lamp','tableLamp','starLamp','stringLights','moonLamp'].includes(v.product)).length)):'0',quality:p.preferences?.quality||'balanced',selected:p.selected??'',itemCount:String(Object.keys(p.layout.items).length)};for(const [key,value] of Object.entries(diagnostics))if(el.dataset[key]!==value)el.dataset[key]=value
   if(import.meta.env.DEV){samples.push(performance.now()-paintStarted);if(samples.length>120)samples.shift();if(now-metricsAt>1000){metricsAt=now;el.dataset.renderP95Ms=[...samples].sort((a,b)=>a-b)[Math.floor((samples.length-1)*.95)].toFixed(2)}}
   if(p.selected!=null&&p.layout.items[p.selected]){const v=p.layout.items[p.selected],point=project({x:v.x,y:v.y+(v.wall==='floor'?.5:0),z:v.z},view);el.dataset.selectionScreen=`${point.x.toFixed(1)},${point.y.toFixed(1)}`}
  }
  function active(){if(document.hidden||(!visible&&!latest.current.editing)){cancelAnimationFrame(frame);frame=0}else if(!frame){last=performance.now();frame=requestAnimationFrame(animate)}}
  const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;active()},{rootMargin:'40px'});intersection.observe(el);document.addEventListener('visibilitychange',active)
  const local=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
  function place(point,id){const p=latest.current,v=p.layout.items[id];if(!v)return;const world=v.wall==='floor'?unproject(point,view,v.y):wallPoint(point,view,v.wall),offset=drag?.offset||{x:0,y:0,z:0},value={x:world.x+offset.x,y:world.y+offset.y,z:world.z+offset.z};p.onPlace(id,snapPosition(value,v.wall))}
  function down(e){if(!view)return;const point=local(e),hit=hitTest(point,hits),p=latest.current;drag={point,hit,pointer:e.pointerId,moved:false};if(p.editing){p.onDragStart?.();if(hit?.type==='item'){p.onSelect(hit.id);const v=p.layout.items[hit.id];if(!v){drag=null;return}const world=v.wall==='floor'?unproject(point,view,v.y):wallPoint(point,view,v.wall);drag.offset={x:v.x-world.x,y:v.y-world.y,z:v.z-world.z};canvas.setPointerCapture(e.pointerId)}}}
  function move(e){if(!drag||!view)return;const point=local(e);if(Math.hypot(point.x-drag.point.x,point.y-drag.point.y)>5)drag.moved=true;if(drag.moved&&latest.current.editing&&drag.hit?.type==='item')place(point,drag.hit.id)}
  function up(e){if(!drag||!view)return;const p=latest.current,point=local(e),record=drag;drag=null;if(record.moved)return;const hit=hitTest(point,hits);if(p.editing){if(hit?.type==='item'&&p.layout.items[hit.id])p.onSelect(hit.id);else if(p.selected!=null)place(point,p.selected);return}
   if(p.life){
    if(hit?.type==='player'){p.life.onPlayer(hit.id);return}
    if(hit?.type==='cat'){p.life.send('cat');return}
    if(hit?.type==='door'){p.life.send('door',{room:hit.id});return}
    if(hit?.type==='item'&&hasObjectAction(hit.value.product)){p.life.send('object',{item:hit.id});return}
    if(!hit){const world=unproject(point,view);p.life.send('move',{room:p.room,point:{x:world.x,z:world.z}});return}
   }
   if(cat.state.journey)return;if(hit?.type==='cat'){p.onCatMenu?.();return}if(hit?.type==='door'){cat.travel(hit.id);return}if(hit?.type==='item'){const v=hit.value;if(['tv','basket','window'].includes(v.product)){p.onFurniture?.(hit.id);return}if(v.product==='painting'){p.onArt(v.art);return}if(['lamp','tableLamp','starLamp','stringLights','moonLamp'].includes(v.product)){p.onToggleLights?.();return}if(v.product==='food'){p.onFeed?.();return}if(['water','litter'].includes(v.product)){p.onMaintain?.(v.product);return}if(v.product==='fridge'){p.onStorage?.('fridge');return}}const world=unproject(point,view);if(!p.life&&Math.abs(world.x)<5.4&&Math.abs(world.z)<5.4)cat.moveTo(world)}
  const cancel=()=>{drag=null};canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',cancel);resize();active()
  return()=>{alive=false;cancelAnimationFrame(frame);observer.disconnect();intersection.disconnect();document.removeEventListener('visibilitychange',active);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',cancel);assets.dispose();canvas.remove();base.width=0}
 },[])
 return <div ref={host} className="house-webgl illustrated-scene" role="img" aria-label="Düzenlenebilir izometrik oda"/>
}
