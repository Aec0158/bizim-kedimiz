import * as T from 'three'
import {artworkById,dimensions,productById} from './roomCatalog.js'
export function createRoomItem(value,ctx){
 value={...value,product:productById(value.product)?.base||value.product}
 const {box,ball,shape,cylinder,ring,plane,artMaterial,food,waterDue,litterDue}=ctx,g=new T.Group(),color=value.color,p=dimensions(value),wood='#ac7952',cream='#f5e6c9',dark='#79533b'
 const b=(...args)=>box(g,...args),s=(...args)=>ball(g,...args)
 const legs=(w,d,y=.3)=>{for(const x of [-w/2+.15,w/2-.15])for(const z of [-d/2+.15,d/2-.15])b(dark,x,y/2,z,.1,y,.1)}
 switch(p.id){
 case 'bench':b(color,0,.7,0,2.2,.16,1.1);legs(2,1,.63);b(cream,-.5,.83,0,.85,.12,.85);b(cream,.5,.83,0,.85,.12,.85);break
 case 'pouf':shape(g,cylinder,color,0,.3,0,.47,.6,.47);shape(g,ring,cream,0,.55,0,.42,.42,.42).rotation.x=Math.PI/2;s(cream,0,.62,0,.04,.02,.04);break
 case 'tv':b(wood,0,.4,0,2.2,.8,.7);legs(2,.6,.15);for(const x of [-.65,.65])b(dark,x,.43,.36,.7,.35,.03);b(dark,0,1.35,0,1.9,1.1,.2);b('#759b9b',0,1.35,.115,1.68,.87,.03);b(cream,.7,.9,.13,.05,.025,.015);b(dark,0,.85,0,.12,.15,.14);break
 case 'basket':shape(g,cylinder,color,0,.2,0,.44,.4,.44);for(const y of [.08,.18,.28,.4])shape(g,ring,cream,0,y,0,.42,.42,.42).rotation.x=Math.PI/2;for(const x of [-.2,.15])s(x<0?'#e49ca8':'#a7bfd2',x,.43,.1,.15,.13,.15);break
 case 'scratchingPost':b(color,0,.08,0,.9,.16,.9);shape(g,cylinder,'#d8c6a5',0,.84,0,.12,1.5,.12);for(let i=0;i<12;i++)shape(g,ring,'#ab997b',0,.2+i*.11,0,.12,.12,.12).rotation.x=Math.PI/2;b(color,0,1.7,0,.8,.16,.8);s('#e5b178',.3,1.45,.25,.1,.1,.1);break
 case 'starLamp':shape(g,cylinder,wood,0,.08,0,.4,.16,.4);b(wood,0,.48,0,.05,.8,.05);s(color,0,.96,0,.22,.22,.12);for(let i=0;i<5;i++){const a=i*Math.PI*2/5,ray=b(color,Math.sin(a)*.22,.96+Math.cos(a)*.22,0,.16,.42,.12);ray.rotation.z=-a}break
 case 'sofa': b(color,0,.65,0,3,.75,1.4);b(color,0,1.2,-.56,3,.8,.22);for(const x of [-1.38,1.38])b(color,x,.95,0,.24,.6,1.4);for(const x of [-.72,.72])b(cream,x,1.2,-.38,1.2,.5,.2);legs(2.7,1.2);break
 case 'chair':b(color,0,.6,0,1.6,.6,1.6);b(color,0,1.1,-.66,1.6,1,.2);for(const x of [-.7,.7])b(color,x,.9,0,.2,.6,1.6);b(cream,0,1.1,-.48,.8,.55,.16);legs(1.4,1.4);break
 case 'bed':b(dark,0,.35,0,3.2,.5,4.4);b(color,0,.95,-2.1,3.2,1.5,.2);b(cream,0,.72,0,3.1,.35,4.2);b(color,0,.95,.6,3.12,.12,3);for(const x of [-.75,.75])s(cream,x,.99,-1.45,.6,.15,.42);b('#f0c7b6',0,1,.95,3.12,.05,.6);for(let i=0;i<10;i++)b(cream,-1.42+i*.31,.95,2.18,.04,.04,.18);legs(3,4);break
 case 'table':shape(g,cylinder,color,0,.72,0,.75,.14,.6);for(const x of [-.5,.5])for(const z of [-.4,.4])b(dark,x,.34,z,.08,.68,.08);break
 case 'dining':b(color,0,.9,0,2.3,.15,1.8);legs(2.2,1.7,.85);break
 case 'shelf':b(color,-.57,1.4,0,.15,2.8,1.1);b(color,.57,1.4,0,.15,2.8,1.1);b(color,0,1.4,-.5,1.3,2.8,.1);for(const y of [.1,.78,1.46,2.14,2.73]){b(color,0,y,0,1.3,.1,1.1);if(y<2.7)for(let i=0;i<4;i++)b(['#d1a8b7','#a8c77d','#e7c978','#9abacc'][i],-.4+i*.25,y+.29,.25,.18,.45,.4)}break
 case 'nightstand':b(color,0,.55,0,.8,.9,.75);for(const y of [.4,.7])b('#dbc7a4',0,y,.4,.25,.04,.03);legs(.7,.65,.15);break
 case 'desk':b(color,0,1,0,2,.12,1);legs(1.9,.9,.96);b(cream,.6,.55,0,.6,.85,.8);b('#ccac88',.6,.8,.43,.2,.04,.04);break
 case 'piano':b(color,0,.8,0,2.2,1.1,1);b(color,0,1.45,-.35,2.2,.7,.3);b('#f8efda',0,1.18,.2,2,.08,.5);for(let i=0;i<14;i++){b('#514b48',-.92+i*.14,1.23,.08,.035,.05,.23)}legs(2,.8,.3);break
 case 'plant':case 'palm':case 'cactus':{const tall=p.id==='palm',h=p.h;shape(g,cylinder,'#ba9472',0,.22,0,tall?.3:.22,.44,tall?.3:.22);if(p.id==='cactus'){s(color,0,.7,0,.16,.3,.16);s(color,.17,.67,0,.12,.1,.12)}else{for(let i=0;i<(tall?8:6);i++){const a=i*2.4,r=tall?.34:.17,leaf=s(color,Math.sin(a)*r,.65+i*(tall?.2:.1),Math.cos(a)*r,tall?.18:.1,tall?.48:.27,.08);leaf.rotation.z=Math.sin(a)*.65}}break}
 case 'flowers':shape(g,cylinder,color,0,.22,0,.22,.44,.22);for(let i=0;i<5;i++){const x=Math.sin(i*3)*.17,z=Math.cos(i*3)*.17;b('#839d70',x,.55,z,.025,.6,.025);for(let j=0;j<5;j++)s('#dfa4b6',x+Math.cos(j*1.25)*.08,.81+Math.sin(j*1.25)*.06,z,.07,.06,.05);s('#f3d480',x,.81,z-.02,.04,.04,.04)}break
 case 'catHouse':b(color,0,.55,0,1.2,1.1,1.2);b(dark,0,.42,.607,.5,.66,.03);const roof=b(color,0,1.15,0,1.35,.12,1.35);roof.rotation.z=.08;break
 case 'clock':shape(g,cylinder,color,0,0,0,.48,.1,.48).rotation.x=Math.PI/2;shape(g,cylinder,cream,0,0,.06,.4,.02,.4).rotation.x=Math.PI/2;b(dark,0,.12,.09,.025,.25,.02);b(dark,.12,0,.09,.25,.025,.02);break
 case 'lamp':case 'tableLamp':{const tall=p.id==='lamp',h=tall?2.5:.8;shape(g,cylinder,dark,0,.05,0,.27,.1,.27);b(dark,0,h*.45,0,.05,h*.8,.05);shape(g,cylinder,color,0,h*.85,0,.32,h*.28,.32);break}
 case 'rug':shape(g,cylinder,color,0,.025,0,2,.05,1.5);for(let i=0;i<12;i++)b(cream,-1.65+i*.3,.04,1.5,.025,.025,.15);break
 case 'cushion':s(color,0,.13,0,.6,.13,.5);break
 case 'window':b(cream,0,0,0,2.6,2.7,.12);b('#b9e6e0',0,0,.09,2.36,2.45,.04);b(cream,0,0,.14,.07,2.5,.07);b(cream,0,0,.14,2.4,.07,.07);b(dark,0,1.35,.18,2.8,.05,.05);for(const side of [-1,1])for(let i=0;i<3;i++)shape(g,cylinder,color,side*(1.02+i*.08),0,.16,.08,2.5,.08);break
 case 'painting':{const art=artworkById(value.art);b(color,0,0,0,p.w,p.h,.12);b(cream,0,0,.075,p.w-.14,p.h-.14,.04);let w=p.w-.28,h=p.h-.28;if(art.aspect>w/h)h=w/art.aspect;else w=h*art.aspect;const image=new T.Mesh(plane,artMaterial(art));image.scale.set(w,h,1);image.position.z=.104;g.add(image);g.userData.art=value.art;break}
 case 'counter':b(color,0,.85,0,3,1.7,1.3);b(cream,0,1.76,0,3,.12,1.3);for(const x of [-1,0,1]){b('#b7c893',x,.9,.66,.94,1.5,.03);b('#cbb596',x,1.35,.7,.25,.04,.04)}break
 case 'cabinet':b(color,0,0,0,2.7,1,.55);for(const x of [-.8,0,.8])b('#cbb596',x,-.22,.29,.2,.035,.04);break
 case 'fridge':b(color,0,1.4,0,1.4,2.8,1.3);b('#a3b79e',0,1,.67,1.27,.025,.03);b('#73816e',-.54,1.45,.72,.05,.6,.05);break
 case 'vanity':b(color,0,.85,0,2,1.7,1);b(cream,0,1.75,0,2,.1,1);shape(g,cylinder,'#b6d5d7',0,1.82,0,.4,.03,.3);b('#9da2a0',0,1.96,-.35,.05,.4,.05);b('#9da2a0',0,2.14,-.24,.05,.05,.25);break
 case 'bath':b(color,0,.53,0,2.5,1.05,1.5);b('#b6d9d8',0,1.07,0,2.15,.03,1.15);b('#a4aaa2',1.08,1.17,-.53,.05,.4,.05);break
 case 'mirror':b(color,0,0,0,1.5,1.5,.12);b('#b6d9dc',0,0,.07,1.3,1.3,.04);break
 case 'food':case 'water':{const water=p.id==='water';shape(g,cylinder,color,0,.12,0,.4,.22,.4);shape(g,ring,cream,0,.23,0,.36,.36,.36).rotation.x=Math.PI/2;const surface=shape(g,cylinder,water?(waterDue?'#a1b1a6':'#9bcbd8'):'#c5ad88',0,.23,0,.31,.02,.31);if(water)surface.userData.waterSurface=true;if(!water&&food)for(let i=0;i<7;i++)s('#8d603b',Math.sin(i*3)*.2,.26,Math.cos(i*3)*.2,.065,.03,.04);g.userData.action=water?'water':'food';break}
 case 'litter':b(color,0,.2,0,1.4,.4,1);b('#d9caaa',0,.42,0,1.24,.03,.8);if(litterDue)for(const x of [-.3,.22])s('#9e8060',x,.48,0,.12,.04,.07);g.userData.action='litter';break
 default:break
 }
 if(['lamp','tableLamp','starLamp'].includes(p.id)){
  const h=p.id==='lamp'?2.5:p.id==='starLamp'?1.3:.8
  g.userData.lightHeight=p.id==='starLamp'?.96:h*.85
  g.userData.action='light'
  g.traverse(o=>{if(o.isMesh&&!o.userData.outline&&o.position.y>h*.6)o.userData.lampShade=true})
 }
 return g
}
