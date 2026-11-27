import {artworkById,dimensions,productById,WALL_SIDES,wallAlong,wallPointAt} from './roomCatalog.js'
import {ROOM_PORTALS} from './houseNavigation.js'
import {ArtImage} from './RoomDesigner.jsx'

const wallDirection=wall=>wall==='left'||wall==='front'?-1:1

export default function WallEditor({wall,onWall,layout,room,selected,onSelect,onPlace,saving}){
 const direction=wallDirection(wall)
 const position=along=>`${50+direction*along/12*100}%`
 const canPlace=layout.items[selected]?.wall===wall
 const snap=n=>Math.round(n*4)/4
 function place(event){
  if(!canPlace||saving)return
  const rect=event.currentTarget.getBoundingClientRect()
  const along=direction*((event.clientX-rect.left)/rect.width-.5)*12
  onPlace(wallPointAt(wall,snap(along),snap((1-(event.clientY-rect.top)/rect.height)*4.6)))
 }
 const door=ROOM_PORTALS[room]?.find(portal=>portal.side===wall)
 return <div className="wall-editor">
  <nav aria-label="Duvar görünümü">
   <button type="button" onClick={()=>onWall('')} aria-pressed={!wall}>Oda planı</button>
   {Object.entries(WALL_SIDES).map(([side,{label}])=><button key={side} type="button" aria-pressed={wall===side} onClick={()=>onWall(side)}>{label}</button>)}
  </nav>
  {wall&&<div className="wall-editor-stage" aria-label={WALL_SIDES[wall].label} style={{'--edited-wall':layout.look.wall}}>
   <button type="button" className="wall-editor-surface" disabled={!canPlace||saving} onClick={place}
    aria-label="Duvar üzerinde yer seç" tabIndex={-1}/>
   {door&&<div className="wall-editor-door" style={{left:position(wallAlong(wall,door.exit))}}>Kapı</div>}
   {Object.entries(layout.items).filter(([,v])=>v.wall===wall).map(([id,v])=>{
    const {w,h}=dimensions(v),product=productById(v.product),art=product.id==='painting'
    return <button type="button" key={id} className={`wall-editor-item ${art?'wall-editor-picture':''}`}
     aria-label={product.title} aria-pressed={selected===id} onClick={()=>onSelect(id)}
     style={{left:position(wallAlong(wall,v)),bottom:`${(v.y-h*v.scale/2)/4.6*100}%`,width:`${w*v.scale/12*100}%`,height:`${h*v.scale/4.6*100}%`,'--frame-color':v.color}}>
      {art?<ArtImage art={artworkById(v.art)||artworkById('prince-home')}/>:<img alt="" src={`/catalog-illustrated/${product.base||product.id}.webp`}/>}
    </button>
   })}
  </div>}
 </div>
}
