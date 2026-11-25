import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {attachGameModel} from './gameModels.js'
import {CONFETTI,INK,TOY,drawCardBack,drawCardFront,drawFace,drawGlow,drawNumberTile,drawRug,drawStripes,drawYarnSkin} from './gameArt.js'
// Per-theme table colours: a quilted rug on a soft rim, readable in light and night themes.
const TABLE={pamuk:['#f9e7e1','#dba2a6','#c46a74'],bahce:['#ecf4e2','#a3c6a9','#5f9472'],gece:['#3b4573','#262d52','#f6d77a'],seftali:['#fde6d6','#eba791','#e0704f'],lavanta:['#efe8fb','#bfaee4','#8a6fd1']}
const BRICK={sky:TOY.sky,rose:TOY.rose,gold:TOY.honey}
const TOYS={ball:'ball',mouse:'mouse',paw:'fish',yarn:'yarn'}
// onReady fires once, after the first frame is painted (or when WebGL is unavailable).
export default function WebGLScene({ items, onHit, stack=false, paused=false, onReady }) {
 const host=useRef(null),latest=useRef({items,onHit,paused}),[error,setError]=useState(false)
 latest.current={items,onHit,paused,onReady}
 useEffect(()=>{
  const container=host.current;let renderer,alive=true
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})}catch{setError(true);latest.current.onReady?.();return}
  const calm=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,theme=document.documentElement.dataset.theme||'pamuk',[rugColor,rimColor,accent]=TABLE[theme]||TABLE.pamuk,night=theme==='gece'
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0x000000,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=night?1.05:1.15
  container.appendChild(renderer.domElement)
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(38,1,.1,100),target=new THREE.Vector3(0,stack?3:0,0)
  scene.add(new THREE.HemisphereLight(night?0xd9d4ff:0xfff5eb,night?0x3b3f72:0x8a7aa8,night?1.7:2))
  const sun=new THREE.DirectionalLight(night?0xffe7b8:0xffeddb,night?2.6:3.3);sun.position.set(-8,18,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;Object.assign(sun.shadow.camera,{left:-16,right:16,top:18,bottom:-16});sun.shadow.camera.updateProjectionMatrix();scene.add(sun)
  const fill=new THREE.DirectionalLight(night?0x9fb4ff:0xffd6e0,night?1.4:1.5);fill.position.set(9,5,-8);scene.add(fill)
  const resources=new Set(),textures=new Map(),meshes=new Map(),particles=[],seenEffects=new Set(),ray=new THREE.Raycaster(),pointer=new THREE.Vector2()
  const cube=new RoundedBoxGeometry(1,1,1,3,.09),sphere=new THREE.SphereGeometry(.7,40,28),ball=new THREE.SphereGeometry(.5,32,20),plane=new THREE.PlaneGeometry(1,1),ring=new THREE.TorusGeometry(.56,.035,6,48),ear=new THREE.ConeGeometry(.3,.46,3),disc=new THREE.CylinderGeometry(.62,.66,.05,36),tail=new THREE.TorusGeometry(.3,.035,6,20,Math.PI*1.2),fin=new THREE.ConeGeometry(.3,.42,3),dot=new THREE.SphereGeometry(.06,10,8),cushion=new THREE.TorusGeometry(.72,.11,10,40),bit=new THREE.PlaneGeometry(.2,.12)
  ;[cube,sphere,ball,plane,ring,ear,disc,tail,fin,dot,bit,cushion].forEach(r=>resources.add(r))
  function material(color,extra={}){const m=new THREE.MeshStandardMaterial({color,roughness:.5,metalness:0,...extra});resources.add(m);return m}
  const shared=new Map();function sharedMaterial(key,make){if(!shared.has(key)){const m=make();m.userData.shared=true;shared.set(key,m)}return shared.get(key)}
  function tex(key,draw){if(!textures.has(key)){const t=new THREE.CanvasTexture(draw());t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();textures.set(key,t)}return textures.get(key)}
  const decal=key=>sharedMaterial('decal-'+key,()=>material('white',{map:tex(key,()=>key.startsWith('face-')?drawFace(key.slice(5)):key==='back'?drawCardBack():key.startsWith('card-')?drawCardFront(+key.slice(5)):drawNumberTile(key.slice(4))),roughness:.75,transparent:key.startsWith('face-')}))
  const hole=()=>sharedMaterial('hole',()=>material(night?'#171c38':'#7a4f58',{transparent:true,opacity:night?.85:.3,roughness:1}))
  const flat=color=>sharedMaterial('flat-'+color,()=>material(color,{roughness:.6}))
  function mesh(geometry,mat){const m=new THREE.Mesh(geometry,mat);m.castShadow=true;m.receiveShadow=true;return m}
  function deco(parent,geometry,mat,setup){const m=mesh(geometry,mat);m.raycast=()=>{};setup?.(m);parent.add(m);return m}
  // Transparent canvas: the themed CSS backdrop shows through; only the table's soft shadow lands on it.
  const floorGeo=new THREE.PlaneGeometry(200,200);resources.add(floorGeo);const floor=new THREE.Mesh(floorGeo,new THREE.ShadowMaterial({opacity:night?.32:.13}));resources.add(floor.material);floor.receiveShadow=true;floor.rotation.x=-Math.PI/2;floor.position.y=-.9;scene.add(floor)
  const plinth=mesh(cube,material(rimColor,{roughness:.8}));plinth.scale.set(stack?11:11.2,.65,stack?6:10.5);plinth.position.y=-.55;scene.add(plinth)
  const rug=tex('rug',()=>drawRug(rugColor,accent,night));const surface=mesh(cube,material('white',{map:rug,roughness:.92}));surface.scale.set(stack?10.5:10.9,.22,stack?5.5:10.2);surface.position.y=-.16;scene.add(surface)
  if(stack)attachGameModel(plinth,'stack/stack_platform',()=>alive).then(ok=>{if(ok)plinth.material.visible=false})
  function face(group,key,back,w,d,h){const f=mesh(plane,decal(key));f.castShadow=false;f.raycast=()=>{};f.scale.set(w*.92,d*.92,1);f.rotation.x=back?Math.PI/2:-Math.PI/2;f.position.y=(back?-1:1)*(h/2+.008);group.add(f)}
  function buildToy(group,kind){const toy=new THREE.Group();toy.scale.setScalar(1.3);group.add(toy);group.userData.toy=toy
   if(kind==='yarn'||kind==='ball'){const skin=kind==='yarn'?tex('yarn',()=>drawYarnSkin(TOY.rose)):tex('stripes',()=>drawStripes(TOY.honey,TOY.cream));deco(toy,ball,sharedMaterial('toy-'+kind,()=>material('white',{map:skin,roughness:kind==='yarn'?.95:.35})))
    if(kind==='yarn')for(let i=0;i<3;i++)deco(toy,ring,flat('#f7b7c3'),m=>m.rotation.set(i*1.1,i*.7,i*.5))
    else deco(toy,dot,flat(TOY.honey),m=>{m.scale.setScalar(1.6);m.position.set(0,.5,.12)})}
   if(kind==='mouse'){deco(toy,ball,flat(TOY.slate),m=>m.scale.set(.85,.7,1.15));for(const s of [-1,1]){deco(toy,ball,flat(TOY.rose),m=>{m.scale.set(.36,.36,.1);m.position.set(s*.24,.34,.28)});deco(toy,dot,flat(INK),m=>m.position.set(s*.13,.13,.5))}deco(toy,dot,flat(TOY.rose),m=>{m.scale.setScalar(1.3);m.position.set(0,.02,.6)});deco(toy,tail,flat(TOY.rose),m=>{m.position.set(0,.05,-.72);m.rotation.set(0,Math.PI/2,0)})}
   if(kind==='fish'){deco(toy,ball,flat(TOY.sky),m=>m.scale.set(1.25,.85,.5));deco(toy,fin,flat(TOY.sky),m=>{m.rotation.z=-Math.PI/2;m.scale.set(1,1,.45);m.position.set(-.74,0,0)});deco(toy,dot,flat(INK),m=>m.position.set(.34,.1,.23))}
  }
  function make(item){const group=new THREE.Group(),kind=item.ball?'ball':item.card?'card':'box';group.userData={model:item.model,id:item.id,enabled:item.enabled!==false,kind};const w=item.w||1,h=item.h||1,d=item.d||1
   const body=mesh(item.ball?sphere:cube,material(item.color||'#baa0d0'));body.scale.set(item.grew?w/1.1:w,h,d);group.add(body);group.userData.body=body;if(item.model?.startsWith('stack/stack_block_'))group.userData.tint=BRICK[item.model.split('_').pop()]
   const toyName=item.ball&&TOYS[String(item.model).split('_').pop()]
   if(toyName){body.material.visible=false;buildToy(group,toyName);deco(group,disc,hole(),m=>{m.scale.set(1.05,1,1.05);m.position.y=-.8;m.castShadow=false});deco(group,cushion,flat(rimColor),m=>{m.rotation.x=Math.PI/2;m.position.y=-.8;m.castShadow=false})}
   else if(item.model){const visual=new THREE.Group();body.add(visual);attachGameModel(visual,item.model,()=>alive&&group.parent===scene).then(ok=>{if(ok){body.material.visible=false;container.dataset.modelsLoaded=String(Number(container.dataset.modelsLoaded||0)+1)}})}
   if(item.model?.includes('catch_target')){deco(group,disc,hole(),m=>{m.scale.set(1.05,1,1.05);m.castShadow=false});deco(group,cushion,flat(rimColor),m=>{m.rotation.x=Math.PI/2;m.castShadow=false})}
   if(item.model?.startsWith('stack/')){const mood=item.falling?'oops':item.id==='moving'?'calm':item.perfect?'star':'happy',f=mesh(plane,decal('face-'+mood));f.castShadow=false;f.raycast=()=>{};group.add(f);group.userData.face=f
    if(item.id==='moving'){const color=BRICK[item.model.split('_').pop()]||TOY.peach;group.userData.ears=[-1,1].map(s=>deco(group,ear,flat(color),m=>{m.userData.side=s;m.rotation.y=Math.PI/6}))}}
   if(item.label){if(item.card){face(group,'card-'+(Number(item.label)-1),false,w,d,h);face(group,'back',true,w,d,h)}else face(group,'num-'+item.label,false,w,d,h)}
   const drop=item.falling?0:item.model?.startsWith('stack/')?.45:toyName?-.9:1.3
   group.position.set(item.x,item.y+drop,item.z||0);group.userData.y=group.position.y;group.userData.birth=performance.now()+(item.card||item.label?(Number(item.id)||0)*30:0);group.userData.flipFrom=item.flip?Math.PI:0;group.userData.flipTo=group.userData.flipFrom;group.rotation.x=group.userData.flipFrom
   group.userData.pop=!calm&&!item.falling&&!item.model?.startsWith('stack/');if(group.userData.pop)group.scale.setScalar(.001);scene.add(group);return group
  }
  function spawnBurst(position,count=14,power=1){if(calm)count=Math.min(count,3);for(let i=0;i<count;i++){const p=new THREE.Mesh(bit,sharedMaterial('confetti-'+i%CONFETTI.length,()=>material(CONFETTI[i%CONFETTI.length],{side:THREE.DoubleSide,roughness:.6})));p.raycast=()=>{};p.position.copy(position);p.position.y+=.4;p.rotation.set(Math.random()*3,Math.random()*3,Math.random()*3);scene.add(p);particles.push({mesh:p,v:new THREE.Vector3((Math.random()-.5)*5*power,(3+Math.random()*3.5)*power,(Math.random()-.5)*5*power),life:0,max:.9+Math.random()*.4,spin:true,confetti:true})}}
  function click(event){if(latest.current.paused)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects([...meshes.values()],true);let root;for(const h of hits){let o=h.object;while(o.parent&&o.parent!==scene)o=o.parent;if(o.userData.enabled){root=o;break}}if(root){spawnBurst(root.position,root.userData.kind==='ball'?16:5,root.userData.kind==='ball'?1:.6);latest.current.onHit?.(root.userData.id)}else if(stack)latest.current.onHit?.('drop')}
  renderer.domElement.addEventListener('pointerdown',click)
  function disposeObject(obj){scene.remove(obj);obj.traverse(child=>{const m=child.material;if(!child.userData.cachedGameModel&&m&&!m.userData.shared&&m!==floor.material){m.dispose();resources.delete(m)}})}
  let frame,last=performance.now(),width=1,height=1,readySent=false
  function resize(){width=container.clientWidth;height=container.clientHeight;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();const distance=Math.max(18,11.8/(2*Math.tan(THREE.MathUtils.degToRad(19))*camera.aspect));camera.position.set(stack?distance*.46:0,stack?distance*.55:distance*.85,stack?distance*.85:distance*.65);camera.lookAt(target)}
  const observer=new ResizeObserver(resize);observer.observe(container);resize()
  const elastic=t=>t<=0?0:t>=1?1:Math.pow(2,-10*t)*Math.sin((t*10-.75)*(2*Math.PI)/3)+1
  function animate(time){const dt=Math.min((time-last)/1000,.04);last=time;const data=latest.current,list=typeof data.items==='function'?data.items():data.items,keys=new Set(list.filter(i=>!i.falling).map(i=>String(i.id)))
   for(const [key,obj] of meshes)if(!keys.has(key)){disposeObject(obj);meshes.delete(key)}
   if(stack){const moving=list.find(i=>i.id==='moving'),top=list.filter(i=>String(i.id).startsWith('layer-')).at(-1);if(moving&&top)container.dataset.stackOffset=(moving.x-top.x).toFixed(3)}
   for(const item of list){const key=String(item.id)
    if(item.perfect&&!seenEffects.has('perfect-'+key)){seenEffects.add('perfect-'+key);const effect=new THREE.Group();effect.position.set(item.x,item.y+.7,item.z||0);effect.scale.set(1.2,.5,1.2);scene.add(effect);attachGameModel(effect,'stack/stack_perfect',()=>alive&&effect.parent===scene);particles.push({mesh:effect,v:new THREE.Vector3(0,3,0),life:0,max:.7,spin:false});spawnBurst(effect.position,18,.9)}
    if(item.falling){if(!seenEffects.has(key)){seenEffects.add(key);const obj=make(item);obj.position.y=item.y;particles.push({mesh:obj,v:new THREE.Vector3(item.direction||2,1.5,1),life:0,max:1.7,spin:true})}continue}
    let obj=meshes.get(key);if(obj&&(obj.userData.model!==item.model||obj.userData.kind!==(item.ball?'ball':item.card?'card':'box'))){disposeObject(obj);meshes.delete(key);obj=null}if(!obj){obj=make(item);meshes.set(key,obj)}
    const u=obj.userData;u.id=item.id;u.enabled=item.enabled!==false
    const body=u.body;body.scale.set(THREE.MathUtils.damp(body.scale.x,item.w||1,16,dt),THREE.MathUtils.damp(body.scale.y,item.h||1,16,dt),THREE.MathUtils.damp(body.scale.z,item.d||1,16,dt));body.material.color.set(u.tint||item.color||'#baa0d0')
    if(u.face){const s=Math.min(body.scale.y*1.75,body.scale.x*.9);u.face.scale.set(s,s,1);u.face.position.set(0,0,body.scale.z/2+.012)}
    if(u.ears)for(const e of u.ears)e.position.set(e.userData.side*Math.min(body.scale.x*.3,1.1),body.scale.y/2+.2,body.scale.z*.3)
    obj.position.x=item.smooth?THREE.MathUtils.damp(obj.position.x,item.x,10,dt):item.x;obj.position.z=item.z||0;const age=(time-u.birth)/1000
    // Entrance: pieces pop in with a soft overshoot; reduced motion shows them at once.
    if(u.pop&&age<1.2)obj.scale.setScalar(age<0?.001:elastic(Math.min(1,age*1.6)));else if(u.pop&&!item.collected){u.pop=false;obj.scale.setScalar(1)}
    const goalY=item.collected?2:item.y;u.y=THREE.MathUtils.damp(u.y,goalY,item.model?.startsWith('stack/')?14:12,dt);let lift=0
    const flip=item.flip?Math.PI:0;if(flip!==u.flipTo){u.flipFrom=obj.rotation.x;u.flipTo=flip;u.flipStart=time}
    const t=Math.min(1,(time-(u.flipStart||0))/(calm?160:480)),ease=t*t*(3-2*t);obj.rotation.x=THREE.MathUtils.lerp(u.flipFrom,u.flipTo,ease)
    if(item.card&&t<1&&!calm)lift+=Math.sin(t*Math.PI)*1.1
    if(item.matched&&!u.matchAt){u.matchAt=time;spawnBurst(obj.position,12,.8)}
    if(u.matchAt&&!calm){const m=(time-u.matchAt)/1000;if(m<.6){lift+=Math.sin(m/.6*Math.PI)*.7;obj.rotation.y=Math.sin(m/.6*Math.PI)*.35}else obj.rotation.y=0}
    if(item.wrong&&!u.wrongAt)u.wrongAt=time;if(!item.wrong)u.wrongAt=0
    // Soft halo under the piece: gold glow for a match, a short red flash for a wrong pick.
    if((u.matchAt||u.wrongAt)&&!u.glow){u.glow=deco(obj,plane,material('white',{map:tex('glow',drawGlow),transparent:true,depthWrite:false,opacity:0}),m=>{m.castShadow=false;m.receiveShadow=false;m.rotation.x=-Math.PI/2;m.renderOrder=-1})}
    if(u.glow){const g=u.glow,w=(item.w||1),d=(item.d||1),h=(item.h||1);g.scale.set(w*1.9,d*1.8,1);g.position.y=Math.max(-h/2-.04,-.03-u.y);let o=0;if(u.wrongAt){const m=(time-u.wrongAt)/1000;o=Math.max(0,1-m/.6)*.95;g.material.color.set('#ff5d6c')}else if(u.matchAt){const m=(time-u.matchAt)/1000;o=calm?.5:m<.35?m/.35:Math.max(.5,1-(m-.35)/1.4);g.material.color.set(night?'#ffe38a':'#ffc94d')}g.material.opacity=o;g.visible=o>.01}
    if(item.card&&u.wrongAt&&!calm){const m=(time-u.wrongAt)/1000;obj.rotation.z=m<.45?Math.sin(m*42)*.1*(1-m/.45):0}else obj.rotation.z=0
    // Landing squash for tower bricks: stretch on the way down, squash on contact, settle.
    if(key.startsWith('layer-')&&!calm){const a=age-.12;if(a>0&&a<.9){const q=Math.exp(-a*7)*Math.sin(a*26)*.28;u.squash=true;obj.scale.set(1+q*.5,1-q,1+q*.5)}else if(u.squash){u.squash=false;obj.scale.setScalar(1)}}
    if(key==='moving'&&!calm&&!data.paused)obj.rotation.z=Math.sin(time/420)*.025
    if(u.toy&&!data.paused&&!calm){u.toy.position.y=Math.sin(time/260)*.14;u.toy.rotation.y=Math.sin(time/700)*.6;u.toy.rotation.z=Math.sin(time/380)*.12}
    if(item.label&&!item.card&&!item.collected&&!calm&&!data.paused)lift+=Math.sin(time/650+Number(item.id))*.05
    if(item.collected){obj.scale.setScalar(THREE.MathUtils.damp(obj.scale.x,.12,8,dt));obj.rotation.y+=dt*4;if(!u.collectedAt){u.collectedAt=time;spawnBurst(obj.position,10,.7)}}
    obj.position.y=u.y+lift
   }
   if(!data.paused)for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life+=dt;p.v.y-=dt*(p.confetti?7:12);if(p.confetti)p.v.multiplyScalar(1-dt*1.6);p.mesh.position.addScaledVector(p.v,dt);if(p.spin){p.mesh.rotation.z+=dt*(p.confetti?7:2);p.mesh.rotation.x+=dt*(p.confetti?5:1.3)}if(p.confetti&&p.life>p.max*.7)p.mesh.scale.setScalar(Math.max(.01,(p.max-p.life)/(p.max*.3)));if(p.life>p.max){disposeObject(p.mesh);particles.splice(i,1)}}
   renderer.render(scene,camera);if(!readySent){readySent=true;latest.current.onReady?.()}frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate);const lost=e=>{e.preventDefault();setError(true)};renderer.domElement.addEventListener('webglcontextlost',lost)
  return()=>{alive=false;cancelAnimationFrame(frame);observer.disconnect();renderer.domElement.removeEventListener('pointerdown',click);renderer.domElement.removeEventListener('webglcontextlost',lost);for(const t of textures.values())t.dispose();for(const m of shared.values())m.dispose();for(const r of resources)r.dispose();renderer.dispose();renderer.domElement.remove()}
 },[stack])
 return <div className={`webgl-game ${stack?'webgl-stack':''}`} ref={host} aria-label="Üç boyutlu oyun sahnesi">{error&&<p role="alert">3D sahne açılamadı. Donanım hızlandırmasını açıp yeniden dene.</p>}</div>
}
