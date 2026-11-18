import {INK,shade} from './illustratedAssets.js'
import {CAT_INDEX} from './catCollections.js'
function drawThought(ctx,point,unit,state,time,motion){
 if(!state.thought||time>state.thoughtUntil)return
 const fade=Math.min(1,Math.max(0,(state.thoughtUntil-time)/.35)),x=point.x+unit*.82,y=point.y-unit*(2.28+(motion?Math.sin(time*3)*.04:0)),w=Math.max(29,unit*1.1),h=Math.max(25,unit*.82),r=9
 ctx.save();ctx.globalAlpha=fade;ctx.shadowColor='#4e382528';ctx.shadowBlur=8;ctx.shadowOffsetY=3;ctx.fillStyle='#fff9ed';ctx.strokeStyle='#8c7156';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x-w/2+r,y-h/2);ctx.lineTo(x+w/2-r,y-h/2);ctx.quadraticCurveTo(x+w/2,y-h/2,x+w/2,y-h/2+r);ctx.lineTo(x+w/2,y+h/2-r);ctx.quadraticCurveTo(x+w/2,y+h/2,x+w/2-r,y+h/2);ctx.lineTo(x-w/2+7,y+h/2);ctx.lineTo(x-w/2-2,y+h/2+7);ctx.lineTo(x-w/2+1,y+h/2-3);ctx.quadraticCurveTo(x-w/2,y+h/2,x-w/2,y+h/2-r);ctx.lineTo(x-w/2,y-h/2+r);ctx.quadraticCurveTo(x-w/2,y-h/2,x-w/2+r,y-h/2);ctx.closePath();ctx.fill();ctx.shadowColor='transparent';ctx.stroke();ctx.font=`${Math.max(16,unit*.56)}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(state.thought,x,y+1);ctx.restore()
}
// One original, round storybook character, drawn in poses rather than swapping sprites.
export function drawIllustratedCat(ctx,point,unit,pet,state,time,motion=true){
 const moving=state.route.length>0,mode=moving?'walk':state.mode,t=motion?time:0,s=unit*1.48
 // A selected premium cat brings its own palette so the 2D fallback never shows the wrong cat.
 const premium=CAT_INDEX[pet.character]?.palette
 const fur=premium?.fur||({lavender:'#b9a3d6',galaxy:'#2f3a63',golden:'#e0a93a',silver:'#ece9df',beyaz:'#ece9df',cocoa:'#a84529',kiremit:'#a84529',kara:'#23252b',sari:'#ffc14d'}[pet.coat]||'#efa04b'),cream=premium?.accent||'#fff0d5',stripe=shade(fur,-38)
 ctx.save();ctx.translate(point.x,point.y);ctx.fillStyle='#63473122';ctx.beginPath();ctx.ellipse(0,1,s*.91,s*.24,0,0,Math.PI*2);ctx.fill();ctx.scale((state.facing||1)*s,s);ctx.translate(0,moving?Math.sin(t*10)*.025:Math.sin(t*2)*.008);ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=INK;ctx.lineWidth=1.9/s
 const shape=(draw,color,stroke=true)=>{ctx.beginPath();draw();ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=INK;ctx.stroke()}}
 const oval=(x,y,rx,ry,color,stroke=true)=>shape(()=>ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2),color,stroke)
 const line=(draw,color=INK,width=1.6/s)=>{ctx.beginPath();draw();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.lineWidth=1.9/s}
 const ear=(x,side)=>{shape(()=>{ctx.moveTo(x-.16,-.28);ctx.quadraticCurveTo(x-.23,-.75,x-.12,-.7);ctx.lineTo(x+.22,-.39)},fur);shape(()=>{ctx.moveTo(x-.1,-.35);ctx.lineTo(x-.12,-.57);ctx.lineTo(x+.08,-.38)},'#e6aaa0',false)}
 if(mode==='sleep'){
  oval(.04,-.33,.88,.43,cream);oval(.28,-.48,.54,.27,fur,false)
  line(()=>{ctx.moveTo(.68,-.28);ctx.bezierCurveTo(1.02,-.66,-.35,-.91,-.52,-.28)},fur,.24)
  ctx.save();ctx.translate(-.42,-.36);ear(-.12,-1);oval(0,0,.41,.31,cream);oval(.12,-.1,.22,.18,fur,false)
  line(()=>{ctx.moveTo(-.22,.02);ctx.quadraticCurveTo(-.12,.08,-.05,.01);ctx.moveTo(.1,.02);ctx.quadraticCurveTo(.19,.08,.26,.01)})
  oval(-.02,.12,.045,.033,'#bf8580',false);ctx.restore();ctx.restore();drawThought(ctx,point,unit,state,time,motion);return
 }
 // The tail stays behind the haunch, and the four paws move in opposing pairs.
 line(()=>{ctx.moveTo(.5,-.27);ctx.bezierCurveTo(1.04,-.16,1.12,-.67,.94,-.9+Math.sin(t*2.2)*.06)},INK,.25)
 line(()=>{ctx.moveTo(.5,-.27);ctx.bezierCurveTo(1.04,-.16,1.12,-.67,.94,-.9+Math.sin(t*2.2)*.06)},fur,.17)
 const seated=['sit','groom','pet','attention','sleepy','scratch'].includes(mode),bodyY=seated?-.58:-.45
 oval(.1,bodyY,.64,seated?.55:.38,cream);oval(.35,bodyY-.13,.37,.28,fur,false)
 line(()=>{ctx.moveTo(.39,bodyY-.36);ctx.quadraticCurveTo(.31,bodyY-.26,.37,bodyY-.14)},stripe,.055)
 for(let i=0;i<4;i++){const x=(i<2?-.4:.36)+(i%2)*.14,y=-.11+(moving?Math.sin(t*10+(i===0||i===3?0:Math.PI))*.075:0);oval(x,y,.145,.13,cream);line(()=>{ctx.moveTo(x-.035,y+.015);ctx.lineTo(x-.035,y+.065)},'#c9b79b',.018)}
 ctx.save();ctx.translate(-.37,mode==='eat'||mode==='drink'?-.6:seated?-1.03:-.91);if(mode==='curious')ctx.rotate(.12);if(mode==='excited')ctx.translate(0,-Math.abs(Math.sin(t*5))*.09);if(mode==='pet')ctx.rotate(Math.sin(t*3)*.07);if(mode==='stretch')ctx.translate(-.12,.15)
 ear(-.29,-1);ear(.29,1)
 shape(()=>{ctx.moveTo(-.49,-.26);ctx.bezierCurveTo(-.61,.02,-.45,.35,-.12,.39);ctx.bezierCurveTo(.3,.47,.61,.2,.51,-.12);ctx.quadraticCurveTo(.4,-.47,.01,-.44);ctx.quadraticCurveTo(-.3,-.48,-.49,-.26)},cream)
 shape(()=>{ctx.moveTo(-.4,-.27);ctx.quadraticCurveTo(-.22,-.52,.1,-.42);ctx.lineTo(.28,-.23);ctx.quadraticCurveTo(.07,-.3,-.04,-.09);ctx.lineTo(-.17,-.2);ctx.lineTo(-.27,-.09);ctx.closePath()},fur,false)
 for(const x of [-.13,.03,.17])line(()=>{ctx.moveTo(x,-.38);ctx.lineTo(x-.025,-.24)},stripe,.035)
 const shut=['pet','sleepy'].includes(mode)||(t%6.5>6.3)
 for(const x of [-.23,.24]){if(shut)line(()=>{ctx.moveTo(x-.08,-.005);ctx.quadraticCurveTo(x,.055,x+.075,-.005)});else{oval(x,-.025,.061,.082,INK,false);oval(x-.016,-.05,.016,.021,'#fffaf0',false)}}
 oval(-.32,.12,.08,.045,'#edb3a0',false);oval(.33,.12,.08,.045,'#edb3a0',false)
 shape(()=>{ctx.moveTo(-.045,.075);ctx.quadraticCurveTo(.015,.04,.074,.075);ctx.lineTo(.015,.13)},'#bd847b',false)
 if(mode==='sleepy'){oval(.015,.2,.075,.055,'#7f5d50',false)}else line(()=>{ctx.moveTo(.015,.13);ctx.lineTo(.015,.19);ctx.quadraticCurveTo(-.065,.26,-.13,.19);ctx.moveTo(.015,.19);ctx.quadraticCurveTo(.09,.26,.15,.19)},INK,1.2/s)
 if(mode==='angry'){line(()=>{ctx.moveTo(-.32,-.14);ctx.lineTo(-.14,-.08);ctx.moveTo(.13,-.08);ctx.lineTo(.32,-.14)},INK,2/s)}
 for(const side of [-1,1])for(let i=0;i<2;i++)line(()=>{ctx.moveTo(side*.31,.11+i*.08);ctx.lineTo(side*.61,.07+i*.13)},'#6d5a44',1/s)
 if(['scarf','glasses','flowerCrown','goldBell'].includes(pet.accessory)){ctx.font='.4px sans-serif';ctx.fillText({scarf:'🧣',glasses:'👓',flowerCrown:'🌸',goldBell:'🔔'}[pet.accessory],-.23,pet.accessory==='flowerCrown'?-.5:.18)}
 if(pet.accessory==='bow'){ctx.save();ctx.translate(-.4,-.4);shape(()=>{ctx.moveTo(0,0);ctx.bezierCurveTo(-.3,-.25,-.33,.16,0,.04);ctx.bezierCurveTo(.25,-.19,.26,.19,0,.04)},'#c4777b');oval(0,.02,.045,.05,'#e9b3a8');ctx.restore()}
 if(pet.accessory==='crown')shape(()=>{ctx.moveTo(-.23,-.45);ctx.lineTo(-.3,-.73);ctx.lineTo(-.1,-.61);ctx.lineTo(.03,-.83);ctx.lineTo(.14,-.61);ctx.lineTo(.3,-.73);ctx.lineTo(.23,-.45)},'#e1bd6e')
 ctx.restore()
 if(mode==='groom'){line(()=>{ctx.moveTo(-.35,-.22);ctx.lineTo(-.57,-.82)});oval(-.57,-.82,.14,.11,cream)}
 if(mode==='attention'){line(()=>{ctx.moveTo(-.35,-.28);ctx.quadraticCurveTo(-.66,-.63,-.52,-.96)},INK,.14);oval(-.52,-.96,.14,.11,cream)}
 if(mode==='scratch'){for(const x of [-.43,-.27]){line(()=>{ctx.moveTo(x,-.18);ctx.lineTo(x-.12,-.72)},INK,.1);line(()=>{ctx.moveTo(x-.17,-.77);ctx.lineTo(x-.06,-.83)},cream,.04)}}
 if(['pet','angry','play','curious','excited'].includes(mode)){ctx.save();ctx.scale(state.facing||1,1);ctx.fillStyle=mode==='angry'?'#9f6d44':'#bc777b';ctx.font='.34px sans-serif';ctx.fillText(mode==='pet'?'♥':mode==='angry'?'!':mode==='curious'?'?':'✦',.35,-1.75-Math.sin(t*3)*.06);ctx.restore()}
 if(['feather','laser'].includes(pet.toy)){ctx.font='.4px sans-serif';ctx.fillText(pet.toy==='feather'?'🪶':'🔴',.8,-.1)}
 ctx.restore()
 drawThought(ctx,point,unit,state,time,motion)
}
