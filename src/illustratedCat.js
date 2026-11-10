import {INK,shade} from './illustratedAssets.js'
export function drawIllustratedCat(ctx,point,unit,pet,state,time,motion=true){
 const moving=state.route.length>0,mode=moving?'walk':state.mode,t=motion?time:0,s=unit*1.22,fur=pet.coat==='silver'?'#a9aaa3':pet.coat==='cocoa'?'#a47a60':'#c79868',cream='#f2e2c3',dark=shade(fur,-42),blink=mode==='sleep'||(t%6.8>6.58),bob=moving?Math.sin(t*11)*.035:Math.sin(t*2)*.012
 ctx.save();ctx.translate(point.x,point.y);ctx.fillStyle='#73543b24';ctx.beginPath();ctx.ellipse(0,1,s*.85,s*.24,0,0,Math.PI*2);ctx.fill();ctx.scale(state.facing||1,1);ctx.scale(s,s);ctx.translate(0,-bob);ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=1.25/s;ctx.strokeStyle=INK
 const shape=(draw,fill)=>{ctx.beginPath();draw();ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.stroke()}
 const ellipse=(x,y,w,h,color)=>shape(()=>ctx.ellipse(x,y,w,h,0,0,Math.PI*2),color)
 if(mode==='sleep'){ellipse(0,-.35,.87,.42,fur);ctx.strokeStyle=dark;ctx.lineWidth=.16;ctx.beginPath();ctx.moveTo(.55,-.3);ctx.bezierCurveTo(.8,-.7,-.7,-.85,-.6,-.25);ctx.stroke();ctx.lineWidth=1.25/s;ctx.strokeStyle=INK;ellipse(-.36,-.41,.39,.28,cream);shape(()=>{ctx.moveTo(-.64,-.55);ctx.lineTo(-.7,-.82);ctx.lineTo(-.37,-.66)},fur);ctx.beginPath();ctx.moveTo(-.58,-.42);ctx.quadraticCurveTo(-.49,-.36,-.41,-.43);ctx.stroke();ellipse(-.68,-.32,.06,.04,'#bb8580');ctx.restore();return}
 // Curved tail, four feet and a gently breathing torso share one silhouette in all poses.
 ctx.strokeStyle=INK;ctx.lineWidth=.24;ctx.beginPath();ctx.moveTo(.52,-.37);ctx.bezierCurveTo(1,-.27,1.02,-.78,.88,-1.02+Math.sin(t*2)*.07);ctx.stroke();ctx.strokeStyle=dark;ctx.lineWidth=.17;ctx.stroke();ctx.lineWidth=1.25/s;ctx.strokeStyle=INK
 const sit=['sit','groom','pet'].includes(mode);ellipse(.1,sit?-.61:-.57,.58,sit?.6:.41,fur)
 for(let i=0;i<4;i++){const x=(i<2?-.36:.38)+(i%2)*.12,y=-.13+(moving?Math.sin(t*11+(i===0||i===3?0:Math.PI))*.075:0);ellipse(x,y,.15,.12,cream);ctx.strokeStyle=shade(cream,-40);ctx.lineWidth=.018;ctx.beginPath();ctx.moveTo(x-.04,y-.025);ctx.lineTo(x-.04,y+.045);ctx.stroke();ctx.strokeStyle=INK;ctx.lineWidth=1.25/s}
 ellipse(-.24,-.72,.28,.31,cream)
 ctx.save();ctx.translate(-.35,mode==='eat'||mode==='drink'?-.83:-1.12);if(mode==='pet')ctx.rotate(Math.sin(t*3)*.08);if(mode==='groom')ctx.rotate(.2);if(mode==='stretch')ctx.translate(-.13,.16)
 shape(()=>{ctx.moveTo(-.42,-.16);ctx.lineTo(-.47,-.65);ctx.quadraticCurveTo(-.41,-.74,-.08,-.42);ctx.lineTo(.17,-.43);ctx.quadraticCurveTo(.47,-.77,.51,-.61);ctx.lineTo(.44,-.13);ctx.quadraticCurveTo(.55,.12,.31,.34);ctx.quadraticCurveTo(.02,.52,-.32,.3);ctx.quadraticCurveTo(-.53,.1,-.42,-.16)},fur)
 shape(()=>{ctx.moveTo(-.37,-.51);ctx.lineTo(-.34,-.24);ctx.lineTo(-.13,-.34)},'#d49c93');shape(()=>{ctx.moveTo(.4,-.5);ctx.lineTo(.37,-.24);ctx.lineTo(.22,-.34)},'#d49c93')
 ctx.strokeStyle=dark;ctx.lineWidth=.045;for(const dx of [-.1,.05,.2]){ctx.beginPath();ctx.moveTo(dx,-.35);ctx.lineTo(dx-.04,-.15);ctx.stroke()}ctx.lineWidth=1.25/s;ctx.strokeStyle=INK
 for(const x of [-.22,.24]){if(blink||mode==='pet'){ctx.beginPath();ctx.moveTo(x-.11,-.02);ctx.quadraticCurveTo(x,.06,x+.1,-.02);ctx.stroke()}else{ellipse(x,-.025,.11,.125,'#79916a');ellipse(x+.015,-.025,.032,.095,'#3f4232');ctx.fillStyle='#fff9e9';ctx.beginPath();ctx.arc(x-.025,-.065,.029,0,Math.PI*2);ctx.fill()}}
 ellipse(-.12,.18,.17,.12,cream);ellipse(.15,.18,.17,.12,cream);shape(()=>{ctx.moveTo(-.06,.1);ctx.quadraticCurveTo(.02,.055,.09,.1);ctx.lineTo(.02,.17)},'#bf8c83');ctx.beginPath();ctx.moveTo(.02,.17);ctx.lineTo(.02,.22);ctx.quadraticCurveTo(-.06,.29,-.13,.23);ctx.moveTo(.02,.22);ctx.quadraticCurveTo(.1,.29,.17,.23);ctx.stroke()
 ctx.strokeStyle='#fff4dc';ctx.lineWidth=.022;for(const side of [-1,1])for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(side*.2,.15+i*.045);ctx.lineTo(side*.63,.1+i*.1);ctx.stroke()}
 if(pet.accessory==='bow'){ctx.strokeStyle=INK;ctx.lineWidth=.025;shape(()=>{ctx.moveTo(-.23,-.42);ctx.bezierCurveTo(-.53,-.66,-.61,-.27,-.23,-.34);ctx.bezierCurveTo(.02,-.61,.09,-.22,-.23,-.34)},'#c68188');ellipse(-.23,-.38,.055,.06,'#e6a7a6')}
 if(pet.accessory==='crown'){ctx.strokeStyle=INK;ctx.lineWidth=.025;shape(()=>{ctx.moveTo(-.22,-.43);ctx.lineTo(-.3,-.73);ctx.lineTo(-.1,-.62);ctx.lineTo(.03,-.85);ctx.lineTo(.14,-.62);ctx.lineTo(.32,-.74);ctx.lineTo(.24,-.43)},'#d9b465')}
 ctx.restore();if(mode==='groom'){ctx.strokeStyle=INK;ctx.lineWidth=.05;ctx.beginPath();ctx.moveTo(-.32,-.24);ctx.lineTo(-.55,-.94);ctx.stroke();ellipse(-.55,-.94,.13,.1,cream)}
 if(['pet','angry','play'].includes(mode)){ctx.font='.36px sans-serif';ctx.fillStyle=mode==='angry'?'#b7825d':'#c57c87';ctx.save();ctx.scale(1/(state.facing||1),1);ctx.fillText(mode==='pet'?'♥':mode==='angry'?'!':'✦',.35,-1.95-Math.sin(t*3)*.06);ctx.restore()}
 ctx.restore()
}
