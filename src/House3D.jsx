import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createCat, DOORS } from './houseModel.js'
import {calculateNeed} from './domain.js'
import {bowlHasFood,waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
export default function House3D(props){
 const host=useRef(null),latest=useRef(props),[error,setError]=useState(false);latest.current=props
 useEffect(()=>{
  const el=host.current;let renderer;try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}catch{setError(true);return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;el.appendChild(renderer.domElement)
  const resources=new Set(),register=r=>{resources.add(r);return r},scene=new T.Scene();scene.background=new T.Color('#e4dfd5')
  const camera=new T.PerspectiveCamera(68,1,.05,60);camera.position.set(0,2.25,0)
  scene.add(new T.HemisphereLight('#fff7e7','#938d91',2));const sun=new T.DirectionalLight('#fff1da',2.8);sun.position.set(-3,8,2);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.025;scene.add(sun)
  const fill=new T.PointLight('#d7e5ff',20,15);fill.position.set(4,3,-4);scene.add(fill)
  const boxGeo=register(new RoundedBoxGeometry(1,1,1,2,.06)),sphere=register(new T.SphereGeometry(1,24,16)),cylinder=register(new T.CylinderGeometry(1,1,1,28)),ring=register(new T.TorusGeometry(1,.13,10,36)),plane=register(new T.PlaneGeometry(1,1)),materials=new Map(),labels=new Map(),floors=new Map()
  function mat(color){if(!materials.has(color))materials.set(color,register(new T.MeshStandardMaterial({color,roughness:.8})));return materials.get(color)}
  function shape(parent,g,color,x,y,z,sx,sy,sz){const m=new T.Mesh(g,mat(color));m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
  const box=(parent,color,x,y,z,w,h,d)=>shape(parent,boxGeo,color,x,y,z,w,h,d)
  const ball=(parent,color,x,y,z,w,h,d)=>shape(parent,sphere,color,x,y,z,w,h,d)
  function label(parent,text,x,y,z,angle=0,w=1.5,h=.4){let material=labels.get(text);if(!material){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#f4eddf';ctx.fillRect(0,0,512,128);ctx.fillStyle='#635441';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 42px sans-serif';ctx.fillText(text,256,67);const texture=register(new T.CanvasTexture(c));texture.colorSpace=T.SRGBColorSpace;material=register(new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));labels.set(text,material)}const m=new T.Mesh(plane,material);m.position.set(x,y,z);m.scale.set(w,h,1);m.rotation.y=angle;parent.add(m)}
  const cat=createCat(register);scene.add(cat.group);el.dataset.catId=cat.group.uuid;cat.group.position.set(0,0,-3);cat.group.rotation.y=Math.PI
  let world=new T.Group();scene.add(world);let signature='',currentRoom=props.room,doors=[],journey=null,goal=null,mode='idle',idleAt=performance.now()+2600,eatUntil=0,commandId=0,yaw=Math.PI,pitch=-.35,follow=true,drag=null,lastPointer=null
  const ray=new T.Raycaster(),pointer=new T.Vector2(),bowlPos=new T.Vector3(-2.8,0,-3.5)
  function bowl(x,z,color,content,kind){const group=new T.Group();group.position.set(x,0,z);world.add(group);const base=shape(group,cylinder,color,0,.12,0,.4,.2,.4);const lip=shape(group,ring,color,0,.24,0,.37,.37,.37);lip.rotation.x=Math.PI/2;shape(group,cylinder,content,0,.225,0,.32,.02,.32);group.userData.action=kind;label(world,kind==='food'?'Mama':'Su',x,.47,z+.2,0,.65,.2);return base}
  function build(p){scene.remove(world);world=new T.Group();scene.add(world);doors=[];const style=p.interior||{},palette=style.palette||(p.pet.roomStyle==='garden'?'sage':p.pet.roomStyle==='night'?'ink':'linen'),wall={linen:'#e8decd',sage:'#cbd4c5',ink:'#778697'}[palette],wood={oak:'#b68e64',walnut:'#765943',stone:'#bec8c4'}[style.floor||'oak'],sofa={linen:'#c9bca7',olive:'#91a18b',clay:'#c3937d'}[style.sofa||'olive']
   box(world,wood,0,-.12,0,12,.2,12)
   if(!floors.has(wood)){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const c=canvas.getContext('2d');c.fillStyle=wood;c.fillRect(0,0,256,256);c.strokeStyle='#49322218';for(let i=0;i<(style.floor==='stone'?0:110);i++){const x=(i*97)%256;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+5,70,x-4,180,x,256);c.stroke()}if(style.floor==='stone'){c.fillStyle='#b4c0bc';c.fillRect(0,0,128,128);c.fillRect(128,128,128,128)}c.strokeStyle=style.floor==='stone'?'#e4e8e0':'#4d342b30';c.lineWidth=2;for(const x of [0,64,128,192]){c.beginPath();c.moveTo(x,0);c.lineTo(x,256);c.stroke()}c.strokeRect(0,0,256,256);const t=register(new T.CanvasTexture(canvas));t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,3);floors.set(wood,register(new T.MeshStandardMaterial({map:t,roughness:.88})))}const floorTop=new T.Mesh(plane,floors.get(wood));floorTop.rotation.x=-Math.PI/2;floorTop.scale.set(12,12,1);floorTop.position.y=.005;floorTop.receiveShadow=true;world.add(floorTop)
   const allowed=p.room==='home'?['sleep','feed','bath']:['home']
   // Each wall is built around a full-size open doorway, never a painted door.
   for(const [key,d] of Object.entries({feed:DOORS.feed,home:DOORS.home,sleep:DOORS.sleep,bath:DOORS.bath})){const wallGroup=new T.Group();wallGroup.position.set(d.x,0,d.z);wallGroup.rotation.y=d.angle;world.add(wallGroup)
    if(allowed.includes(key)){box(wallGroup,wall,-3.6,2.2,0,4.8,4.4,.22);box(wallGroup,wall,3.6,2.2,0,4.8,4.4,.22);box(wallGroup,wall,0,3.95,0,2.4,.9,.22);box(wallGroup,'#b9aa91',-1.28,1.75,.15,.16,3.5,.3);box(wallGroup,'#b9aa91',1.28,1.75,.15,.16,3.5,.3);box(wallGroup,'#b9aa91',0,3.48,.15,2.7,.16,.3)
     const hinge=new T.Group();hinge.position.set(-1.17,0,.1);wallGroup.add(hinge);const leaf=box(hinge,palette==='ink'?'#8a9aa7':'#b99a78',1.17,1.7,0,2.34,3.4,.12);leaf.userData.door=key;box(hinge,'#d6c3a5',1.17,1.7,.085,1.94,2.94,.025);const knob=ball(hinge,'#92754b',2.12,1.65,.18,.07,.07,.08);knob.userData.door=key;label(hinge,d.label,1.17,2.7,.12,0,1.6,.4);doors.push({id:key,hinge,leaf,d})
    }else{box(wallGroup,wall,0,2.2,0,12,4.4,.22);box(wallGroup,'#f3ecdf',0,2.7,.15,2.7,1.8,.15);box(wallGroup,'#b4cbd2',0,2.7,.25,2.4,1.5,.06);box(wallGroup,'#eee7d8',0,2.7,.3,.07,1.55,.08)}
    box(wallGroup,'#b9aa91',-3.6,.12,.16,4.8,.24,.08);box(wallGroup,'#b9aa91',3.6,.12,.16,4.8,.24,.08)
   }
   const rug=shape(world,cylinder,palette==='ink'?'#a7acba':'#d2bf9d',0,.04,-2.8,2.1,.06,1.45);rug.receiveShadow=true
   const shift=style.layout==='open'?.7:0
   if(p.room==='home'){
    box(world,sofa,-3.3-shift,.65,-4.3,2.8,.8,1.3);box(world,sofa,-3.3-shift,1.2,-4.85,2.8,1.2,.3);for(const x of [-4.6-shift,-2-shift])box(world,sofa,x,.95,-4.3,.25,.6,1.35);for(const x of [-4-shift,-2.65-shift])box(world,'#ddd3bd',x,1.16,-4.62,1.06,.62,.18);for(const x of [-4.4-shift,-2.2-shift])for(const z of [-4.7,-3.9])box(world,'#695844',x,.2,z,.1,.4,.1)
    const table=shape(world,cylinder,'#ac825d',-3.2,.64,-2.3,.75,.14,.55);for(const x of [-3.6,-2.8])box(world,'#826247',x,.3,-2.3,.08,.6,.08);ball(world,'#b99c83',-3.2,.83,-2.3,.15,.2,.15)
   }else if(p.room==='sleep'){
    box(world,'#8d7e78',-3.2,.48,-4,2.7,.65,3);box(world,'#b9aeb4',-3.2,1,-5.35,2.8,1.7,.2);box(world,'#eee4d5',-3.2,.9,-4,2.65,.3,2.9);box(world,palette==='ink'?'#7b8fa5':'#aaa7bd',-3.2,1.08,-3.5,2.65,.12,1.8);for(const x of [-3.9,-2.6])ball(world,'#f4efe5',x,1.12,-4.9,.5,.15,.35);box(world,'#a5825f',-1.1,.5,-5,.65,1,.7)
   }else if(p.room==='feed'){
    for(const x of [-4.9,-3.65,-2.4]){box(world,'#91a18b',x,.85,-5.1,1.2,1.7,1.3);box(world,'#ede5d5',x,1.75,-5.1,1.25,.13,1.4);box(world,'#b4c0a9',x,3,-5.6,1.15,1,.55);box(world,'#cbb596',x,1.25,-4.42,.35,.05,.07)}bowl(-2.8,-3.5,'#ba9173',bowlHasFood(p.pet,p.now)?'#8e6340':'#d8c3a6','food');bowl(-4,-3.5,'#85a3ad',waterNeedsChanging(p.houseCare?.water,p.now)?'#a1b1a6':'#9acbd8','water')
   }else{
    box(world,'#94aaa9',-3.8,.9,-5,2,1.7,1);box(world,'#f0eee3',-3.8,1.8,-5,2.2,.16,1.2);const mirror=box(world,'#bad2d8',-3.8,2.8,-5.8,1.6,1.5,.1);box(world,'#ede9dc',3.6,.65,-4.2,2.5,1.1,1.4);box(world,'#adccd2',3.6,1.22,-4.2,2.1,.04,1.1);box(world,'#869e99',-3.5,.2,-3,1.4,.4,1);box(world,'#d8c8a7',-3.5,.43,-3,1.2,.06,.8);if(litterNeedsCleaning(p.houseCare?.litter,p.now))for(const x of [-3.7,-3.25])ball(world,'#927b5c',x,.51,-3,.12,.06,.1)
   }
   // Decor is real geometry and follows the shared personalization settings.
   const pot=shape(world,cylinder,'#c9aa8b',4.7,.25,-4.6,.3,.5,.3);for(let i=0;i<6;i++){const leaf=ball(world,'#77916f',4.7+Math.sin(i)*.22,.7+i*.13,-4.6+Math.cos(i)*.22,.13,.34,.08);leaf.rotation.z=Math.sin(i)*.7}
   if(p.pet.decor==='cushion')ball(world,sofa,2.8,.2,-3.7,.6,.18,.5);else if(p.pet.decor==='castle'){box(world,'#b28d65',3.3,.55,-4.5,1.1,1.1,1);box(world,'#70583e',3.3,.45,-3.98,.45,.65,.03)}else ball(world,'#ca9f9a',-3.2,1.13,-2.3,.12,.12,.12)
  }
  function angleTo(pos){return Math.atan2(pos.x-camera.position.x,pos.z-camera.position.z)}
  function begin(next){const p=latest.current;if(journey||next===currentRoom||!(currentRoom==='home'||next==='home'))return;const door=doors.find(d=>d.id===next);if(!door)return;journey={to:next,stage:'exit',door,goal:new T.Vector3(door.d.x*.97,0,door.d.z*.97)};goal=journey.goal;follow=true;p.onTravel(true);p.onReaction('Kapıya yürüyor…')}
  function arrived(){if(!journey)return;if(journey.stage==='exit'){const next=journey.to;journey={...journey,stage:'waiting'};latest.current.onRoomChange(next)}else if(journey.stage==='enter'){journey=null;goal=null;idleAt=performance.now()+3500;latest.current.onTravel(false);latest.current.onReaction('')}}
  function rebuild(p){const roomChanged=p.room!==currentRoom;build(p);if(roomChanged){const previous=currentRoom;currentRoom=p.room;const entry=currentRoom==='home'?DOORS[previous]:DOORS.home;cat.group.position.set(entry.x*.86,0,entry.z*.86);journey={stage:'enter',to:p.room,door:doors.find(d=>d.id===(currentRoom==='home'?previous:'home'))};goal=new T.Vector3(entry.x*.5,0,entry.z*.5);follow=true;yaw=angleTo(cat.group.position)}
  }
  function pointerDown(e){el.setPointerCapture?.(e.pointerId);drag={x:e.clientX,y:e.clientY};lastPointer={x:e.clientX,y:e.clientY};}
  function pointerMove(e){if(!drag)return;const dx=e.clientX-lastPointer.x,dy=e.clientY-lastPointer.y;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6){follow=false;yaw-=dx*.006;pitch=T.MathUtils.clamp(pitch+dy*.005,-1,.65)}lastPointer={x:e.clientX,y:e.clientY}}
  function pointerUp(e){if(!drag)return;const moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);drag=null;if(moved>8)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects([...world.children,cat.group],true);for(const hit of hits){let o=hit.object;let key=o.userData.door;if(key){begin(key);return}while(o&&o!==scene){if(o===cat.group){latest.current.onPet?.();return}if(o.userData.action){if(o.userData.action==='food')latest.current.onFeed?.();else latest.current.onMaintain?.('water');return}o=o.parent}}
  }
  el.addEventListener('pointerdown',pointerDown);el.addEventListener('pointermove',pointerMove);el.addEventListener('pointerup',pointerUp);const cancel=()=>{drag=null};el.addEventListener('pointercancel',cancel)
  const resize=new ResizeObserver(()=>{renderer.setSize(el.clientWidth,el.clientHeight,false);camera.aspect=el.clientWidth/el.clientHeight;camera.updateProjectionMatrix()});resize.observe(el)
  let frame,last=performance.now()
  function animate(time){const dt=Math.min((time-last)/1000,.05);last=time;const p=latest.current;const sig=JSON.stringify([p.room,p.interior,p.pet.roomStyle,p.pet.decor,bowlHasFood(p.pet,p.now),waterNeedsChanging(p.houseCare?.water,p.now),litterNeedsCleaning(p.houseCare?.litter,p.now)])
   if(sig!==signature){signature=sig;rebuild(p)}
   if(p.command&&p.command.id!==commandId){commandId=p.command.id;if(p.command.type==='follow'){follow=true}else if(p.command.type==='door'){const d=DOORS[p.command.room];yaw=Math.atan2(d.x,d.z);pitch=-.1;follow=false}else if(p.command.type==='travel')begin(p.command.room)}
   const hungry=calculateNeed(p.pet,'hunger',p.now)<30,food=bowlHasFood(p.pet,p.now)
   if(!journey&&!goal&&time>idleAt){if(currentRoom==='feed'&&(hungry||food)){goal=bowlPos.clone();mode='seek';p.onReaction(food?'Mama kabına gidiyor…':'Acıktım, mama kabına bakayım…')}else{const points=[[-2,0,-2.5],[1.8,0,-3.4],[2.8,0,1.5],[-2.5,0,2]];goal=new T.Vector3(...points[Math.floor(time/1000)%points.length]);mode='walk'}}
   let moving=false;if(goal){const delta=goal.clone().sub(cat.group.position);delta.y=0;const distance=delta.length();if(distance>.08){moving=true;const step=Math.min(distance,dt*1.35);cat.group.position.addScaledVector(delta.normalize(),step);const desired=Math.atan2(-delta.x,-delta.z);cat.group.rotation.y+=Math.atan2(Math.sin(desired-cat.group.rotation.y),Math.cos(desired-cat.group.rotation.y))*Math.min(1,dt*9)}else if(journey)arrived();else{goal=null;idleAt=time+7000;if(mode==='seek'){mode=food?'eat':'angry';eatUntil=time+4500;p.onReaction(food?'Mırıl mırıl…':'Miyav! Mama kabım boş.')}else mode='idle'}}
   if(!moving&&time>eatUntil&&['eat','angry'].includes(mode)){mode='idle';p.onReaction('')}
   for(const door of doors){const open=journey?.door?.id===door.id&&journey.stage!=='waiting';door.hinge.rotation.y=T.MathUtils.damp(door.hinge.rotation.y,open?-Math.PI*.48:0,5,dt)}
   cat.update(p.pet,time/1000,moving,mode)
   if(follow&&!drag){const a=angleTo(cat.group.position);yaw+=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))*Math.min(1,dt*3);const dist=Math.max(1,Math.hypot(cat.group.position.x,cat.group.position.z));pitch=T.MathUtils.damp(pitch,Math.atan2(.8-camera.position.y,dist),4,dt)}
   camera.lookAt(camera.position.x+Math.sin(yaw)*Math.cos(pitch),camera.position.y+Math.sin(pitch),camera.position.z+Math.cos(yaw)*Math.cos(pitch));renderer.render(scene,camera)
   el.dataset.room=currentRoom;el.dataset.catPosition=[cat.group.position.x.toFixed(2),cat.group.position.z.toFixed(2)].join(',');el.dataset.cameraYaw=yaw.toFixed(2);el.dataset.journey=journey?.stage||'idle';frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate);const lost=e=>{e.preventDefault();setError(true)};renderer.domElement.addEventListener('webglcontextlost',lost)
  return()=>{cancelAnimationFrame(frame);resize.disconnect();el.removeEventListener('pointerdown',pointerDown);el.removeEventListener('pointermove',pointerMove);el.removeEventListener('pointerup',pointerUp);el.removeEventListener('pointercancel',cancel);renderer.domElement.removeEventListener('webglcontextlost',lost);resources.forEach(r=>r.dispose());renderer.dispose();renderer.domElement.remove()}
 },[])
 return <div ref={host} className="house-webgl" role="img" aria-label="Döndürülebilen üç boyutlu oda">{error&&<p role="alert">3D oda açılamadı. Tarayıcıda donanım hızlandırmasını açıp yeniden dene.</p>}</div>
}
