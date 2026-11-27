import {project,rotatePoint} from './isometric.js'
import {dimensions,productById,bounds} from './roomCatalog.js'
export const INK='#49382b',WOOD='#b78259',CREAM='#f6ecd7'
export function shade(hex,amount){const n=parseInt(hex.replace('#',''),16);return '#'+[16,8,0].map(shift=>Math.max(0,Math.min(255,((n>>shift)&255)+amount)).toString(16).padStart(2,'0')).join('')}
export function roundPath(ctx,x,y,w,h,r=.1){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath()}

function softCatalogColor(hex){
 const rgb=[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16))
 const high=Math.max(...rgb),range=high-Math.min(...rgb)
 if(range<high*.25||range===0)return rgb
 const value=Math.min(high,255*.82),saturation=Math.min(range/high,.42)
 return rgb.map(channel=>value*(1-saturation*(high-channel)/range))
}

// Four quarter turns across the top row, with their editable material masks below.
function drawCatalogSprite(ctx,image,value,meta,view){
 if(!image?.complete||!image.naturalWidth)return
 const tile=image.naturalHeight/2
 const angle={back:0,left:90,front:180,right:270}[value.wall]??value.rotation??0
 let sx=tile*angle/90,source=image
 if(value.color&&value.color!==meta.color){
  const canvas=document.createElement('canvas')
  canvas.width=tile;canvas.height=tile*2
  const paint=canvas.getContext('2d',{willReadFrequently:true})
  paint.drawImage(image,sx,0,tile,tile*2,0,0,tile,tile*2)
  const colors=paint.getImageData(0,0,tile,tile),mask=paint.getImageData(0,tile,tile,tile).data
  const tint=softCatalogColor(value.color).map((channel,i)=>channel/parseInt(meta.color.slice(1+i*2,3+i*2),16))
  for(let pixel=0;pixel<mask.length;pixel+=4){
   const strength=mask[pixel]*mask[pixel+3]/65025
   for(let channel=0;channel<3;channel++)colors.data[pixel+channel]*=1+(tint[channel]-1)*strength
  }
  paint.putImageData(colors,0,0)
  source=canvas;sx=0
 }
 const anchor=project(value,view),scale=view.scale*(value.scale||1)/35
 ctx.drawImage(source,sx,0,tile,tile,anchor.x-tile/2*scale,anchor.y-156*scale,tile*scale,tile*scale)
}

export function assetDescriptor(id,value,room){const p=dimensions(value);return {...p,id,assetId:value.product,roomId:room,position:{x:value.x,y:value.y,z:value.z},footprint:bounds(value),rotation:value.rotation,surface:value.wall,renderAnchor:value.wall==='floor'?'floor-center':'wall-center',collision:productById(value.product).solid,interaction:['food','water','litter'].includes(value.product)?value.product:['lamp','tableLamp','starLamp','stringLights','moonLamp'].includes(value.product)?'light':value.product==='painting'?'art':null}}
export function drawIllustratedAsset(ctx,value,view,images={}){
 value={...value,product:productById(value.product)?.base||value.product}
 const inkScale=Math.max(2.3,Math.min(4,view.scale/15));const meta=dimensions(value),c=value.color||'#7d9d92',r=value.rotation||0,scale=value.scale||1
 if(meta.sprite){drawCatalogSprite(ctx,images.catalog?.(meta.sprite),value,meta,view);return}
 const p=(x,y,z)=>{const t=rotatePoint(x*scale,z*scale,r);return project({x:value.x+t.x,y:value.y+y*scale,z:value.z+t.z},view)}
 const path=(pts,fill,stroke=INK,width=1.2)=>{ctx.beginPath();pts.forEach((v,i)=>{const a=p(...v);i?ctx.lineTo(a.x,a.y):ctx.moveTo(a.x,a.y)});ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width*inkScale;ctx.stroke()}}
 const line=(pts,color=INK,width=1,alpha=1)=>{ctx.save();ctx.globalAlpha*=alpha;ctx.beginPath();pts.forEach((v,i)=>{const a=p(...v);i?ctx.lineTo(a.x,a.y):ctx.moveTo(a.x,a.y)});ctx.strokeStyle=color;ctx.lineWidth=width*inkScale;ctx.stroke();ctx.restore()}
 const ellipse=(x,y,z,rx,rz,fill,stroke=INK)=>{const pts=Array.from({length:40},(_,i)=>[x+Math.cos(i*Math.PI/20)*rx,y,z+Math.sin(i*Math.PI/20)*rz]);path(pts,fill,stroke)}
 const box=(x,y,z,w,h,d,color=c)=>{const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y0=y,y1=y+h;const faces=[{normal:rotatePoint(1,0,r),v:[[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]]},{normal:rotatePoint(-1,0,r),v:[[x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1]]},{normal:rotatePoint(0,1,r),v:[[x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1]]},{normal:rotatePoint(0,-1,r),v:[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]]}];for(const face of faces)if(face.normal.x+face.normal.z>.2)path(face.v,shade(color,face.normal.x>0?-25:-8));path([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],shade(color,16))}
 // Rounded isometric upholstery: curved corners on the top and visible side faces.
 const curved=(pts,fill)=>{const pixels=pts.map(v=>p(...v)),radius=.14;ctx.beginPath();for(let i=0;i<pixels.length;i++){const prev=pixels[(i+pixels.length-1)%pixels.length],v=pixels[i],next=pixels[(i+1)%pixels.length],a={x:v.x+(prev.x-v.x)*radius,y:v.y+(prev.y-v.y)*radius},b={x:v.x+(next.x-v.x)*radius,y:v.y+(next.y-v.y)*radius};if(i===0)ctx.moveTo(a.x,a.y);else ctx.lineTo(a.x,a.y);ctx.quadraticCurveTo(v.x,v.y,b.x,b.y)}ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.25*inkScale;ctx.stroke()}
 const soft=(x,y,z,w,h,d,color=c)=>{const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2;for(const face of [{normal:rotatePoint(1,0,r),pts:[[x1,y,z0],[x1,y,z1],[x1,y+h,z1],[x1,y+h,z0]]},{normal:rotatePoint(-1,0,r),pts:[[x0,y,z1],[x0,y,z0],[x0,y+h,z0],[x0,y+h,z1]]},{normal:rotatePoint(0,1,r),pts:[[x1,y,z1],[x0,y,z1],[x0,y+h,z1],[x1,y+h,z1]]},{normal:rotatePoint(0,-1,r),pts:[[x0,y,z0],[x1,y,z0],[x1,y+h,z0],[x0,y+h,z0]]}])if(face.normal.x+face.normal.z>.2)curved(face.pts,shade(color,face.normal.x>0?-17:-4));curved([[x0,y+h,z0],[x1,y+h,z0],[x1,y+h,z1],[x0,y+h,z1]],shade(color,16));line([[x0+.1,y+.1,z1+.01],[x1-.1,y+.1,z1+.01]],shade(color,-23),.65,.65)}
 const legs=(w,d,h=.3)=>{for(const x of [-w/2+.18,w/2-.18])for(const z of [-d/2+.18,d/2-.18])box(x,0,z,.1,h,.1,'#815b42')}
 const book=(x,y,z,w=.15,h=.42,color='#cb7c6e')=>{box(x,y,z,w,h,.35,color);line([[x-w/2+.03,y+h*.3,z+.18],[x+w/2-.03,y+h*.3,z+.18]],CREAM,.7);line([[x-w/2+.03,y+h*.75,z+.18],[x+w/2-.03,y+h*.75,z+.18]],CREAM,.6)}
 const wall=draw=>{const wp=(u,v)=>value.wall==='left'?project({x:value.x+.14,y:value.y-v*scale,z:value.z-u*scale},view):project({x:value.x+u*scale,y:value.y-v*scale,z:value.z+.14},view);const o=wp(0,0),a=wp(1,0),b=wp(0,1);ctx.save();ctx.transform(a.x-o.x,a.y-o.y,b.x-o.x,b.y-o.y,o.x,o.y);ctx.lineWidth=.075;ctx.strokeStyle=INK;draw();ctx.restore()}
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round'
 switch(value.product){
 case 'sofa':case 'chair':{const w=meta.w,d=meta.d;legs(w,d);soft(0,.27,0,w,.55,d,c);soft(0,.7,-d*.4,w,1,d*.22,c);for(const x of [-w/2+.16,w/2-.16])soft(x,.62,0,.33,.55,d,c);const n=value.product==='sofa'?2:1;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*(w-.6)/n;soft(x,.79,.06,(w-.75)/n,.22,d*.72,shade(c,16));soft(x,1.04,-d*.25,(w-.8)/n,.45,.2,i%2?'#e7c79e':'#f2dcc1');for(let j=0;j<4;j++)line([[x-(w-.8)/n/2+.12+j*.16,1.08,-d*.16],[x-(w-.8)/n/2+.18+j*.16,1.43,-d*.16]],shade(c,-5),.8)}line([[-w/2+.1,.37,d/2+.02],[w/2-.1,.37,d/2+.02]],shade(c,-40),.8);break}
 case 'table':{const w=meta.w,d=meta.d;legs(w,d,.65);ellipse(0,.68,0,w/2,d/2,shade(c,-18));ellipse(0,.79,0,w/2,d/2,shade(c,22));ellipse(0,.8,0,w*.41,d*.4,c,null);box(.15,.81,-.1,.55,.055,.35,'#d8b48c');box(.13,.865,-.1,.52,.04,.33,'#f2e7d1');ellipse(-.22,.82,.16,.16,.13,'#eee3c7');line([[-.25,.83,.16],[-.2,.83,.17]],'#8a6946',.8);break}
 case 'dining':case 'desk':case 'bench':{legs(meta.w,meta.d,meta.h-.14);box(0,meta.h-.14,0,meta.w,.14,meta.d,c);for(let i=0;i<4;i++)line([[-meta.w/2+.1,meta.h+.01,-meta.d/2+.15+i*.22],[meta.w/2-.1,meta.h+.01,-meta.d/2+.15+i*.22]],shade(c,-28),.6,.5);if(value.product==='desk'){box(.62,.14,-.05,.6,.7,.75,WOOD);for(const y of [.36,.65]){line([[.34,y,.34],[.89,y,.34]],INK,.8);ellipse(.62,y+.05,.36,.035,.025,INK)}}break}
 case 'shelf':{box(0,.08,-.45,1.3,2.65,.14,shade(c,-18));for(const x of [-.59,.59])box(x,0,0,.12,2.8,1.1,c);for(const y of [.12,.8,1.49,2.17,2.72]){box(0,y,0,1.3,.09,1.1,c);if(y<2.4){for(let i=0;i<5;i++)book(-.43+i*.18,y+.09,.25,.14,.38+(i%3)*.06,['#8eaa95','#cc8a75','#e3c28d','#9faec0','#c6ac9e'][i]);}}break}
 case 'nightstand':{legs(.8,.75,.16);box(0,.16,0,.8,.79,.75,c);for(const y of [.4,.7]){line([[-.34,y,.386],[.34,y,.386]],shade(c,-40),.75);ellipse(0,y+.1,.4,.045,.025,'#dfbc6b')}box(0,.95,0,.88,.05,.8,shade(c,12));break}
 case 'bed':{legs(3.1,4.3,.23);box(0,.23,0,3.2,.35,4.4,'#aa7955');soft(0,.58,0,3.12,.35,4.25,CREAM);soft(0,.36,-2.09,3.2,1.2,.24,shade(c,-16));soft(0,.94,.5,3.12,.17,3.05,c);for(const x of [-.77,.77])soft(x,.99,-1.45,1.23,.25,.72,'#f5e9d4');path([[-1.58,1.12,.45],[1.58,1.12,.45],[1.58,1.12,1.3],[-1.58,1.12,1.3]],shade(c,22));for(let i=0;i<12;i++)line([[-1.4+i*.25,1.12,.47],[-1.4+i*.25,1.12,1.28]],shade(c,-28),.6,.5);for(let i=0;i<12;i++)line([[-1.42+i*.26,.98,2.18],[-1.42+i*.26,.87,2.3]],CREAM,.7);break}
 case 'plant':case 'palm':case 'cactus':{const h=meta.h;ellipse(0,.07,0,meta.w*.3,meta.d*.3,'#9b6648');box(0,.08,0,meta.w*.48,.34,meta.d*.48,'#c7936d');ellipse(0,.45,0,meta.w*.31,meta.d*.31,'#dfb38a');ellipse(0,.46,0,meta.w*.25,meta.d*.25,'#71583e');if(value.product==='cactus'){const o=p(0,.46,0);ctx.strokeStyle=shade(c,-12);ctx.lineWidth=view.scale*.21*scale;ctx.beginPath();ctx.moveTo(o.x,o.y);const end=p(0,.95,0);ctx.lineTo(end.x,end.y);ctx.stroke();for(const side of [-1,1])line([[0,.65,0],[side*.18,.65,0],[side*.18,.85,0]],c,view.scale*.12*scale)}else for(let i=0;i<9;i++){const a=i*2.4,x=Math.sin(a)*meta.w*(value.product==='palm'?.85:.55),z=Math.cos(a)*meta.d*.5,y=.7+(i%4)*(h-.8)/4;line([[0,.42,0],[x*.35,y, z*.35]],shade(c,-30),1);const center=p(x*.5,y,z*.5),tip=p(x,y+.55,z),base=p(0,.46,0);ctx.beginPath();ctx.moveTo(base.x,base.y);ctx.quadraticCurveTo(center.x-view.scale*.35,center.y-view.scale*.25,tip.x,tip.y);ctx.quadraticCurveTo(center.x+view.scale*.35,center.y+view.scale*.08,base.x,base.y);ctx.fillStyle=i%2?shade(c,-14):shade(c,16);ctx.fill();ctx.lineWidth=1.2*inkScale;ctx.strokeStyle=INK;ctx.stroke();line([[0,.5,0],[x,y+.5,z]],shade(c,-32),.6)}break}
 case 'flowers':ellipse(0,.08,0,.25,.2,shade(c,-20));soft(0,.05,0,.4,.4,.4,c);for(let i=0;i<5;i++){const x=Math.sin(i*3)*.18,z=Math.cos(i*3)*.18,y=.65+(i%2)*.15;line([[x*.3,.4,z*.3],[x,y,z]],'#80916d',1);const point=p(x,y,z);for(let k=0;k<5;k++){ctx.beginPath();ctx.ellipse(point.x+Math.cos(k*1.25)*3,point.y+Math.sin(k*1.25)*3,2.8,2.6,0,0,Math.PI*2);ctx.fillStyle='#d99b9a';ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=.55;ctx.stroke()}ctx.fillStyle='#e6bc6b';ctx.fillRect(point.x-1,point.y-1,2,2)}break
 case 'lamp':case 'tableLamp':{const h=meta.h;ellipse(0,.05,0,.28,.25,'#97795b');line([[0,.06,0],[0,h*.77,0]],INK,2);const a=p(0,h*.75,0);ctx.beginPath();ctx.moveTo(a.x-view.scale*.34,a.y);ctx.lineTo(a.x-view.scale*.21,a.y-view.scale*h*.26);ctx.quadraticCurveTo(a.x,a.y-view.scale*h*.32,a.x+view.scale*.21,a.y-view.scale*h*.26);ctx.lineTo(a.x+view.scale*.34,a.y);ctx.quadraticCurveTo(a.x,a.y+3,a.x-view.scale*.34,a.y);ctx.fillStyle=c;ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.15;ctx.stroke();for(const offset of [-.15,0,.15]){ctx.beginPath();ctx.moveTo(a.x+offset*view.scale,a.y-1);ctx.lineTo(a.x+offset*.55*view.scale,a.y-view.scale*h*.26);ctx.strokeStyle=shade(c,-25);ctx.lineWidth=.65;ctx.stroke()}break}
 case 'starLamp':{ellipse(0,.05,0,.4,.3,WOOD);line([[0,.05,0],[0,.85,0]],INK,1.5);const o=p(0,1,0);ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=(i%2?.18:.43)*view.scale;ctx.lineTo(o.x+Math.cos(a)*r,o.y+Math.sin(a)*r)}ctx.closePath();ctx.fillStyle=c;ctx.fill();ctx.strokeStyle=INK;ctx.lineWidth=1.3;ctx.stroke();break}
 case 'stringLights':wall(()=>{const w=meta.w/2;ctx.beginPath();ctx.moveTo(-w,-.16);ctx.quadraticCurveTo(0,.34,w,-.16);ctx.strokeStyle='#6f5844';ctx.lineWidth=.055;ctx.stroke();for(let i=0;i<9;i++){const u=-w+i*(meta.w/8),y=-.16+(1-Math.pow(Math.abs(u)/w,2))*.5;ctx.beginPath();ctx.moveTo(u,y);ctx.lineTo(u,y+.13);ctx.strokeStyle='#725a44';ctx.lineWidth=.035;ctx.stroke();if(images.lightsOn){ctx.save();ctx.shadowColor=i%3===0?'#f4a7b8':'#ffd88c';ctx.shadowBlur=.22;ctx.fillStyle=i%3===0?'#ef9bad':'#f4c978';ctx.beginPath();ctx.arc(u,y+.18,.095,0,Math.PI*2);ctx.fill();ctx.restore()}else{ctx.fillStyle='#c5a986';ctx.beginPath();ctx.arc(u,y+.18,.075,0,Math.PI*2);ctx.fill()}ctx.strokeStyle=INK;ctx.lineWidth=.025;ctx.stroke()} });break
 case 'rug':case 'cushion':case 'pouf':{const w=meta.w/2,d=meta.d/2;ellipse(0,.03,0,w,d,shade(c,-16));ellipse(0,meta.h,0,w*.96,d*.95,c);ellipse(0,meta.h+.01,0,w*.84,d*.82,shade(c,18));if(value.product==='cushion'){ellipse(0,meta.h+.02,0,w*.65,d*.63,'#eddfc8');for(let i=0;i<9;i++){const a=i*Math.PI*2/9;line([[Math.cos(a)*w*.83,meta.h+.02,Math.sin(a)*d*.83],[Math.cos(a)*w*.68,meta.h+.03,Math.sin(a)*d*.68]],shade(c,-25),.6)}}else{for(let i=-3;i<=3;i++)line([[-w*.5,meta.h+.02,i*d*.19],[w*.5,meta.h+.02,i*d*.19]],shade(c,-27),.65,.5);for(let i=-3;i<=3;i++)line([[i*w*.19,meta.h+.02,-d*.5],[i*w*.19,meta.h+.02,d*.5]],CREAM,.65,.6)}break}
 case 'basket':if(images.active){ellipse(-.7,.07,.3,.19,.18,'#cc8f7e');ellipse(.6,.06,.5,.16,.15,'#90acaa')}ellipse(0,.05,0,.44,.4,shade(c,-20));soft(0,.05,0,.8,.33,.75,c);for(let i=0;i<5;i++)line([[-.4,.12+i*.06,.38],[.4,.12+i*.06,.38]],shade(c,-30),.65);ellipse(-.16,.41,.05,.14,.12,'#cc8f7e');ellipse(.16,.42,-.04,.14,.12,'#90acaa');break
 case 'catHouse':box(0,0,0,1.15,.9,1.1,c);path([[-.65,.9,-.6],[.65,.9,-.6],[0,1.3,-.6]],shade(c,18));path([[-.65,.9,.6],[.65,.9,.6],[0,1.3,.6]],shade(c,10));path([[-.65,.9,.6],[0,1.3,.6],[0,1.3,-.6],[-.65,.9,-.6]],shade(c,-12));box(0,.05,.565,.48,.61,.025,'#66513f');ellipse(0,.04,.7,.32,.2,'#e9d8bc');break
 case 'scratchingPost':box(0,0,0,.9,.13,.9,c);box(0,.13,0,.25,1.45,.25,'#d9c4a0');for(let y=.2;y<1.5;y+=.1)line([[-.13,y,.135],[.13,y,.135]],'#a68c65',.75);soft(0,1.58,0,.82,.15,.82,c);line([[.3,1.65,.2],[.3,1.3,.2]],INK,.7);ellipse(.3,1.28,.2,.1,.08,'#dfad71');break
 case 'food':case 'water':{const water=value.product==='water';ellipse(0,.04,0,.42,.37,shade(c,-25));ellipse(0,.23,0,.4,.35,c);ellipse(0,.25,0,.3,.25,water?(images.waterDue?'#a3b5a8':'#a1c9d0'):'#d9c7a3');if(water)line([[-.15,.26,.04],[.04,.26,.09],[.19,.26,.02]],'#edf6ec',.8);else if(images.food)for(let i=0;i<9;i++)ellipse(Math.sin(i*2.4)*.19,.27,Math.cos(i*2.4)*.15,.055,.045,'#9b6e4d');break}
 case 'litter':box(0,.03,0,1.4,.28,1,c);box(0,.31,0,1.2,.04,.8,'#dbc9a5');for(let i=0;i<20;i++){const x=Math.sin(i*17)*.5,z=Math.cos(i*19)*.32;ellipse(x,.36,z,.016,.013,'#bca780',null)}if(images.litterDue)for(const x of [-.3,.22])ellipse(x,.39,0,.1,.065,'#a48869');break
 case 'counter':case 'vanity':{box(0,0,0,meta.w,1.6,meta.d,c);const n=value.product==='counter'?3:2;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*meta.w/n;path([[x-meta.w/n/2+.04,.13,meta.d/2+.01],[x+meta.w/n/2-.04,.13,meta.d/2+.01],[x+meta.w/n/2-.04,1.5,meta.d/2+.01],[x-meta.w/n/2+.04,1.5,meta.d/2+.01]],shade(c,9));line([[x-.13,1.3,meta.d/2+.025],[x+.13,1.3,meta.d/2+.025]],'#a08057',1.6)}box(0,1.6,0,meta.w+.1,.16,meta.d+.05,'#e9dfc9');ellipse(value.product==='counter'?.5:0,1.77,0,.4,.28,'#b8c3bc');ellipse(value.product==='counter'?.5:0,1.78,0,.31,.2,'#899e99');line([[.2,1.77,-.34],[.2,2.1,-.34],[.2,2.1,-.12]],'#8b9791',2);if(value.product==='counter'){for(const x of [-1,-.45])for(const z of [-.2,.25])ellipse(x,1.78,z,.16,.14,'#665947')}break}
 case 'fridge':box(0,0,0,1.4,2.8,1.3,c);line([[-.68,1.75,.66],[.68,1.75,.66]],shade(c,-35),1);for(const y of [1.2,2.1])line([[-.5,y,.69],[-.5,y+.35,.69]],'#857c68',2);box(.25,2.15,.667,.3,.34,.015,'#d6be83');line([[.16,2.36,.68],[.33,2.36,.68]],INK,.7);break
 case 'bath':{soft(0,.12,0,2.5,.72,1.5,c);ellipse(0,1.03,0,1.24,.74,CREAM);ellipse(0,1.05,0,1.03,.54,'#a8cccb');line([[.92,.95,-.45],[.92,1.32,-.45],[.92,1.32,-.2]],'#8b9a94',2);break}
 case 'tv':box(0,0,0,2.2,.7,.7,WOOD);for(const x of [-.6,.6])box(x,.18,.36,.7,.38,.02,shade(WOOD,-15));box(0,.7,0,.15,.15,.14,INK);box(0,.85,0,1.9,1,.2,'#736c60');box(0,.96,.11,1.66,.78,.02,images.active?'#a9bcb6':'#3f4147');line([[-.65,1.55,.13],[.5,1.12,.13]],'#dde5d2',2,.6);break
 case 'piano':box(0,0,0,2.2,1.55,1,c);box(0,1.55,-.3,2.2,.2,.4,c);box(0,1.05,.55,2,.09,.6,CREAM);for(let i=0;i<15;i++){line([[-.93+i*.13,1.15,.26],[-.93+i*.13,1.15,.83]],INK,.7);if(i%3)box(-.93+i*.13,1.14,.39,.065,.055,.28,INK)}break
 case 'window':wall(()=>{ctx.fillStyle='#c2d9cc';roundPath(ctx,-1.3,-1.35,2.6,2.7,.05);ctx.fill();ctx.stroke();ctx.fillStyle='#abd6d5';ctx.fillRect(-1.12,-1.15,2.24,2.25);ctx.strokeStyle='#f7eedd';ctx.lineWidth=.065;for(const x of [-.4,.4]){ctx.beginPath();ctx.moveTo(x,-1.15);ctx.lineTo(x,1.1);ctx.stroke()}ctx.beginPath();ctx.moveTo(-1.12,0);ctx.lineTo(1.12,0);ctx.stroke();ctx.strokeStyle=INK;ctx.lineWidth=.045;for(const side of [-1,1]){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(side*1.2,-1.2);ctx.lineTo(side*.65,-1.2);ctx.quadraticCurveTo(side*.6,0,side*.85,.6);ctx.lineTo(side*1.2,.65);ctx.closePath();ctx.fill();ctx.stroke();for(let j=0;j<3;j++){ctx.beginPath();ctx.moveTo(side*(.78+j*.12),-1.1);ctx.lineTo(side*(.9+j*.1),.6);ctx.strokeStyle=shade(c,-24);ctx.lineWidth=.025;ctx.stroke()}}if(images.active){ctx.strokeStyle='#f8fcf0';ctx.lineWidth=.055;for(let y=-.8;y<.7;y+=.4){ctx.beginPath();ctx.moveTo(-.9,y);ctx.quadraticCurveTo(0,y-.16,.85,y+.1);ctx.stroke()}}ctx.strokeStyle=INK;ctx.lineWidth=.06;ctx.beginPath();ctx.moveTo(-1.4,-1.4);ctx.lineTo(1.4,-1.4);ctx.stroke();ctx.fillStyle='#d5bc97';ctx.fillRect(-1.42,1.26,2.84,.13);ctx.strokeRect(-1.42,1.26,2.84,.13)});break
 case 'sideboard':case 'dresser':case 'kitchenIsland':case 'linenTower':{
  const {w,h,d}=meta,columns=['sideboard','kitchenIsland'].includes(value.product)?2:1,rows=value.product==='dresser'?3:value.product==='linenTower'?2:1
  legs(w,d,h*.16)
  box(0,h*.14,0,w*.95,h*.81,d*.94,c)
  box(0,h*.94,0,w,h*.06,d,CREAM)
  for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
   const x=((col+.5)/columns-.5)*w*.88,y=h*(.17+row*.74/rows)
   box(x,y,d*.48,w*.83/columns,h*.68/rows,.035,shade(c,14))
   line([[x-w*.075,y+h*.48/rows,d*.51],[x+w*.075,y+h*.48/rows,d*.51]],'#b38647',1.3)
  }
  if(value.product==='kitchenIsland')box(.22*w,h,.04,w*.35,.04,d*.54,WOOD)
  if(value.product==='linenTower')for(let i=0;i<3;i++)box(0,h*(.25+i*.06),d*.51,w*.52,h*.042,.1,'#d9d0b9')
  if(value.product==='sideboard')for(const x of [-w*.22,w*.22])line([[x-w*.1,h*.24,d*.51],[x-w*.1,h*.60,d*.51],[x,h*.77,d*.51],[x+w*.1,h*.60,d*.51],[x+w*.1,h*.24,d*.51]],shade(c,-27),.7)
  break
 }
 case 'recordPlayer':{
  box(0,0,0,meta.w,meta.h*.45,meta.d,c)
  ellipse(-.09,meta.h*.46,0,.29,.29,'#39333e')
  ellipse(-.09,meta.h*.49,0,.095,.095,'#dbad71',null)
  line([[.34,.27,-.24],[.33,.27,.08],[.17,.27,.12]],'#ddd1b9',1.25)
  break
 }
 case 'bedThrow':{
  for(let layer=0;layer<3;layer++){
   soft(0,meta.h*layer/3,0,meta.w,meta.h*.32,meta.d*(1-layer*.08),shade(c,layer*12))
   line([[-meta.w*.43,meta.h*(layer+.5)/3,meta.d*(.51-layer*.04)],[meta.w*.43,meta.h*(layer+.5)/3,meta.d*(.51-layer*.04)]],CREAM,.6)
  }
  break
 }
 case 'spiceRack':case 'towelRail':wall(()=>{
  if(value.product==='spiceRack'){
   ctx.fillStyle=c;ctx.fillRect(-meta.w/2,.18,meta.w,.18);ctx.strokeRect(-meta.w/2,.18,meta.w,.18)
   for(let i=0;i<4;i++){const x=-.63+i*.33;ctx.fillStyle=['#b9834d','#9eac75','#cc8266','#d6b575'][i];ctx.fillRect(x,-.23,.26,.41);ctx.strokeRect(x,-.23,.26,.41);ctx.fillStyle=CREAM;ctx.fillRect(x-.006,-.29,.272,.09)}
  }else{
   ctx.fillStyle='#a38a65';ctx.fillRect(-.7,-.35,1.4,.115)
   ctx.fillStyle=c;ctx.fillRect(-.54,-.26,.95,.66);ctx.strokeRect(-.54,-.26,.95,.66)
   ctx.fillStyle=CREAM;ctx.fillRect(-.51,.22,.89,.081)
  }
 });break
 case 'painting':wall(()=>{ctx.fillStyle=c;roundPath(ctx,-meta.w/2,-meta.h/2,meta.w,meta.h,.035);ctx.fill();ctx.stroke();ctx.fillStyle=CREAM;ctx.fillRect(-meta.w/2+.09,-meta.h/2+.09,meta.w-.18,meta.h-.18);const image=images.art?.(value.art);if(image){const aw=meta.w-.28,ah=meta.h-.28,ratio=image.width/image.height,w=Math.min(aw,ah*ratio),h=w/ratio;ctx.drawImage(image,-w/2,-h/2,w,h)}});break
 case 'clock':wall(()=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(0,0,.48,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle=CREAM;ctx.beginPath();ctx.arc(0,0,.4,0,Math.PI*2);ctx.fill();ctx.strokeStyle=INK;for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(Math.sin(a)*.32,Math.cos(a)*.32);ctx.lineTo(Math.sin(a)*.36,Math.cos(a)*.36);ctx.stroke()}ctx.beginPath();ctx.moveTo(0,-.27);ctx.lineTo(0,0);ctx.lineTo(.22,.12);ctx.stroke()});break
 case 'mirror':wall(()=>{ctx.fillStyle=c;roundPath(ctx,-.75,-.75,1.5,1.5,.22);ctx.fill();ctx.stroke();ctx.fillStyle='#b9d0cb';roundPath(ctx,-.62,-.62,1.24,1.24,.18);ctx.fill();ctx.stroke();ctx.strokeStyle='#f3f3dd';ctx.lineWidth=.08;ctx.beginPath();ctx.moveTo(-.4,-.1);ctx.lineTo(.12,-.5);ctx.moveTo(-.3,.2);ctx.lineTo(.35,-.3);ctx.stroke()});break
 case 'cabinet':wall(()=>{ctx.fillStyle=c;roundPath(ctx,-1.35,-.5,2.7,1,.025);ctx.fill();ctx.stroke();for(const x of [-.45,.45]){ctx.beginPath();ctx.moveTo(x,-.47);ctx.lineTo(x,.47);ctx.stroke()}ctx.lineWidth=.06;for(const x of [-.9,0,.9]){ctx.beginPath();ctx.moveTo(x-.1,.28);ctx.lineTo(x+.1,.28);ctx.stroke()}});break
 }
 ctx.restore()
}
