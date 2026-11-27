import {SHOP_ITEMS,SHOP_INDEX} from './shopCatalog.js'
import {ROOM_PORTALS} from './houseNavigation.js'
export const ARTWORKS=[
 ...[['home','Tilkiyle Dostluk'],['sleep','B-612 ve Yıldızlar'],['feed','Biricik Gül'],['bath','Gün Batımı'],['journey','Yıldızlara Yolculuk'],['garden','Güller Bahçesi'],['comet','Kayan Yıldız'],['baobab','Baobab ve Gezegen']].map(([scene,title])=>({id:`prince-${scene}`,scene,title,collection:'Küçük Prens',aspect:1.6,width:2560,height:1600,credit:'Bizim Kedimiz için özgün Küçük Prens esinli çizim'})),
 {id:'classic-mona',title:'Mona Lisa',artist:'Leonardo da Vinci',collection:'Klasikler',src:'/art/mona.webp',thumb:'/art/mona-thumb.webp',aspect:1692/2560,width:1692,height:2560,source:'https://commons.wikimedia.org/wiki/File:Mona_Lisa.jpg',credit:'Kamu malı · Wikimedia Commons / Louvre'},
 {id:'classic-pearl',title:'İnci Küpeli Kız',artist:'Johannes Vermeer',collection:'Klasikler',src:'/art/pearl.webp',thumb:'/art/pearl-thumb.webp',aspect:2187/2560,width:2187,height:2560,source:'https://commons.wikimedia.org/wiki/File:Meisje_met_de_parel.jpg',credit:'Kamu malı · Wikimedia Commons / Mauritshuis'},
 {id:'classic-wave',title:'Kanagawa Açıklarında Büyük Dalga',artist:'Hokusai’den reprodüksiyon',collection:'Klasikler',src:'/art/wave.webp',thumb:'/art/wave-thumb.webp',aspect:2560/1766,width:2560,height:1766,source:'https://commons.wikimedia.org/wiki/File:The_Great_Wave_off_Kanagawa.jpg',credit:'Kamu malı · Wikimedia Commons'},
 {id:'poly-silhouette',title:'Mavi Siluet',artist:'CreativeTrio',collection:'Poly Pizza',src:'/art/poly-silhouette.webp',thumb:'/art/poly-silhouette-thumb.webp',aspect:272/382,width:272,height:382,source:'https://poly.pizza/m/Pi6oReAizt',credit:'CC0 1.0 · Poly Pizza'},
 ...[['terrace','Akşam Terası'],['moon','Ayın Sessizliği'],['citrus','Limonlu Natürmort'],['tide','Kıyının Buluşması']].map(([id,title])=>({id:`home-${id}`,title,collection:'Evden Manzaralar',aspect:1.6,width:960,height:600,src:`/art/home-${id}.webp`,thumb:`/art/home-${id}-thumb.webp`,credit:'Bizim Kedimiz için özgün çizim'}))
]
export const CATEGORIES=[['furniture','🛋️','Mobilya'],['plants','🌿','Bitkiler'],['lights','💡','Aydınlatma'],['textiles','🧶','Halı & Tekstil'],['decor','🏺','Dekor'],['art','🖼️','Tablolar'],['fixtures','🪟','Oda Donanımı']]
// Dimensions are in room units. Wall pieces use w × h, floor pieces use w × d.
export const PRODUCTS=[
 ['sofa','Keten Kanepe','furniture',3,1.6,1.4,true],['chair','Okuma Koltuğu','furniture',1.6,1.6,1.6,true],['bed','Çift Kişilik Yatak','furniture',3.2,1.7,4.4,true],['table','Yuvarlak Sehpa','furniture',1.5,.8,1.2,true],['dining','Yemek Masası','furniture',2.3,1,1.8,true],['shelf','Kitaplık','furniture',1.3,2.8,1.1,true],['nightstand','Komodin','furniture',.8,1,.75,true],['desk','Çalışma Masası','furniture',2,1.1,1,true],['piano','Piyano','furniture',2.2,1.8,1,true],
 ['plant','Yapraklı Saksı','plants',.7,1.5,.7,true],['palm','Salon Palmiyesi','plants',1.1,2.7,1.1,true],['cactus','Kaktüs','plants',.5,1,.5,true],['flowers','Seramik Çiçeklik','decor',.65,.9,.65,true],['catHouse','Ahşap Kedi Evi','decor',1.2,1.2,1.2,true],['clock','Duvar Saati','decor',1,.95,.15,false,'wall'],
 ['lamp','Lambader','lights',.65,2.5,.65,true],['tableLamp','Masa Lambası','lights',.6,.8,.6,false],['stringLights','Sıcak Peri Işıkları','lights',3.2,.55,.1,false,'wall'],['rug','Dokuma Halı','textiles',4,.05,3,false],['cushion','Yumuşak Kedi Yatağı','textiles',1.2,.25,1,false],
 ['bench','Ahşap Dinlenme Bankı','furniture',2.2,.8,1.1,true],['pouf','Kadife Puf','furniture',.95,.65,.95,true],['tv','Retro Televizyon Ünitesi','furniture',2.2,1.9,.7,true],['basket','Örgü Oyuncak Sepeti','decor',.9,.45,.9,true],['scratchingPost','Kedi Tırmalama Ağacı','decor',.9,1.8,.9,true],['starLamp','Yıldız Gece Lambası','lights',.9,1.3,.9,true],
 ['painting','Çerçeveli Tablo','art',2.4,1.5,.12,false,'wall'],['window','Perdeli Pencere','fixtures',2.6,2.7,.25,false,'wall'],['counter','Mutfak Tezgâhı','fixtures',3,1.8,1.3,true],['cabinet','Asma Dolap','fixtures',2.7,1,.55,false,'wall'],['fridge','Buzdolabı','fixtures',1.4,2.8,1.3,true],['vanity','Lavabolu Dolap','fixtures',2,1.8,1,true],['bath','Küvet','fixtures',2.5,1.1,1.5,true],['mirror','Duvar Aynası','fixtures',1.5,1.5,.1,false,'wall'],['food','Mama Kabı','fixtures',.8,.3,.8,false],['water','Su Kabı','fixtures',.8,.3,.8,false],['litter','Kum Kabı','fixtures',1.4,.45,1,false],
 ['sideboard','Kemerli Konsol','furniture',2.3,1.2,.75,true],['recordPlayer','Plak Çalar','decor',.98,.48,.83,true],
 ['dresser','Üç Çekmeceli Şifonyer','furniture',1.65,1.48,.92,true],['bedThrow','Katlı Yün Battaniye','textiles',1.25,.25,.8,false],
 ['kitchenIsland','Hazırlık Adası','fixtures',2,1.75,1.15,true],['spiceRack','Baharat Rafı','decor',1.65,.78,.28,false,'wall'],
 ['linenTower','Havlu Dolabı','furniture',1.12,2.42,.78,true],['towelRail','Havlu Askısı','decor',1.42,.85,.2,false,'wall']
].map(([id,title,category,w,h,d,solid,mount='floor'])=>({id,title,category,w,h,d,solid,mount}))
// Dimensions match the bounds of the imported models in both house renderers.
const POLY_PIZZA_PRODUCTS=[
 ['rockingChair','Ahşap Sallanan Koltuk','home','seating','furniture',1.03,1.43,1.33,'#b58563'],
 ['radioStand','Radyo Sehpası','home','tables','furniture',1.34,1.34,.58,'#a77e62'],
 ['artEasel','Ressamın Şövalesi','home','art','decor',1.10,2.62,1.55,'#b08864'],
 ['corkboard','Not Panosu','home','decor','decor',1.55,1.07,.07,'#a47a57','wall'],
 ['singleBed','Tek Kişilik Yatak','sleep','seating','furniture',1.8,1.17,3.45,'#ab829d'],
 ['wardrobe','Çift Kapılı Gardırop','sleep','storage','furniture',1.53,2.9,.86,'#b69a81'],
 ['alarmStand','Saatli Komodin','sleep','storage','furniture',.9,1.44,.78,'#9eaf9b'],
 ['wallShelf','Ahşap Duvar Rafı','sleep','storage','decor',1.45,.37,.5,'#b58e65','wall'],
 ['kitchenBar','Kahvaltı Barı','feed','tables','fixtures',1.76,1.7,.86,'#91a58b'],
 ['barStool','Minderli Bar Taburesi','feed','seating','furniture',.71,1.16,.62,'#bf8c7f'],
 ['coffeeStation','Kahve Köşesi','feed','storage','fixtures',.97,1.96,.78,'#a0aca0'],
 ['breakfastStation','Çay ve Tost Köşesi','feed','storage','fixtures',1.55,1.82,.76,'#b79872'],
 ['washer','Çamaşır Makinesi','bath','storage','fixtures',1.24,1.41,1.27,'#b3cbd0'],
 ['roundShower','Kavisli Duşakabin','bath','storage','fixtures',1.55,3.02,1.55,'#c8d9d2'],
 ['towelShelf','Katlı Havlu Rafı','bath','storage','textiles',1.45,.69,.53,'#a88ca2','wall'],
 ['bathOrganizer','Açık Banyo Rafı','bath','storage','furniture',1.24,1.87,.49,'#a5b4a4']
].map(([id,title,room,group,category,w,h,d,color,mount='floor'])=>({id,title,room,group,category,w,h,d,color,mount,solid:mount==='floor',model:`polypizza/${id}`,sprite:`/catalog-sprites/${id}.webp`}))
PRODUCTS.push(...POLY_PIZZA_PRODUCTS)
for(const i of SHOP_ITEMS.filter(i=>i.product)){const base=PRODUCTS.find(p=>p.id===i.base);PRODUCTS.push({...base,id:i.id,title:i.title,base:i.base,color:i.color})}
export const WALL_SIDES={back:{axis:'z',at:-5.72,label:'Arka duvar'},left:{axis:'x',at:-5.72,label:'Sol duvar'},front:{axis:'z',at:5.72,label:'Ön duvar'},right:{axis:'x',at:5.72,label:'Sağ duvar'}}
export const wallAlong=(wall,point)=>point[WALL_SIDES[wall].axis==='x'?'z':'x']
export function wallPointAt(wall,along,y){
 const {axis,at}=WALL_SIDES[wall]
 return {wall,x:axis==='x'?at:along,z:axis==='z'?at:along,y,rotation:0}
}
export const COLORS=['#b2d970','#ed9ba4','#f5dbb8','#a9c8db','#b79bc9','#edc76c','#c69569','#76523e','#f0eadc','#7d9d92','#cb7c6e','#343c4c']
export const MAX_ITEMS=32
export const productById=id=>PRODUCTS.find(p=>p.id===id)
export const artworkById=id=>ARTWORKS.find(a=>a.id===id)
export function productColor(id){return productById(id)?.color||{window:'#a8bf88',counter:'#b5bc93',cabinet:'#b5bc93',sofa:'#cb7c6e',chair:'#7d9d92',plant:'#7d9d92',palm:'#7d9d92',cactus:'#8ba47c',lamp:'#dfc28e',tableLamp:'#dfc28e',starLamp:'#dfc28e',stringLights:'#edc76c',painting:'#b78259',rug:'#e3d5b8',cushion:'#cb7c6e',water:'#a9c8db',food:'#c69569',bed:'#bd8e89',sideboard:'#ac8062',recordPlayer:'#895b65',dresser:'#c39d85',bedThrow:'#ac90a5',kitchenIsland:'#849880',spiceRack:'#a47652',linenTower:'#799d99',towelRail:'#7faaa6'}[id]||'#bc9a75'}
export function item(product,x,z,extra={}){const p=productById(product);return {product,x,z,y:p?.mount==='wall'?3:0,rotation:0,color:productColor(product),scale:1,art:'prince-home',wall:p?.mount==='wall'?'back':'floor',...extra}}
export function defaultRoomLayout(room){
 const list=[item('painting',-3.3,-5.72,{y:3.35,art:`prince-${room}`,color:'#c69569'}),item('window',-5.72,-3.5,{y:2.7,wall:'left'}),item('stringLights',-5.72,2.8,{y:4,wall:'left'}),item('plant',4.8,-2.6),item('rug',0,-.7,{color:'#b2d970'})]
 if(room==='home')list.push(item('sofa',-3.3,-4.5,{color:'#cb7c6e'}),item('table',-3.2,-2.5,{color:'#c69569'}),item('chair',3.5,3.5,{rotation:180,color:'#7d9d92'}),item('shelf',-5,3,{color:'#c69569'}),item('lamp',-1,-3,{color:'#edc76c'}))
 if(room==='home')list.push(item('palm',-4.8,-2.4,{color:'#7d9d92'}),item('cushion',2.3,0,{color:'#cb7c6e'}),item('food',4.6,.8,{color:'#c69569'}),item('water',4.6,1.9,{color:'#a9c8db'}),item('flowers',-3,3,{color:'#c69569'}),item('basket',-1.7,3,{color:'#c69569'}))
 if(room==='sleep')list.push(item('bed',-2.7,-3.1,{color:'#ed9ba4'}),item('nightstand',-.5,-4.9,{color:'#c69569'}),item('lamp',.4,-4.9,{color:'#edc76c'}))
 if(room==='feed')list.push(item('counter',-3.8,-5.1),item('cabinet',-3.8,-5.72,{y:3.1}),item('fridge',3.9,-5.1,{color:'#f0eadc'}),item('food',-2.8,-3.5,{color:'#c69569'}),item('water',-4,-3.5,{color:'#a9c8db'}))
 if(room==='bath')list.push(item('vanity',-3.8,-5,{color:'#a9c8db'}),item('mirror',-3.8,-5.72,{y:2.7}),item('bath',3.6,-4.2,{color:'#f0eadc'}),item('litter',-3.5,-3,{color:'#7d9d92'}))
 // Leave a clear center in functional rooms instead of placing a carpet under bowls.
 if(room==='feed'){list[0].x=1.2;list[0].y=3.55}if(room==='bath'){list[0].x=2;list[0].y=3.3}
 const filtered=['feed','bath'].includes(room)?list.filter(i=>i.product!=='rug'):list
 return accommodateDoors(Object.fromEntries(filtered.map((value,index)=>[String(index),value])),room)
}
export function defaultLook(room,interior={},pet={}){return {wallpaper:'panels',wall:{linen:'#f6efdb',sage:'#e1edc9',ink:'#c4d5e5'}[interior.palette||({garden:'sage',night:'ink'}[pet.roomStyle]||'linen')],floor:interior.floor||(['feed','bath'].includes(room)?'stone':'oak'),floorColor:interior.floor==='walnut'?'#76523e':room==='bath'?'#a9c8db':room==='feed'?'#e6d6b9':'#c69569',background:'#e8cbb0'}}
export function resolveLayout(room,saved,interior,pet){return {items:saved?.revision?accommodateDoors(Object.fromEntries(Object.entries(saved.items||{}).map(([id,v])=>[id,Object.hasOwn(WALL_SIDES,v.wall)?{...v,...wallPointAt(v.wall,wallAlong(v.wall,v),v.y)}:v])),room):defaultRoomLayout(room),look:saved?.look||defaultLook(room,interior,pet),revision:saved?.revision||0}}
export function dimensions(value){const p=productById(value.product);if(p?.id!=='painting')return p;const art=artworkById(value.art)||ARTWORKS[0],h=art.aspect<1?2.2:1.5;return {...p,h,w:h*art.aspect}}
export function bounds(value){const p=dimensions(value),swap=value.rotation%180!==0;return {w:(swap?p.d:p.w)*value.scale,d:(swap?p.w:p.d)*value.scale,h:p.h*value.scale}}
const overlap=(a,b,padding=0)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+padding&&Math.abs(a.z-b.z)<(a.d+b.d)/2+padding
function doorPlacementIssue(value,room,zones){
 const p=dimensions(value),b=bounds(value)
 const portals=ROOM_PORTALS[room]||[]
 if(p.mount==='wall'){
  if(!Object.hasOwn(WALL_SIDES,value.wall))return 'Bir duvar seç.'
  const along=wallAlong(value.wall,value)
  if(value.y-b.h/2<4.2&&portals.some(portal=>portal.side===value.wall&&
    Math.abs(along-wallAlong(value.wall,portal.exit))<p.w*value.scale/2+1.28))return 'Kapı açıklığı boş kalmalı.'
 }else if(p.solid||['food','water','litter'].includes(p.id)){
  zones=zones||portals.map(({approach,side})=>['left','right'].includes(side)?
   {...approach,w:1.6,d:3}:{...approach,w:3,d:1.6})
  if(zones.some(zone=>overlap({...value,...b},zone)))return 'Kapıya giden yolu açık bırak.'
 }
 return ''
}
export function placementIssue(value,all,room,id){
 const p=dimensions(value);if(!p)return 'Bilinmeyen eşya.'
 const b=bounds(value)
 if(p.mount==='wall'){
  if(!Object.hasOwn(WALL_SIDES,value.wall))return 'Bir duvar seç.'
  const surface=WALL_SIDES[value.wall],along=wallAlong(value.wall,value),width=p.w*value.scale,height=p.h*value.scale
  if(Math.abs(value[surface.axis]-surface.at)>.02||Math.abs(along)+width/2>5.8||value.y-height/2<.45||value.y+height/2>4.35)return 'Eşyayı duvarın içinde tut.'
  const doorIssue=doorPlacementIssue(value,room)
  if(doorIssue)return doorIssue
  for(const [key,other] of Object.entries(all)){const op=dimensions(other);if(key===id||op?.mount!=='wall'||other.wall!==value.wall)continue;const oa=wallAlong(other.wall,other);if(Math.abs(along-oa)<(width+op.w*other.scale)/2+.04&&Math.abs(value.y-other.y)<(height+op.h*other.scale)/2+.04)return 'Burada başka bir duvar eşyası var.'}
  for(const other of Object.values(all)){const op=productById(other.product);if(!op?.solid||other.wall!=='floor')continue;const ob=bounds(other),near=Math.abs(other[surface.axis]-surface.at)<(surface.axis==='z'?ob.d:ob.w)/2+.28,oa=wallAlong(value.wall,other),ow=surface.axis==='z'?ob.w:ob.d;if(near&&Math.abs(along-oa)<(width+ow)/2&&value.y-height/2<other.y+ob.h+.02)return 'Bu duvarın önünde yüksek bir eşya var.'}
  return ''
 }
 if(value.wall!=='floor'||Math.abs(value.x)+b.w/2>5.8||Math.abs(value.z)+b.d/2>5.8)return 'Eşyayı zeminin içinde tut.'
 const doorIssue=doorPlacementIssue(value,room)
 if(doorIssue)return doorIssue
 if(p.solid)for(const other of Object.values(all)){const op=dimensions(other);if(op?.mount!=='wall'||!Object.hasOwn(WALL_SIDES,other.wall))continue;const {axis,at}=WALL_SIDES[other.wall],near=Math.abs(value[axis]-at)<(axis==='z'?b.d:b.w)/2+.28,along=wallAlong(other.wall,value),oa=wallAlong(other.wall,other),w=axis==='z'?b.w:b.d;if(near&&Math.abs(along-oa)<(w+op.w*other.scale)/2&&value.y+b.h>other.y-op.h*other.scale/2-.02)return 'Duvar eşyasının önünü açık bırak.'}
 if(p.solid||['food','water','litter'].includes(p.id))for(const [key,other] of Object.entries(all)){const op=productById(other.product);if(key===id||!(op?.solid||p.solid&&['food','water','litter'].includes(op?.id)))continue;if(overlap({...value,...b},{...other,...bounds(other)},.05))return 'Burada başka bir eşya var.'}
 return ''
}
// Use the same checks when adding and saving, including the cat and door routes.
export function layoutIssue(items,room,cat){
 for(const [id,value] of Object.entries(items)){const problem=placementIssue(value,items,room,id);if(problem)return `${productById(value.product)?.title||'Eşya'}: ${problem}`}
 if(cat)for(const value of Object.values(items)){const b=bounds(value);if(productById(value.product)?.solid&&Math.abs(value.x-cat.x)<b.w/2+.4&&Math.abs(value.z-cat.z)<b.d/2+.4)return 'Kedinin bulunduğu alanı boş bırak.'}
 return ''
}
export function doorAccessIssue(items,room,cat={x:0,z:2.4}){
 cat=cat||{x:0,z:2.4}
 for(const {approach} of ROOM_PORTALS[room]||[]){
  const path=findWalkPath(cat,approach,items)
  if(!path.length||Math.hypot(path.at(-1).x-approach.x,path.at(-1).z-approach.z)>.01)return 'Kapılara ulaşmak için odada geçiş alanı bırak.'
 }
 return ''
}

// Resolve old snapshots locally. Keep IDs and all other fields, and search the
// closest valid position first. If a doorway is isolated, reserve a route to
// the room's centre and retry with only the furnishings along that route moved.
export function accommodateDoors(items,room){
 const entries=Object.entries(items)
 if(!entries.some(([,v])=>doorPlacementIssue(v,room))&&!doorAccessIssue(items,room))return items
 function relocate(zones){
  const adjusted={},moving=[]
  for(const [id,value] of entries){
   if(doorPlacementIssue(value,room)||zones&&doorPlacementIssue(value,room,zones))moving.push([id,value])
   else adjusted[id]=value
  }
  for(const [id,value] of moving){
   const p=dimensions(value)
   const points=[]
   if(p.mount==='wall'){
    for(const wall of new Set([value.wall,'left','back','front','right'].filter(wall=>Object.hasOwn(WALL_SIDES,wall))))for(let along=-5.5;along<=5.5;along+=.25){
     for(const y of new Set([value.y,2.5,3.25,3.75]))points.push(wallPointAt(wall,along,y))
    }
   }else{
    for(let x=-5.5;x<=5.5;x+=.25)for(let z=-5.5;z<=5.5;z+=.25){
     for(const rotation of [value.rotation,(value.rotation+90)%360])points.push({x,z,rotation})
    }
   }
   const distance=point=>Math.hypot(point.x-value.x,point.z-value.z,(point.y??value.y)-value.y)
   points.sort((a,b)=>distance(a)-distance(b))
   let placed
   for(const scale of new Set([value.scale,Math.min(value.scale,.75),.5])){
    for(const point of points){
     const candidate={...value,...point,scale}
     if(placementIssue(candidate,adjusted,room,id)||zones&&doorPlacementIssue(candidate,room,zones))continue
     placed=candidate
     break
    }
    if(placed)break
   }
   if(!placed)return null
   adjusted[id]=placed
  }
  return doorAccessIssue(adjusted,room)?null:adjusted
 }
 const zones=[]
 const hub={x:0,z:2.4}
 for(const {approach} of ROOM_PORTALS[room]||[]){
  for(const [a,b] of [[approach,{x:approach.x,z:hub.z}],[{x:approach.x,z:hub.z},hub]]){
   zones.push({x:(a.x+b.x)/2,z:(a.z+b.z)/2,w:Math.abs(a.x-b.x)+1.1,d:Math.abs(a.z-b.z)+1.1})
  }
 }
 return relocate()||relocate(zones)||items
}
export function newPlacement(product,all,room,art,template={},constraints={}){
 if(constraints.cat===null)constraints={...constraints,cat:{x:0,z:2.4}}
 const id=Array.from({length:MAX_ITEMS},(_,i)=>String(i)).find(i=>!all[i]);if(id===undefined)throw new Error('Bu odada en fazla 32 eşya bulunabilir. Odadakiler bölümünden bir eşyayı kaldır.')
 const original=item(product,0,0,{...(art?{art}:{}),color:productColor(product),...template}),p=dimensions(original)
 if(!p)throw new Error('Bu eşya katalogda bulunamadı.')
 const accept=candidate=>{if(placementIssue(candidate,all,room,id))return false;const items={...all,[id]:candidate};if(layoutIssue(items,room,constraints.cat))return false;return !constraints.checkDoors||!doorAccessIssue(items,room,constraints.cat)}
 // Start at normal size; offer a smaller footprint only when no normal slot fits.
 const scales=template.scale?[template.scale]:[1,.75,.5]
 for(const scale of scales){const base={...original,scale};if(p.mount==='wall'){
  const h=p.h*scale;for(const wall of (constraints.wall?[constraints.wall]:Object.keys(WALL_SIDES)))for(const y of [Math.min(4.2,4.34-h/2),3.3,2.5,1.7])for(let along=-5.25;along<=5.25;along+=.25){const candidate={...base,...wallPointAt(wall,along,y)};if(accept(candidate))return {id,value:candidate}}
 }else{
  const points=[];for(let z=-5.25;z<=5.25;z+=.5)for(let x=-5.25;x<=5.25;x+=.5)points.push({x,z});points.sort((a,b)=>Math.hypot(a.x,a.z-1)-Math.hypot(b.x,b.z-1));
  for(const rotation of [original.rotation,(original.rotation+90)%360])for(const point of points){const candidate={...base,...point,rotation};if(accept(candidate))return {id,value:candidate}}
 }}
 throw new Error('Bu eşya için açık bir alan yok. Odadakiler bölümünden bir eşyayı taşı veya kaldır.')
}
// A small walk grid prevents the cat from walking through user-placed furniture.
export function findWalkPath(start,target,items,options={}){
 if(!target||![target.x,target.z].every(Number.isFinite)||Math.abs(target.x)>5.8||Math.abs(target.z)>5.8)return []
 const padding=options.padding??.32
 const objects=Object.values(items).filter(item=>(!options.exact||item.wall==='floor')&&(productById(item.product)?.solid||options.fixtures&&['food','water','litter'].includes(item.product))).map(item=>({...item,...bounds(item)}))
 if(options.exact)return exactWalkPath(start,target,objects,padding)
 const size=25,step=.45,offset=5.4
 const cell=p=>[Math.max(0,Math.min(size-1,Math.round((p.x+offset)/step))),Math.max(0,Math.min(size-1,Math.round((p.z+offset)/step)))]
 const world=([x,z])=>({x:x*step-offset,z:z*step-offset})
 const free=([x,z])=>{if(x<0||z<0||x>=size||z>=size)return false;const p=world([x,z]);return !objects.some(i=>Math.abs(p.x-i.x)<i.w/2+padding&&Math.abs(p.z-i.z)<i.d/2+padding)}
 const source=cell(start),desired=cell(target),queue=[source],came=new Map([[source.join(),null]]);let best=source,bestDistance=Infinity
 for(let n=0;n<queue.length;n++){const current=queue[n],distance=Math.hypot(current[0]-desired[0],current[1]-desired[1]);if(distance<bestDistance){best=current;bestDistance=distance}if(distance===0)break
 for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const next=[current[0]+dx,current[1]+dz],key=next.join();if(came.has(key)||!free(next)||(dx&&dz&&(!free([current[0]+dx,current[1]])||!free([current[0],current[1]+dz]))))continue;came.set(key,current);queue.push(next)}}
 const path=[];for(let c=best;c&&c.join()!==source.join();c=came.get(c.join()))path.unshift(world(c));if(bestDistance<1&&free(desired))path.push({x:target.x,z:target.z});return path
}

// The player has a larger footprint. Test the full segment against expanded
// rectangles to keep rounded grid corners and the exact tap collision-free.
function segmentClear(from,to,objects,padding){
 return !objects.some(object=>{
  let near=0,far=1
  for(const [axis,size] of [['x','w'],['z','d']]){
   const delta=to[axis]-from[axis],extent=object[size]/2+padding
   const min=object[axis]-extent,max=object[axis]+extent
   if(Math.abs(delta)<.00001){if(from[axis]<min||from[axis]>max)return false;continue}
   const a=(min-from[axis])/delta,b=(max-from[axis])/delta
   near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b))
   if(near>far)return false
  }
  return near<=far
 })
}

function exactWalkPath(start,target,objects,padding){
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
 const clear=(a,b)=>segmentClear(a,b,objects,padding)
 if(Math.abs(target.x)>5.5||Math.abs(target.z)>5.5||!clear(target,target)||!clear(start,start))return []
 if(clear(start,target))return [target]
 const step=.45,offset=5.4,size=25,point=(x,z)=>({x:x*step-offset,z:z*step-offset})
 const seedX=Math.round((start.x+offset)/step),seedZ=Math.round((start.z+offset)/step)
 const queue=[],parents=new Map(),neighbors=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]
 function add(x,z,from,parent){
  const key=z*size+x,position=point(x,z)
  if(x<0||z<0||x>=size||z>=size||parents.has(key)||!clear(from,position))return
  parents.set(key,parent);queue.push({x,z,key,position})
 }
 for(let z=seedZ-1;z<=seedZ+1;z++)for(let x=seedX-1;x<=seedX+1;x++)add(x,z,start,null)
 for(let i=0;i<queue.length;i++){
  const current=queue[i]
  if(distance(current.position,target)<step*2&&clear(current.position,target)){
   const raw=[target]
   for(let key=current.key;key!==null;key=parents.get(key))raw.unshift(point(key%size,Math.floor(key/size)))
   const result=[]
   let from=start
   for(let corner=0;corner<raw.length;corner++){
    if(corner+1<raw.length&&clear(from,raw[corner+1]))continue
    from=raw[corner];result.push(from)
   }
   return result
  }
  for(const [dx,dz] of neighbors)add(current.x+dx,current.z+dz,current.position,current.key)
 }
 return []
}
