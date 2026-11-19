// Where the house keeps the Kiler: the kitchen's pantry cabinet (kiler dolabı) and its fridge.
// Presentation only: nothing here is saved. The kitchen's own fridge item (furniture) is the fridge;
// when the kitchen has none, a fridge is drawn too. Both stand against a wall, never over furniture,
// a door opening or under a low wall item, and they make way when the furniture moves.
// Spots are in room units: [x, z, rotation in degrees]. 0 faces +z (back wall), 90 faces +x (left wall).
import {bounds,dimensions} from './roomCatalog.js'
export const STORAGE_ROOM='feed'
export const STORAGE_SIZE={pantry:{w:2.6,h:2.6,d:1},fridge:{w:1.4,h:2.8,d:1.3}}
// The cabinet keeps a little more room at its sides so its doors can swing open.
const EDGE=5.8,GAP=.06,SWING={pantry:.45,fridge:GAP}
const DOOR_ZONES={feed:[{x:-5.4,z:0,w:1.6,d:3}]}
const hit=(a,b,pad=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+pad&&Math.abs(a.z-b.z)<(a.d+b.d)/2+pad
export const isFridge=v=>v?.product==='fridge'
function obstacles(items){
 const floor=[],walls=[]
 for(const v of Object.values(items||{})){
  const p=dimensions(v);if(!p)continue
  if(p.mount==='wall'){const w=p.w*v.scale,h=p.h*v.scale;walls.push({wall:v.wall,along:v.wall==='left'?v.z:v.x,w,bottom:v.y-h/2});continue}
  if(v.product==='rug')continue
  const b=bounds(v);floor.push({x:v.x,z:v.z,w:b.w,d:b.d})
 }
 return {floor,walls}
}
function candidates(size,near){
 const list=[]
 for(let x=-EDGE+size.w/2;x<=EDGE-size.w/2+1e-9;x+=.1)list.push({x:+x.toFixed(2),z:-EDGE+size.d/2,r:0,w:size.w,d:size.d,wall:'back',along:+x.toFixed(2)})
 for(let z=-EDGE+size.w/2;z<=EDGE-size.w/2+1e-9;z+=.1)list.push({x:-EDGE+size.d/2,z:+z.toFixed(2),r:90,w:size.d,d:size.w,wall:'left',along:+z.toFixed(2)})
 // Closest to the anchor first (beside the fridge), then the back wall before the left one.
 return list.sort((a,b)=>Math.hypot(a.x-near.x,a.z-near.z)-Math.hypot(b.x-near.x,b.z-near.z)||(a.wall===b.wall?0:a.wall==='back'?-1:1))
}
function findSpot(size,blocked,walls,zones,near,gap=GAP){
 for(const c of candidates(size,near)){
  if(zones.some(z=>hit(c,z)))continue
  if(blocked.some(b=>hit(c,b,gap)))continue
  if(walls.some(w=>w.wall===c.wall&&Math.abs(w.along-c.along)<(size.w+w.w)/2+.04&&w.bottom<size.h+.05))continue
  return c
 }
 return null
}
// {pantry:[x,z,r]|null, fridge:[x,z,r]|null} for the storage room, else null. fridge is null when the
// room has its own fridge item (that item is the fridge).
export function storageSpots(room,items){
 if(room!==STORAGE_ROOM)return null
 const {floor,walls}=obstacles(items),zones=DOOR_ZONES[room]||[]
 const own=Object.values(items||{}).find(isFridge)
 let fridge=null,anchor=own?{x:own.x,z:own.z}:{x:EDGE,z:-EDGE}
 if(!own){fridge=findSpot(STORAGE_SIZE.fridge,floor,walls,zones,anchor);if(fridge){floor.push(fridge);anchor={x:fridge.x,z:fridge.z}}}
 const pantry=findSpot(STORAGE_SIZE.pantry,floor,walls,zones,anchor,SWING.pantry)
 const r=v=>Math.round(v*100)/100,out=s=>s?[r(s.x),r(s.z),s.r]:null
 return {pantry:out(pantry),fridge:out(fridge)}
}
