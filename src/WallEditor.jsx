import {artworkById,dimensions,productById,WALL_SIDES,wallAlong,wallPointAt} from './roomCatalog.js'
import {ROOM_PORTALS} from './houseNavigation.js'
import {ArtImage} from './RoomDesigner.jsx'

function WallMount({item,product}){
 switch(product.id){
  case 'painting':return <ArtImage art={artworkById(item.art)||artworkById('prince-home')}/>
  case 'window':return <span className="wall-mount-window" aria-hidden="true"/>
  case 'mirror':return <span className="wall-mount-mirror" aria-hidden="true"/>
  case 'stringLights':return <span className="wall-mount-lights" aria-hidden="true">{[0,1,2,3,4].map(i=><i key={i}/>)}</span>
  default:return <img alt="" src={`/catalog-illustrated/${product.base||product.id}.webp`}/>
 }
}

export default function WallEditor({wall,layout,room,selected,onSelect,onPlace,saving}){
 const direction=wall==='left'||wall==='front'?-1:1
 const position=along=>`${50+direction*along/12*100}%`
 const canPlace=layout.items[selected]?.wall===wall
 const snap=n=>Math.round(n*4)/4
 const door=ROOM_PORTALS[room]?.find(portal=>portal.side===wall)
 return <div className="wall-editor">
  <div className="wall-editor-stage" aria-label={WALL_SIDES[wall].label} data-pattern={layout.look.wallpaper} style={{'--sample-color':layout.look.wall}}>
   <button type="button" className="wall-editor-surface" disabled={!canPlace||saving} onClick={event=>{
    const rect=event.currentTarget.getBoundingClientRect()
    const along=direction*((event.clientX-rect.left)/rect.width-.5)*12
    onPlace(wallPointAt(wall,snap(along),snap((1-(event.clientY-rect.top)/rect.height)*4.6)))
   }} aria-label="Duvar üzerinde yer seç" tabIndex={-1}/>
   {door&&<div className="wall-editor-door" role="img" aria-label="Kapı" style={{left:position(wallAlong(wall,door.exit))}}><span/></div>}
   {Object.entries(layout.items).filter(([,item])=>item.wall===wall).map(([id,item])=>{
    const {w,h}=dimensions(item)
    const product=productById(item.product)
    return <button type="button" key={id} className={`wall-editor-item ${product.id==='painting'?'wall-editor-picture':''}`}
     aria-label={product.title} aria-pressed={selected===id} disabled={saving} onClick={()=>onSelect(id)}
     style={{left:position(wallAlong(wall,item)),bottom:`${(item.y-h*item.scale/2)/4.6*100}%`,width:`${w*item.scale/12*100}%`,height:`${h*item.scale/4.6*100}%`,'--frame-color':item.color}}>
     <WallMount item={item} product={product}/>
    </button>
   })}
  </div>
 </div>
}
