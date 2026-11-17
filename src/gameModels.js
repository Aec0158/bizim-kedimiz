import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
const cache=new Map(),loader=new GLTFLoader()
// Successful and failed requests are shared across scene mounts. Cached GPU assets
// belong to this module, not to an individual game's disposal lifecycle.
export function gameModel(name){
 if(!cache.has(name))cache.set(name,loader.loadAsync(`/models/games/${name}.glb`).then(({scene})=>{
  const bounds=new THREE.Box3().setFromObject(scene),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3())
  scene.position.sub(center)
  const normalized=new THREE.Group();normalized.add(scene);normalized.scale.set(1/(size.x||1),1/(size.y||1),1/(size.z||1))
  normalized.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.userData.cachedGameModel=true}})
  return normalized
 }).catch(()=>null))
 return cache.get(name)
}
export function attachGameModel(parent,name,isAlive=()=>true){
 return gameModel(name).then(template=>{if(!template||!isAlive())return false;const clone=template.clone(true);clone.traverse(o=>{if(o.isMesh)o.raycast=()=>{}});parent.add(clone);return true})
}
