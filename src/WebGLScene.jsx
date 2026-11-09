import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
// All play pieces are meshes, lit and projected by a perspective camera.
export default function GameScene({ items, onHit, stack=false, paused=false }) {
 const host=useRef(null),latest=useRef({items,onHit,paused}),[error,setError]=useState(false)
 latest.current={items,onHit,paused}
 useEffect(()=>{
  const container=host.current;let renderer
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false})}catch{setError(true);return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.setClearColor('#dce5ec');container.appendChild(renderer.domElement)
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.1,150)
  camera.position.set(stack?10:7,stack?10:13,stack?16:12);camera.lookAt(0,stack?5:0,0)
  scene.add(new THREE.HemisphereLight(0xfff4e1,0x526780,2))
  const sun=new THREE.DirectionalLight(0xffffff,3);sun.position.set(-7,15,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-15,right:15,top:20,bottom:-15});scene.add(sun)
  const floor=new THREE.Mesh(new THREE.BoxGeometry(30,.4,30),new THREE.MeshStandardMaterial({color:'#b8c7cb',roughness:.9}));floor.position.y=-.7;floor.receiveShadow=true;scene.add(floor)
  const meshes=new Map(),ray=new THREE.Raycaster(),pointer=new THREE.Vector2()
  const box=new THREE.BoxGeometry(1,1,1),sphere=new THREE.SphereGeometry(.65,32,24)
  function label(text){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff5e3';ctx.fillRect(0,0,256,256);ctx.fillStyle='#473754';ctx.font='bold 140px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,136);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture}
  function remove(mesh){scene.remove(mesh);mesh.material.forEach(m=>{m.map?.dispose();m.dispose()})}
  const resize=new ResizeObserver(()=>{const w=container.clientWidth,h=container.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()});resize.observe(container)
  const click=event=>{const r=renderer.domElement.getBoundingClientRect();pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects([...meshes.values()]).find(h=>h.object.userData.enabled);if(hit)latest.current.onHit(hit.object.userData.id);else if(stack)latest.current.onHit('drop')}
  renderer.domElement.addEventListener('pointerdown',click)
  let frame,last=performance.now()
  const animate=time=>{const dt=Math.min((time-last)/1000,.05);last=time;const data=latest.current;const list=typeof data.items==='function'?data.items():data.items;const keys=new Set(list.map(i=>String(i.id)))
   for(const [key,mesh] of meshes)if(!keys.has(key)){remove(mesh);meshes.delete(key)}
   for(const item of list){const key=String(item.id);let mesh=meshes.get(key)
    if(!mesh){const materials=Array.from({length:6},()=>new THREE.MeshStandardMaterial({color:item.color||'#ad8bc3',roughness:.38}));if(item.label){materials[2].map=label(item.label);materials[2].color.set('white')}
     mesh=new THREE.Mesh(item.ball?sphere:box,materials);mesh.castShadow=true;mesh.receiveShadow=true;mesh.position.set(item.x,item.y,item.z||0);scene.add(mesh);meshes.set(key,mesh)}
    mesh.userData={id:item.id,enabled:item.enabled!==false};mesh.scale.set(item.w||1,item.h||1,item.d||1)
    mesh.position.x=item.x;mesh.position.z=item.z||0;mesh.position.y=THREE.MathUtils.damp(mesh.position.y,item.y,18,dt)
    mesh.rotation.x=THREE.MathUtils.damp(mesh.rotation.x,item.flip?Math.PI:0,12,dt)
    if(item.ball&&!data.paused){mesh.rotation.z+=dt*.8;mesh.position.y=item.y+Math.sin(time/350)*.15}
    if(item.color)mesh.material.forEach(m=>{if(!m.map)m.color.set(item.color)})
   }
   renderer.render(scene,camera);frame=requestAnimationFrame(animate)
  };frame=requestAnimationFrame(animate)
  const lost=e=>{e.preventDefault();setError(true)};renderer.domElement.addEventListener('webglcontextlost',lost)
  return()=>{cancelAnimationFrame(frame);resize.disconnect();renderer.domElement.removeEventListener('pointerdown',click);renderer.domElement.removeEventListener('webglcontextlost',lost);for(const mesh of meshes.values())remove(mesh);floor.geometry.dispose();floor.material.dispose();box.dispose();sphere.dispose();renderer.dispose();renderer.domElement.remove()}
 },[stack])
 return <div className="webgl-game" ref={host} aria-label="Üç boyutlu oyun sahnesi">{error&&<p role="alert">3D sahne açılamadı. Tarayıcının donanım hızlandırmasını açıp tekrar dene.</p>}</div>
}
