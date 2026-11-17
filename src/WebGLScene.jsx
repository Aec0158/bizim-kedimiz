import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {attachGameModel} from './gameModels.js'
const SYMBOLS=['🐟','🧶','🌸','🐾','🐭','🍀','⭐','🥣']
export default function WebGLScene({ items, onHit, stack=false, paused=false }) {
 const host=useRef(null),latest=useRef({items,onHit,paused}),[error,setError]=useState(false)
 latest.current={items,onHit,paused}
 useEffect(()=>{
  const container=host.current;let renderer,alive=true
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})}catch{setError(true);return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2
  container.appendChild(renderer.domElement)
  const scene=new THREE.Scene();scene.background=new THREE.Color(stack?'#b5c6df':'#eee7f4');scene.fog=new THREE.Fog(scene.background,28,70)
  const camera=new THREE.PerspectiveCamera(38,1,.1,100),target=new THREE.Vector3(0,stack?3:0,0)
  scene.add(new THREE.HemisphereLight(0xfff5eb,0x7971a7,2))
  const sun=new THREE.DirectionalLight(0xffeddb,3.5);sun.position.set(-8,18,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;Object.assign(sun.shadow.camera,{left:-16,right:16,top:18,bottom:-16});sun.shadow.camera.updateProjectionMatrix();scene.add(sun)
  const fill=new THREE.DirectionalLight(0xd2e5ff,1.8);fill.position.set(9,5,-8);scene.add(fill)
  const resources=new Set(),textures=new Set(),meshes=new Map(),particles=[],seenEffects=new Set(),ray=new THREE.Raycaster(),pointer=new THREE.Vector2()
  const cube=new RoundedBoxGeometry(1,1,1,3,.09),sphere=new THREE.SphereGeometry(.7,40,28),plane=new THREE.PlaneGeometry(1,1),ring=new THREE.TorusGeometry(.705,.014,6,64)
  ;[cube,sphere,plane,ring].forEach(r=>resources.add(r))
  function material(color,extra={}){const m=new THREE.MeshStandardMaterial({color,roughness:.38,metalness:.06,...extra});resources.add(m);return m}
  function mesh(geometry,mat){const m=new THREE.Mesh(geometry,mat);m.castShadow=true;m.receiveShadow=true;return m}
  const floorGeo=new THREE.PlaneGeometry(200,200);resources.add(floorGeo);const floor=mesh(floorGeo,material(stack?'#99aec9':'#d6cadf',{roughness:.9}));floor.rotation.x=-Math.PI/2;floor.position.y=-.9;scene.add(floor)
  const plinth=mesh(cube,material(stack?'#718daa':'#a395b1'));plinth.scale.set(stack?11:11.2,.65,stack?6:10.5);plinth.position.y=-.55;scene.add(plinth)
  const surface=mesh(cube,material(stack?'#a5bdcf':'#e7deed',{roughness:.7}));surface.scale.set(stack?10.5:10.9,.22,stack?5.5:10.2);surface.position.y=-.16;scene.add(surface)
  if(stack)attachGameModel(plinth,'stack/stack_platform',()=>alive).then(ok=>{if(ok)plinth.material.visible=false})
  function texture(text,back=false){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const c=canvas.getContext('2d');const gradient=c.createLinearGradient(0,0,512,512);gradient.addColorStop(0,back?'#917bba':'#fffaf0');gradient.addColorStop(1,back?'#625582':'#e9dfd1');c.fillStyle=gradient;c.fillRect(0,0,512,512);c.strokeStyle=back?'#c7b6e0':'#d1bfaa';c.lineWidth=8;c.strokeRect(20,20,472,472);c.fillStyle=back?'#ffffff':'#564867';c.textAlign='center';c.textBaseline='middle';c.font=back?'130px sans-serif':/^\d+$/.test(text)?'230px Rye':'210px sans-serif';c.fillText(back?'✦':text,256,265);if(back){c.font='32px Rye';c.fillText('PATİ',256,395)}const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();textures.add(t);return t}
  function face(group,text,back,w,d,h){const mat=material('white',{map:texture(text,back),roughness:.65});const f=mesh(plane,mat);f.castShadow=false;f.scale.set(w*.91,d*.91,1);f.rotation.x=back?Math.PI/2:-Math.PI/2;f.position.y=(back?-1:1)*(h/2+.008);group.add(f)}
  function make(item){const group=new THREE.Group();group.userData={model:item.model,id:item.id,enabled:item.enabled!==false,kind:item.ball?'ball':item.card?'card':'box'};const w=item.w||1,h=item.h||1,d=item.d||1
   const body=mesh(item.ball?sphere:cube,material(item.color||'#baa0d0'));body.scale.set(item.grew?w/1.1:w,h,d);group.add(body);group.userData.body=body
   if(item.model){const visual=new THREE.Group();body.add(visual);attachGameModel(visual,item.model,()=>alive&&group.parent===scene).then(ok=>{if(ok){body.material.visible=false;for(const child of group.children)if(child!==body)child.visible=false;container.dataset.modelsLoaded=String(Number(container.dataset.modelsLoaded||0)+1)}})}
   if(item.label){face(group,item.card?SYMBOLS[Number(item.label)-1]:item.label,false,w,d,h);if(item.card)face(group,'',true,w,d,h)}
   if(item.ball){for(let i=0;i<6;i++){const strand=mesh(ring,material('#f9cbb3',{roughness:.8}));strand.rotation.set(i*.54,i*.83,i*.4);group.add(strand)}}
   group.position.set(item.x,item.y+(item.falling?0:1.3),item.z||0);group.userData.birth=performance.now();group.userData.flipFrom=item.flip?Math.PI:0;group.userData.flipTo=group.userData.flipFrom;group.rotation.x=group.userData.flipFrom;scene.add(group);return group
  }
  const sparkMaterial=material('#ffd38e')
  function spawnBurst(position,color){for(let i=0;i<12;i++){const p=mesh(sphere,sparkMaterial);p.scale.setScalar(.045+Math.random()*.04);p.position.copy(position);scene.add(p);particles.push({mesh:p,v:new THREE.Vector3((Math.random()-.5)*5,2+Math.random()*3,(Math.random()-.5)*5),life:0,max:.7,spin:false})}}
  function click(event){if(latest.current.paused)return;const rect=renderer.domElement.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects([...meshes.values()],true);let root;for(const h of hits){let o=h.object;while(o.parent&&o.parent!==scene)o=o.parent;if(o.userData.enabled){root=o;break}}if(root){spawnBurst(root.position,'#ffd38e');latest.current.onHit(root.userData.id)}else if(stack)latest.current.onHit('drop')}
  renderer.domElement.addEventListener('pointerdown',click)
  function disposeObject(obj){scene.remove(obj);obj.traverse(child=>{if(!child.userData.cachedGameModel&&child.material&&child.material!==sparkMaterial){const m=child.material;if(m.map){m.map.dispose();textures.delete(m.map)}m.dispose();resources.delete(m)}})}
  let frame,last=performance.now(),width=1,height=1
  function resize(){width=container.clientWidth;height=container.clientHeight;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();const distance=Math.max(18,11.8/(2*Math.tan(THREE.MathUtils.degToRad(19))*camera.aspect));camera.position.set(stack?distance*.46:0,stack?distance*.55:distance*.85,stack?distance*.85:distance*.65);camera.lookAt(target)}
  const observer=new ResizeObserver(resize);observer.observe(container);resize()
  function animate(time){const dt=Math.min((time-last)/1000,.04);last=time;const data=latest.current,list=typeof data.items==='function'?data.items():data.items,keys=new Set(list.filter(i=>!i.falling).map(i=>String(i.id)))
   for(const [key,obj] of meshes)if(!keys.has(key)){disposeObject(obj);meshes.delete(key)}
   if(stack){const moving=list.find(i=>i.id==='moving'),top=list.filter(i=>String(i.id).startsWith('layer-')).at(-1);if(moving&&top)container.dataset.stackOffset=(moving.x-top.x).toFixed(3)}
   for(const item of list){const key=String(item.id)
    if(item.perfect&&!seenEffects.has('perfect-'+key)){seenEffects.add('perfect-'+key);const effect=new THREE.Group();effect.position.set(item.x,item.y+.7,item.z||0);effect.scale.set(1.2,.5,1.2);scene.add(effect);attachGameModel(effect,'stack/stack_perfect',()=>alive&&effect.parent===scene);particles.push({mesh:effect,v:new THREE.Vector3(0,3,0),life:0,max:.7,spin:false})}
    if(item.falling){if(!seenEffects.has(key)){seenEffects.add(key);const obj=make(item);obj.position.y=item.y;particles.push({mesh:obj,v:new THREE.Vector3(item.direction||2,0,1),life:0,max:1.7,spin:true})}continue}
    let obj=meshes.get(key);if(obj&&(obj.userData.model!==item.model||obj.userData.kind!==(item.ball?'ball':item.card?'card':'box'))){disposeObject(obj);meshes.delete(key);obj=null}if(!obj){obj=make(item);meshes.set(key,obj)}
    obj.userData.id=item.id;obj.userData.enabled=item.enabled!==false
    const body=obj.userData.body;body.scale.set(THREE.MathUtils.damp(body.scale.x,item.w||1,16,dt),THREE.MathUtils.damp(body.scale.y,item.h||1,16,dt),THREE.MathUtils.damp(body.scale.z,item.d||1,16,dt));body.material.color.set(item.color||'#baa0d0')
    obj.position.x=item.x;obj.position.z=item.z||0;const age=(time-obj.userData.birth)/1000;obj.position.y=THREE.MathUtils.damp(obj.position.y,item.y,16,dt)
    const flip=item.flip?Math.PI:0;if(flip!==obj.userData.flipTo){obj.userData.flipFrom=obj.rotation.x;obj.userData.flipTo=flip;obj.userData.flipStart=time}
    const t=Math.min(1,(time-(obj.userData.flipStart||0))/480),ease=t*t*(3-2*t);obj.rotation.x=THREE.MathUtils.lerp(obj.userData.flipFrom,obj.userData.flipTo,ease)
    if(item.card&&t<1)obj.position.y=item.y+Math.sin(t*Math.PI)*1.1
    if(item.ball&&!data.paused){obj.rotation.z=time/1500;obj.rotation.y=time/2000;obj.position.y=item.y+Math.sin(time/260)*.18;obj.scale.setScalar(Math.min(1,age*5))}
    if(item.collected){obj.position.y=THREE.MathUtils.damp(obj.position.y,2,12,dt);obj.scale.setScalar(THREE.MathUtils.damp(obj.scale.x,.12,8,dt));obj.rotation.y+=dt*4}
   }
   if(!data.paused)for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life+=dt;p.v.y-=dt*12;p.mesh.position.addScaledVector(p.v,dt);if(p.spin){p.mesh.rotation.z+=dt*2;p.mesh.rotation.x+=dt*1.3}if(p.life>p.max){disposeObject(p.mesh);particles.splice(i,1)}}
   renderer.render(scene,camera);frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate);const lost=e=>{e.preventDefault();setError(true)};renderer.domElement.addEventListener('webglcontextlost',lost)
  return()=>{alive=false;cancelAnimationFrame(frame);observer.disconnect();renderer.domElement.removeEventListener('pointerdown',click);renderer.domElement.removeEventListener('webglcontextlost',lost);for(const t of textures)t.dispose();for(const r of resources)r.dispose();renderer.dispose();renderer.domElement.remove()}
 },[stack])
 return <div className="webgl-game" ref={host} aria-label="Üç boyutlu oyun sahnesi">{error&&<p role="alert">3D sahne açılamadı. Donanım hızlandırmasını açıp yeniden dene.</p>}</div>
}
