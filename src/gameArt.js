// Hand-drawn (code-drawn) sticker art for the arcade's 3D pieces. Everything is
// painted onto 2D canvases once and shared as textures, so no image assets ship.
export const INK='#4a3646'
export const TOY={cream:'#fff4e2',peach:'#f6a77f',rose:'#e5869a',lilac:'#b59ae0',sage:'#8ec3a2',honey:'#f4c46a',sky:'#8fb7e4',slate:'#8d8f9f'}
export const CONFETTI=[TOY.peach,TOY.rose,TOY.lilac,TOY.sage,TOY.honey,TOY.sky]
const TAU=Math.PI*2
function canvas(size=256,height=size){const c=document.createElement('canvas');c.width=size;c.height=height;return [c,c.getContext('2d')]}
const CARD_H=312
function stroke(c,w=12){c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.strokeStyle=INK;c.stroke()}
function fillStroke(c,fill,w=12){c.fillStyle=fill;c.fill();stroke(c,w)}
function ellipse(c,x,y,rx,ry,rot=0){c.beginPath();c.ellipse(x,y,rx,ry,rot,0,TAU)}
function blush(c,x,y,r=13){c.fillStyle='#f49aa866';ellipse(c,x,y,r,r*.62);c.fill()}

export function drawPaw(c,x,y,s,fill=TOY.rose,line=10){
 c.save();c.translate(x,y);c.scale(s,s)
 c.beginPath();c.moveTo(-34,22);c.bezierCurveTo(-40,-6,-12,-16,0,-16);c.bezierCurveTo(12,-16,40,-6,34,22);c.bezierCurveTo(28,40,-28,40,-34,22);fillStroke(c,fill,line/s)
 for(const [tx,ty,r] of [[-38,-30,12],[-14,-46,13],[14,-46,13],[38,-30,12]]){ellipse(c,tx,ty,r,r*1.2);fillStroke(c,fill,line/s)}
 c.restore()
}
// The eight memory symbols. Each is drawn centred on (128,128) in a 256 box.
const symbols={
 fish(c){c.beginPath();c.moveTo(196,128);c.lineTo(232,94);c.lineTo(228,162);c.closePath();fillStroke(c,TOY.sky);ellipse(c,124,128,76,48);fillStroke(c,TOY.sky);c.beginPath();c.moveTo(150,88);c.quadraticCurveTo(160,128,150,168);stroke(c,8);ellipse(c,88,118,10,10);c.fillStyle=INK;c.fill();c.beginPath();c.moveTo(60,140);c.quadraticCurveTo(72,150,84,142);stroke(c,7)},
 yarn(c){ellipse(c,128,128,78,78);fillStroke(c,TOY.rose);c.save();ellipse(c,128,128,72,72);c.clip();for(let i=-3;i<=3;i++){c.beginPath();c.moveTo(40,128+i*26);c.quadraticCurveTo(128,80+i*26,216,128+i*26);stroke(c,6)}c.restore();c.beginPath();c.moveTo(190,176);c.bezierCurveTo(222,206,186,230,214,240);stroke(c,9)},
 flower(c){for(let i=0;i<5;i++){const a=i*TAU/5-Math.PI/2;ellipse(c,128+Math.cos(a)*52,128+Math.sin(a)*52,38,30,a);fillStroke(c,TOY.peach)}ellipse(c,128,128,30,30);fillStroke(c,TOY.honey)},
 paw(c){drawPaw(c,128,140,1.75,TOY.lilac,13)},
 mouse(c){ellipse(c,84,78,34,34);fillStroke(c,TOY.rose);ellipse(c,172,78,34,34);fillStroke(c,TOY.rose);ellipse(c,128,140,78,66);fillStroke(c,TOY.slate);ellipse(c,102,132,9,11);c.fillStyle=INK;c.fill();ellipse(c,154,132,9,11);c.fill();ellipse(c,128,160,12,9);c.fillStyle=TOY.rose;c.fill();stroke(c,6);blush(c,88,160);blush(c,168,160)},
 clover(c){for(const [x,y] of [[128,84],[86,126],[170,126],[128,168]]){ellipse(c,x,y,38,38);fillStroke(c,TOY.sage)}c.beginPath();c.moveTo(138,170);c.quadraticCurveTo(160,210,190,224);stroke(c,10)},
 star(c){c.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=i%2?40:88;c.lineTo(128+Math.cos(a)*r,136+Math.sin(a)*r)}c.closePath();fillStroke(c,TOY.honey);ellipse(c,110,132,6,8);c.fillStyle=INK;c.fill();ellipse(c,146,132,6,8);c.fill();c.beginPath();c.arc(128,146,12,.2,Math.PI-.2);stroke(c,6)},
 bowl(c){for(const [x,y] of [[96,96],[124,78],[156,92]]){ellipse(c,x,y,22,16);fillStroke(c,TOY.honey,8)}c.beginPath();c.moveTo(40,116);c.lineTo(216,116);c.quadraticCurveTo(210,206,128,206);c.quadraticCurveTo(46,206,40,116);c.closePath();fillStroke(c,TOY.peach);c.beginPath();c.moveTo(86,156);c.quadraticCurveTo(128,176,170,156);stroke(c,7)}
}
export const SYMBOL_NAMES=Object.keys(symbols)

function cardBase(c,fill,border,h=256){const g=c.createLinearGradient(0,0,256,h);g.addColorStop(0,fill[0]);g.addColorStop(1,fill[1]);c.fillStyle=g;c.beginPath();c.roundRect(6,6,244,h-12,30);c.fill();c.lineWidth=7;c.setLineDash([14,10]);c.strokeStyle=border;c.beginPath();c.roundRect(22,22,212,h-44,22);c.stroke();c.setLineDash([])}
export function drawCardFront(index){const [cv,c]=canvas(256,CARD_H);cardBase(c,['#fffaf1','#f5e8d6'],'#e2cdb3',CARD_H);c.save();c.translate(128,CARD_H/2);c.scale(.94,.94);c.translate(-128,-128);symbols[SYMBOL_NAMES[index%SYMBOL_NAMES.length]](c);c.restore();return cv}
export function drawCardBack(){const [cv,c]=canvas(256,CARD_H);cardBase(c,['#a989d6','#7d63b3'],'#d8c7f3',CARD_H);c.globalAlpha=.2;for(const [x,y,r] of [[60,62,-.4],[196,64,.3],[58,252,.5],[198,250,-.2]]){c.save();c.translate(x,y);c.rotate(r);drawPaw(c,0,0,.42,'#ffffff',6);c.restore()}c.globalAlpha=1;c.translate(0,(CARD_H-256)/2)
 // A sleeping cat medallion in the middle.
 ellipse(c,128,132,62,62);c.fillStyle='#fff4e2';c.fill();stroke(c,9);c.beginPath();c.moveTo(84,104);c.lineTo(92,62);c.lineTo(116,88);c.moveTo(172,104);c.lineTo(164,62);c.lineTo(140,88);c.fillStyle='#fff4e2';c.fill();stroke(c,9)
 c.beginPath();c.moveTo(98,126);c.quadraticCurveTo(108,134,118,126);c.moveTo(138,126);c.quadraticCurveTo(148,134,158,126);stroke(c,6);c.beginPath();c.moveTo(120,146);c.lineTo(136,146);c.lineTo(128,154);c.closePath();c.fillStyle=TOY.rose;c.fill();blush(c,96,150,11);blush(c,160,150,11);return cv}
export function drawNumberTile(text){const [cv,c]=canvas();cardBase(c,['#fff7e6','#f8e4c2'],'#e8c992');c.fillStyle=INK;c.textAlign='center';c.textBaseline='middle';c.font='150px Rye, Georgia, serif';c.fillText(text,128,138);c.globalAlpha=.35;drawPaw(c,212,214,.32,TOY.peach,5);c.globalAlpha=1;return cv}
// Faces for the tower bricks: 'calm' moving, 'happy' landed, 'star' perfect, 'oops' falling.
export function drawFace(mood){const [cv,c]=canvas(128);c.translate(64,64);c.lineCap='round';c.strokeStyle=INK;c.fillStyle=INK;c.lineWidth=7
 const eye=(x)=>{if(mood==='happy'){c.beginPath();c.arc(x,4,10,Math.PI*1.15,Math.PI*1.85);c.stroke()}else if(mood==='oops'){c.beginPath();c.moveTo(x-8,-6);c.lineTo(x+8,6);c.moveTo(x+8,-6);c.lineTo(x-8,6);c.stroke()}else if(mood==='star'){c.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=i%2?4:11;c.lineTo(x+Math.cos(a)*r,Math.sin(a)*r)}c.fill()}else{ellipse(c,x,0,6.5,8.5);c.fill();ellipse(c,x+2,-3,2.2,2.2);c.fillStyle='#fff';c.fill();c.fillStyle=INK}}
 eye(-26);eye(26);c.beginPath();if(mood==='oops'){ellipse(c,0,22,7,8);c.fill()}else{c.moveTo(-10,18);c.quadraticCurveTo(-5,25,0,18);c.quadraticCurveTo(5,25,10,18);c.stroke()}
 c.fillStyle='#f49aa877';ellipse(c,-40,18,10,6);c.fill();ellipse(c,40,18,10,6);c.fill();return cv}
// A soft quilted rug for the game table.
// Radial halo used under matched / wrong pieces (white, tinted by the material colour).
export function drawGlow(){const [cv,c]=canvas(128);const g=c.createRadialGradient(64,64,4,64,64,62);g.addColorStop(0,'#ffffffff');g.addColorStop(.45,'#ffffffaa');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,128,128);return cv}
// Deterministic woven grain + quilting so the table reads as fabric, not flat plastic.
function weave(c,line,dark){c.save();c.globalAlpha=dark?.07:.06;c.strokeStyle=line;c.lineWidth=1;for(let i=4;i<512;i+=6){c.beginPath();c.moveTo(0,i);c.lineTo(512,i);c.stroke();c.beginPath();c.moveTo(i,0);c.lineTo(i,512);c.stroke()}c.globalAlpha=dark?.08:.07;c.setLineDash([5,7]);c.lineWidth=2;for(let i=-512;i<512;i+=64){c.beginPath();c.moveTo(i,0);c.lineTo(i+512,512);c.stroke();c.beginPath();c.moveTo(i+512,0);c.lineTo(i,512);c.stroke()}c.setLineDash([]);c.restore()
 const light=c.createRadialGradient(200,170,30,256,256,400);light.addColorStop(0,dark?'#ffffff1a':'#ffffff66');light.addColorStop(.6,'#ffffff00');light.addColorStop(1,dark?'#0000002e':'#5a3c3c14');c.fillStyle=light;c.fillRect(0,0,512,512)}
export function drawRug(base,line,dark=false){const [cv,c]=canvas(512);c.fillStyle=base;c.fillRect(0,0,512,512);weave(c,line,dark);c.save();c.strokeStyle=line;c.globalAlpha=dark?.22:.3;c.lineWidth=2;c.setLineDash([6,8]);c.beginPath();c.roundRect(42,42,428,428,30);c.stroke();c.restore();c.strokeStyle=line;c.globalAlpha=dark?.32:.42;c.lineWidth=3;c.setLineDash([10,9]);c.beginPath();c.roundRect(26,26,460,460,40);c.stroke();c.setLineDash([]);c.globalAlpha=dark?.1:.15
 for(let y=0;y<4;y++)for(let x=0;x<4;x++){c.save();c.translate(80+x*118+(y%2)*30,84+y*116);c.rotate((x+y)%2?.35:-.3);drawPaw(c,0,0,.36,line,0.01);c.restore()}c.globalAlpha=1;return cv}
export function drawYarnSkin(color){const [cv,c]=canvas();c.fillStyle=color;c.fillRect(0,0,256,256);c.strokeStyle='#ffffff55';c.lineWidth=5;for(let i=0;i<14;i++){c.beginPath();c.moveTo(0,i*20);c.bezierCurveTo(80,i*20-30,170,i*20+30,256,i*20);c.stroke()}c.strokeStyle='#00000018';for(let i=0;i<10;i++){c.beginPath();c.moveTo(i*28,0);c.bezierCurveTo(i*28+30,90,i*28-30,170,i*28,256);c.stroke()}return cv}
export function drawStripes(a,b){const [cv,c]=canvas(128);c.fillStyle=a;c.fillRect(0,0,128,128);c.fillStyle=b;for(let i=0;i<4;i++)c.fillRect(0,i*32+8,128,14);return cv}
