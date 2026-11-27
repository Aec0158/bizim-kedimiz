import {project,compareDepth,polygonContains} from './isometric.js'
import {drawIllustratedAsset,INK,shade,assetDescriptor,roundPath} from './illustratedAssets.js'
import {drawIllustratedCat} from './illustratedCat.js'
import {drawPrinceArt} from './princeArt.js'
import {artworkById,bounds,productById} from './roomCatalog.js'
import {DOORS,ROOM_PORTALS} from './houseNavigation.js'
import {lightingFor} from './houseLighting.js'
import {bowlHasFood,waterNeedsChanging,litterNeedsCleaning} from './houseCare.js'
export class IllustratedAssets{
 constructor(){this.images=new Map();this.sprites=new Map();this.revision=0;this.disposed=false;this.paper=this.load('/art/cozy-paper.webp')}
 load(src){if(this.images.has(src))return this.images.get(src);const image=new Image();image.onload=()=>{if(!this.disposed)this.revision++};image.onerror=()=>{if(!this.disposed)this.revision++};image.src=src;this.images.set(src,image);return image}
 art(id){const art=artworkById(id);if(!art)return null;if(art.scene){const key='prince-'+art.scene;if(!this.images.has(key))this.images.set(key,drawPrinceArt(art.scene,512));return this.images.get(key)}const image=this.load(art.thumb||art.src);return image.complete&&image.naturalWidth?image:null}
 sprite(value,scale,utility){const key=JSON.stringify([value.product,value.color,value.art,value.wall,value.rotation,value.scale,scale.toFixed(2),this.revision,...utility]);if(this.sprites.has(key))return this.sprites.get(key)
  const b=bounds(value),span=Math.max(b.w+b.d,b.h*2,4),size=Math.min(600,Math.ceil((span+4)*scale*1.6)),canvas=document.createElement('canvas');canvas.width=canvas.height=size;const dpr=1.5,view={scale:scale*dpr,cx:size/2,cy:size*.72},ctx=canvas.getContext('2d',{willReadFrequently:true});drawIllustratedAsset(ctx,{...value,x:0,y:0,z:0},view,{art:id=>this.art(id),catalog:src=>this.load(src),food:utility[0],waterDue:utility[1],litterDue:utility[2],lightsOn:utility[3],active:utility[4]});const sprite={canvas,w:size/dpr,h:size/dpr,ax:view.cx/dpr,ay:view.cy/dpr};this.sprites.set(key,sprite);if(this.sprites.size>60){const oldest=this.sprites.keys().next().value;this.sprites.get(oldest).canvas.width=0;this.sprites.delete(oldest)}return sprite
 }
 dispose(){this.disposed=true;for(const image of this.images.values())if(image instanceof Image){image.onload=null;image.onerror=null}for(const sprite of this.sprites.values())sprite.canvas.width=0;this.sprites.clear();this.images.clear()}
}
function polygon(ctx,points,fill,stroke=INK,width=2.1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}}
function floorPolygon(view){return [[-6,0,-6],[6,0,-6],[6,0,6],[-6,0,6]].map(([x,y,z])=>project({x,y,z},view))}
export function drawRoomBase(ctx,view,layout,room,assets,connected=false){const look=layout.look,world=(x,y,z)=>project({x,y,z},view),wood=look.floorColor,wall=look.wall
 // A quiet warm backdrop keeps the room open, rather than trapping it inside a colored web card.
 if(!connected){ctx.fillStyle=shade(look.background||'#e8cbb0',12);ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)}
 const floor=floorPolygon(view);ctx.save();ctx.shadowColor='#674b3523';ctx.shadowBlur=18;ctx.shadowOffsetY=9;polygon(ctx,floor,'#c9aa85',null);ctx.restore()
 polygon(ctx,[world(-6,-.25,6),world(6,-.25,6),world(6,0,6),world(-6,0,6)],shade(wood,-22));polygon(ctx,[world(6,0,-6),world(6,-.25,-6),world(6,-.25,6),world(6,0,6)],shade(wood,-34))
 polygon(ctx,floor,wood);ctx.save();polygon(ctx,floor,null,null);ctx.clip();const tile=1.5
 for(let row=-4;row<4;row++)for(let col=-4;col<4;col++){const x=col*tile,z=row*tile;if(look.floor==='stone'){polygon(ctx,[world(x,.006,z),world(x+tile,.006,z),world(x+tile,.006,z+tile),world(x,.006,z+tile)],shade(wood,(row+col)%2?8:-5),'#f1e5cf',.8)}else for(let i=0;i<5;i++){const vertical=(row+col)%2===0,x0=x+(vertical?i*tile/5:0),z0=z+(vertical?0:i*tile/5),w=vertical?tile/5:tile,d=vertical?tile:tile/5;polygon(ctx,[world(x0,.006,z0),world(x0+w,.006,z0),world(x0+w,.006,z0+d),world(x0,.006,z0+d)],shade(wood,((row*19+col*7+i*13)%15)-3),'#79583d70',.65);const a=world(x0+w*.16,.01,z0+d*.26),b=world(x0+w*.84,.01,z0+d*.74);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineWidth=.45;ctx.strokeStyle='#79583d35';ctx.stroke()}}
 if(assets.paper.complete&&assets.paper.naturalWidth){ctx.globalAlpha=.08;ctx.globalCompositeOperation='multiply';ctx.fillStyle=ctx.createPattern(assets.paper,'repeat');ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)}ctx.restore()
 for(const side of ['back','left']){
  const height=connected&&ROOM_PORTALS[room]?.some(portal=>portal.side===side) ? .9 : 5.2
  const point=(u,y)=>side==='left'?world(-5.98,y,u):world(u,y,-5.98)
  const wallShape=[point(-6,0),point(6,0),point(6,height),point(-6,height)]
  polygon(ctx,wallShape,side==='left'?shade(wall,3):shade(wall,-7));ctx.save();polygon(ctx,wallShape,null,null);ctx.clip()
  const line=(a,b,color,width=.7)=>{const pa=point(...a),pb=point(...b);ctx.beginPath();ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()};const pattern=look.wallpaper||'panels'
  for(let u=-6;u<6;u+=.9){if(pattern==='plain')continue;if(pattern==='panels'){line([u,.3],[u,5.2],'#aeab8550',.7);for(let y=.5;y<5;y+=1.05){line([u,y],[u+.45,y+.52],'#b1b18f35',.6);line([u+.45,y+.52],[u+.9,y],'#b1b18f35',.6)}}else for(let y=.4;y<5.2;y+=.6){const p=point(u,y);ctx.fillStyle='#ae947455';if(pattern==='hearts'||pattern==='waves'){ctx.font='9px sans-serif';ctx.fillText(pattern==='hearts'?'♥':'∿',p.x,p.y)}else if(pattern==='dots'){ctx.beginPath();ctx.arc(p.x,p.y,1,0,Math.PI*2);ctx.fill()}else if(pattern==='diamonds'){ctx.beginPath();ctx.moveTo(p.x,p.y-2.6);ctx.lineTo(p.x+1.6,p.y);ctx.lineTo(p.x,p.y+2.6);ctx.lineTo(p.x-1.6,p.y);ctx.closePath();ctx.fill()}else if(pattern==='stars'){ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5,r=i%2?1:2.7;ctx.lineTo(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r)}ctx.fill()}else{line([u,y],[u+.9,y],'#ad9c8650');line([u,y],[u,y+.6],'#ad9c8650')}}}
  if(assets.paper.complete&&assets.paper.naturalWidth){ctx.globalAlpha=.045;ctx.globalCompositeOperation='multiply';ctx.fillStyle=ctx.createPattern(assets.paper,'repeat');ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)}ctx.restore()
  for(const [y,color,width] of [[.16,'#c7b092',5],[.29,'#f3e3c8',1.5],[height-.04,'#f4e7ce',4]]){const a=point(-6,y),b=point(6,y);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 }
 polygon(ctx,floor,null,INK,2.2)
}
export function drawDoors(ctx,view,room,cat,doors=[]){const result=[];for(const {to:id,key,side,exit} of ROOM_PORTALS[room]){const alongX=side==='left'||side==='right',sign=side==='left'||side==='back'?1:-1,horizontal=(u,y,depth=.04)=>project(alongX?{x:exit.x+sign*depth,y,z:exit.z-sign*u}:{x:exit.x+sign*u,y,z:exit.z+sign*depth},view),corners=[horizontal(-1.18,0),horizontal(1.18,0),horizontal(1.18,3.55),horizontal(-1.18,3.55)];polygon(ctx,corners,'#78604a',INK,2.2);const open=doors.includes(key)||cat.journey?.door===key&&cat.journey.stage!=='approach',hinge=horizontal(-1.08,0),hingeTop=horizontal(-1.08,3.43),far=horizontal(open?-.23:1.08,0,open?1.85:.06),farTop=horizontal(open?-.23:1.08,3.43,open?1.85:.06);polygon(ctx,[hinge,far,farTop,hingeTop],'#d5b389',INK,1.4);for(const y of [.3,1.55,3.18]){const a=horizontal(-.91,y,.09),b=open?{x:far.x+(farTop.x-far.x)*(y/3.43),y:far.y+(farTop.y-far.y)*(y/3.43)}:horizontal(.9,y,.09);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle='#ae8d695e';ctx.lineWidth=1;ctx.stroke()}
 const knob=horizontal(open?-.45:.8,1.65,open?1.4:.12);ctx.fillStyle='#876847';ctx.beginPath();ctx.arc(knob.x,knob.y,2.2,0,Math.PI*2);ctx.fill();const tag=horizontal(0,3.93,.06);ctx.save();ctx.font=`600 ${Math.max(9,view.scale*.48)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';const width=ctx.measureText(DOORS[id].label).width+14;ctx.fillStyle='#f6ecd7';ctx.fillRect(tag.x-width/2,tag.y-9,width,18);ctx.fillStyle='#735841';ctx.fillText(DOORS[id].label,tag.x,tag.y);ctx.restore();result.push({type:'door',id,polygon:corners})}return result}
function drawPlayer(ctx,point,scale,actor,seconds){
 const dancing=['dance','dance_step','dance_spin'].includes(actor.state)
 const beat=(actor.poseTime||0)*Math.PI*1.25
 const sideStep=actor.state==='dance_step',spinning=actor.state==='dance_spin'
 const pace=actor.moving?Math.sin(seconds*10.5):0
 const beatSide=dancing?Math.sin(beat):0
 const sway=beatSide*(sideStep?.26:.12)+pace*.055
 const dip=dancing?Math.cos(beat*2)*.05:Math.abs(pace)*.057
 const turn=spinning?Math.cos(beat):1
 const width=.46+.54*Math.abs(turn),look=actor.look||{}
 const top=look.topColorPaint||'#af6976',skin=look.skinPaint||'#f2c5a7',hair=look.hairColorPaint||'#5b3d37'
 const oval=(x,y,w,h,color,angle=0)=>{
  ctx.beginPath()
  ctx.ellipse(point.x+x*scale,point.y+y*scale,w*scale,h*scale,angle,0,Math.PI*2)
  ctx.fillStyle=color
  ctx.fill()
 }
 oval(0,0,.52,.14,'#69453133')
 for(const side of [-1,1]){
  const stride=side*pace,step=Math.max(0,side*beatSide)
  const x=sway*.5+side*(.18+step*(sideStep?.22:.06))
  const lift=Math.max(0,stride)*.21+step*(sideStep?.14:.06)
  oval(x+stride*.075,-.29-lift+dip*.5,.145,.27,look.bottomColorPaint||look.bottomPaint||'#62738a',stride*.28)
  oval(x+stride*.15,-.08-lift,.18,.12,look.shoesPaint||'#ebe0cc')
  const raise=dancing?(spinning?.14:.36)+side*beatSide*.22:actor.state==='wave'&&side===1?.45:0
  const arm=side*(dancing?.5+side*beatSide*.21:.32)-stride*.23
  const shoulder=sway+side*(.36*width+.085*Number(dancing))
  oval(shoulder,-.67+dip-raise*.56,.125,.28,top,arm)
  oval(shoulder+Math.sin(arm)*.18,-.48+dip-raise,.116,.12,skin)
 }
 oval(sway,-.77+dip,.36*width,.34,top,beatSide*.12)
 oval(sway,-1.32+dip,.43*width,.39,skin)
 if(look.hair!=='bald')oval(sway,turn<0?-1.36+dip:-1.58+dip,.42*width,turn<0?.35:.2,hair)
 if(turn>0){
  if(look.beard&&look.beard!=='none')oval(sway,-1.12+dip,.19*width,.11,look.beardColorPaint||hair)
  for(const side of [-1,1])oval(sway+side*.13*width,-1.28+dip,.039,.057,look.eyesPaint||'#5b3d37')
 }
}

export function drawRoomContents(ctx,width,height,view,p,state,time,assets,seconds,interactive=true){
 const lighting=lightingFor(p.editing?{...p.preferences,lighting:'day',lamps:'off'}:p.preferences,p.now),utility=[bowlHasFood(p.pet,p.now),waterNeedsChanging(p.houseCare?.water,p.now),litterNeedsCleaning(p.houseCare?.litter,p.now),lighting.lampsOn],hits=interactive?drawDoors(ctx,view,p.room,state,p.activeDoors):[]
 const entries=Object.entries(p.layout.items).filter(([,v])=>!['front','right'].includes(v.wall)).map(([id,v])=>({...assetDescriptor(id,v,p.room),...v,...bounds(v),layer:v.wall!=='floor'?-1:v.product==='rug'?0:1,value:v}));if(state.room===p.room)entries.push({id:'cat',x:state.x,z:state.z,w:.7,d:.7,layer:1,cat:true})
 if(!p.editing)for(const [id,actor] of Object.entries(p.actors||{}))if(actor.room===p.room)entries.push({id,actor,x:actor.x,z:actor.z,w:.8,d:.8,layer:1})
 entries.sort(compareDepth)
 for(const e of entries){if(e.cat){const point=project({x:state.x,z:state.z},view);drawIllustratedCat(ctx,point,view.scale,p.pet,state,time,Boolean(state.journey)||p.preferences?.motion!==false);hits.push({type:'cat',x:point.x-view.scale*1.25,y:point.y-view.scale*2.5,w:view.scale*2.5,h:view.scale*2.7});continue}
  if(e.actor){const point=project(e.actor,view),scale=view.scale*1.3;drawPlayer(ctx,point,scale,e.actor,seconds)
   hits.push({type:'player',id:e.id,x:point.x-scale*.7,y:point.y-scale*1.8,w:scale*1.4,h:scale*1.8});continue}
  const v=e.value,anchor=project({x:v.x,y:v.y,z:v.z},view),sprite=assets.sprite(v,view.scale,[...utility,!!p.furniture?.[`${p.room}:${e.id}`]]);if(v.wall==='floor'&&v.product!=='rug'){ctx.fillStyle='#71533718';const size=bounds(v);ctx.beginPath();ctx.ellipse(anchor.x+2,anchor.y+3,(size.w+size.d)*view.scale*.36,(size.w+size.d)*view.scale*.1,0,0,Math.PI*2);ctx.fill()}
  const x=anchor.x-sprite.ax,y=anchor.y-sprite.ay;ctx.drawImage(sprite.canvas,x,y,sprite.w,sprite.h);hits.push({type:'item',id:e.id,value:v,sprite,x,y,w:sprite.w,h:sprite.h})
  if(p.editing&&p.selected===e.id){const b=bounds(v),points=v.wall==='floor'?[[-b.w/2,-b.d/2],[b.w/2,-b.d/2],[b.w/2,b.d/2],[-b.w/2,b.d/2]].map(([x,z])=>project({x:v.x+x,y:.04,z:v.z+z},view)):[[-b.w/2,-b.h/2],[b.w/2,-b.h/2],[b.w/2,b.h/2],[-b.w/2,b.h/2]].map(([u,h])=>project(v.wall==='left'?{x:v.x+.16,y:v.y+h,z:v.z-u}:{x:v.x+u,y:v.y+h,z:v.z+.16},view));ctx.save();ctx.setLineDash([5,3]);polygon(ctx,points,p.placementIssue?'#c76f5530':'#7b9c9028',p.placementIssue?'#bb6046':'#517b6e',2);ctx.restore()}
 }
 if(p.editing&&p.selected!=null&&p.layout.items[p.selected]){const v=p.layout.items[p.selected],b=bounds(v),anchor=project(v,view),top=project({...v,y:v.y+(v.wall==='floor'?b.h:b.h/2)+.35},view),label=productById(v.product).title;ctx.save();ctx.strokeStyle='#356775';ctx.lineWidth=2;ctx.setLineDash([4,3]);if(v.wall==='floor'){ctx.beginPath();ctx.ellipse(anchor.x,anchor.y,Math.max(12,(b.w+b.d)*view.scale*.32),Math.max(6,(b.w+b.d)*view.scale*.13),0,0,Math.PI*2);ctx.stroke()}ctx.setLineDash([]);ctx.font='600 11px sans-serif';const w=ctx.measureText(label).width+18,x=Math.max(4,Math.min(width-w-4,top.x-w/2)),y=Math.max(5,top.y-23);roundPath(ctx,x,y,w,23,6);ctx.fillStyle='#fff8e8';ctx.fill();ctx.stroke();ctx.fillStyle=INK;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x+w/2,y+11.5);ctx.restore()}
 if(lighting.mode!=='day'){ctx.save();polygon(ctx,[[-6,5.2,6],[-6,5.2,-6],[6,5.2,-6],[6,-.25,-6],[6,-.25,6],[-6,-.25,6]].map(([x,y,z])=>project({x,y,z},view)),null,null);ctx.clip();ctx.fillStyle=lighting.mode==='night'?'#202a4b':'#b86b43';ctx.globalAlpha=lighting.mode==='night'?.48:.32;ctx.fillRect(0,0,width,height);ctx.restore()}
 if(lighting.lampsOn){const lamps=Object.values(p.layout.items).filter(v=>['lamp','tableLamp','starLamp','stringLights','moonLamp'].includes(v.product));if(!lamps.some(v=>v.product!=='stringLights'))lamps.push({x:0,z:0,product:'ceiling'});ctx.save();polygon(ctx,floorPolygon(view),null,null);ctx.clip();ctx.globalCompositeOperation='screen';for(const lamp of lamps.slice(0,5)){const point=project(lamp,view),radius=lamp.product==='stringLights'?view.scale*4:view.scale*6,glow=ctx.createRadialGradient(point.x,point.y,1,point.x,point.y,radius);glow.addColorStop(0,lighting.mode==='night'?'#f5c77eb3':'#e8ac6919');glow.addColorStop(1,'#e8ac6900');ctx.fillStyle=glow;ctx.fillRect(point.x-radius,point.y-radius,radius*2,radius*2)}ctx.restore()}
 return hits
}
export function hitTest(point,hits){for(const hit of [...hits].reverse()){if(hit.type==='door'){if(polygonContains(point,hit.polygon))return hit}else if(point.x>=hit.x&&point.x<=hit.x+hit.w&&point.y>=hit.y&&point.y<=hit.y+hit.h){if(hit.type==='cat'||hit.type==='player')return hit;const sx=Math.floor((point.x-hit.x)/hit.w*hit.sprite.canvas.width),sy=Math.floor((point.y-hit.y)/hit.h*hit.sprite.canvas.height);if(hit.sprite.canvas.getContext('2d').getImageData(sx,sy,1,1).data[3]>30)return hit}}return null}
export function thumbnail(product,color='#c78e70'){const canvas=document.createElement('canvas');canvas.width=canvas.height=192;const value={product,color,rotation:0,scale:1,x:0,y:0,z:0,wall:productById(product).mount==='wall'?'back':'floor',art:'prince-home'},b=bounds(value),scale=Math.min(65,170/(Math.max((b.w+b.d)*.866,b.h+(b.w+b.d)/2)+.2)),view={scale,cx:96,cy:135};const ctx=canvas.getContext('2d');ctx.fillStyle='#f4e7d4';ctx.fillRect(0,0,192,192);drawIllustratedAsset(ctx,value,view,{food:true});return canvas.toDataURL('image/webp',.9)}
