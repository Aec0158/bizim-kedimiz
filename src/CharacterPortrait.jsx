// A flat drawing of the same chibi the house builds in 3D (player_avatar.gd): body, face, hair,
// beard and makeup, clothes with their colours and patterns, and every accessory slot.
// Pure SVG, so the welcome screen, the home prompt, the editor and preset cards need no engine.
import {useId} from 'react'
import {defaultAvatar,lookOf,optionColor} from './characterModel.js'

function mix(hex,target,amount){
 const parse=value=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16))
 const a=parse(hex),b=parse(target)
 return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*amount).toString(16).padStart(2,'0')).join('')
}
const lighten=(hex,amount)=>mix(hex,'#ffffff',amount)
const darken=(hex,amount)=>mix(hex,'#000000',amount)
const WIRE='#7b5960',GOLD='#d7b070',CREAM='#eee4d0',MOUTH='#965363'
const mirror=d=>d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,(_,x,y)=>`${+(120-x).toFixed(2)} ${y}`)
const star=(x,y,r)=>Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,d=i%2?r*.45:r;return `${i?'L':'M'}${(x+Math.cos(a)*d).toFixed(2)} ${(y+Math.sin(a)*d).toFixed(2)}`}).join('')+'Z'
const heart=(x,y,s)=>`M${x} ${y+s*.9} C${x-s*1.4} ${y} ${x-s*.7} ${y-s*.9} ${x} ${y-s*.25} C${x+s*.7} ${y-s*.9} ${x+s*1.4} ${y} ${x} ${y+s*.9}Z`

// Hair that falls behind the head and shoulders (drawn first) and the part over the forehead.
const HAIR_BACK={
 bob:'M24 56 Q22 88 32 94 L88 94 Q98 88 96 56 Z',
 long:'M25 50 Q18 96 26 120 Q40 124 60 122 Q80 124 94 120 Q102 96 95 50 Z',
 wavy:'M25 50 Q16 70 22 86 Q16 100 24 118 Q42 124 60 121 Q78 124 96 118 Q104 100 98 86 Q104 70 95 50 Z',
 bangs:'M24 56 Q21 92 28 104 L92 104 Q99 92 96 56 Z',
 curtain:'M27 54 Q25 76 32 82 L88 82 Q95 76 93 54 Z',
}
const HAIR_FRONT={
 sweep:['M26 58 Q24 26 60 25 Q96 26 94 58 Q90 44 82 40 Q64 50 38 40 Q31 46 26 58 Z','M38 40 Q52 30 82 40 Q60 38 44 54 Q40 48 38 40 Z'],
 bob:['M25 64 Q22 26 60 25 Q98 26 95 64 L90 64 Q88 46 84 44 L36 44 Q32 46 30 64 Z'],
 bun:['M26 58 Q24 27 60 26 Q96 27 94 58 Q86 40 60 38 Q34 40 26 58 Z'],
 ponytail:['M26 58 Q24 27 60 26 Q96 27 94 58 Q86 40 60 37 Q34 40 26 58 Z'],
 twinbuns:['M26 58 Q24 27 60 26 Q96 27 94 58 Q86 41 66 38 L60 33 L54 38 Q34 41 26 58 Z'],
 manbun:['M26 56 Q25 28 60 27 Q95 28 94 56 Q86 40 60 37 Q34 40 26 56 Z'],
 buzz:['M27 52 Q32 27 60 27 Q88 27 93 52 Q60 39 27 52Z'],
 quiff:['M26 55 Q27 30 43 31 Q48 15 75 20 Q71 24 78 27 Q94 33 94 56 Q82 41 73 38 Q49 46 35 39 Z'],
 braid:['M26 58 Q25 26 60 26 Q93 25 94 57 Q80 47 73 39 Q52 54 31 48 Z'],
 long:['M26 66 Q22 26 60 25 Q98 26 94 66 Q92 48 78 41 Q66 37 60 31 Q54 37 42 41 Q28 48 26 66 Z',
  'M26 56 Q22 82 27 104 L34 103 Q30 80 33 54 Z','M94 56 Q98 82 93 104 L86 103 Q90 80 87 54 Z'],
 wavy:['M26 66 Q22 26 60 25 Q98 26 94 66 Q92 48 78 41 Q66 38 60 31 Q56 40 40 43 Q28 48 26 66 Z',
  'M26 56 Q21 70 27 82 Q22 94 28 106 L35 104 Q30 92 34 82 Q29 70 33 55 Z','M94 56 Q99 70 93 82 Q98 94 92 106 L85 104 Q90 92 86 82 Q91 70 87 55 Z'],
 pigtails:['M26 60 Q24 26 60 25 Q96 26 94 60 Q90 44 76 40 Q66 38 60 31 Q54 38 44 40 Q30 44 26 60 Z'],
 bangs:['M25 64 Q22 25 60 24 Q98 25 95 64 L90 62 Q90 50 86 47 L34 47 Q30 50 30 62 Z'],
 messy:['M25 58 Q22 34 34 28 L36 20 L44 27 L52 17 L58 26 L68 16 L72 27 L82 21 L84 30 Q98 36 95 58 Q90 44 82 42 L76 47 L70 41 L62 48 L54 41 L46 47 L40 41 Q30 46 25 58 Z'],
 pixie:['M27 56 Q26 28 60 27 Q94 28 93 54 Q86 42 78 41 Q62 50 40 46 Q32 48 27 56Z','M40 46 Q50 32 80 38 Q62 40 48 54 Z'],
 sidepart:['M26 56 Q26 26 60 26 Q94 26 94 56 Q91 43 84 41 L46 41 Q34 40 30 52 Z','M46 41 Q52 30 84 38 L84 41 Z'],
 undercut:['M27 54 Q28 36 36 34 L36 48 Q31 50 27 54Z','M93 54 Q92 36 84 34 L84 48 Q89 50 93 54Z','M31 46 Q30 21 60 20 Q90 21 89 46 Q76 37 60 41 Q44 37 31 46Z'],
 mohawk:['M27 52 Q32 30 60 29 Q88 30 93 52 Q60 41 27 52Z'],
 spiky:['M26 55 L27 38 L35 35 L36 22 L46 30 L52 15 L60 28 L68 15 L74 30 L84 22 L85 35 L93 38 L94 55 Q84 42 60 40 Q36 42 26 55Z'],
 curtain:['M26 60 Q24 26 60 26 Q96 26 94 60 Q90 46 80 43 Q66 46 61 34 L59 34 Q54 46 40 43 Q30 46 26 60Z'],
 afro:['M24 62 Q18 22 60 18 Q102 22 96 62 Q90 44 76 42 Q60 46 44 42 Q30 44 24 62 Z'],
}
const CURLS=[[34,42],[44,36],[55,34],[66,34],[77,37],[86,43]]

export default function CharacterPortrait({look,size=120,bust=false,title,className=''}){
 const id=useId().replace(/:/g,'')
 const value=lookOf(look)||{...defaultAvatar(),...look}
 const color=(field,fallback='')=>optionColor(field,value[field])||fallback
 const skin=color('skin','#f2c5a7')
 const hairColor=color('hairColor','#5b3d37')
 const accent=color('hairAccent')
 const eyes=color('eyes','#7b5443')
 const male=value.gender==='male'
 const pajamas=value.pajamas!=='none'
 const shirt=pajamas?color('pajamas'):color('topColor','#af6976')
 const trousers=pajamas?darken(shirt,.1):color('bottomColor')||color('bottom','#62738a')
 const shoes=color('shoes','#ebe0cc')
 const outer=pajamas?'none':value.outer
 const outerColor=color('outer')
 const top=pajamas?'pajamas':value.top
 const dress=top==='dress'
 const bottom=pajamas?'pajamas':value.bottom
 const skirt=bottom==='skirt'||bottom==='longskirt'
 const bare=dress&&bottom!=='leggings'
 const shorts=bottom==='shorts'||bottom==='bermuda'
 const shortSleeves=['tee','polo','overalls','dress','blouse'].includes(top)
 const sleeves=['coat','puffer','raincoat','denim'].includes(outer)?outerColor:top==='vest'?CREAM:shirt
 const lips=color('lips')
 const mouth=lips||MOUTH
 const blush=mix(skin,'#d7867d',value.cheeks==='rosy'||value.face==='shy'?.62:male?.22:.45)
 const beardPaint=color('beardColor')||hairColor
 const brow=darken(hairColor,.18)
 const hat=value.hat,hatted=hat!=='none'&&hat!=='crown'
 const hatShade=color('hatColor')||(hat==='sunhat'?'#e2c48c':darken(shirt,.14))
 const hairFill=accent?`url(#${id}-hair)`:hairColor
 const browTilt={soft:3,straight:0,arched:6,thick:3,thin:4,raised:7}[value.brows]??3
 const browWidth={thick:3.8,thin:1.6}[value.brows]||2.6
 const browLift=value.brows==='raised'?-3:0
 const eyeScale={small:.84,large:1.18}[value.eyeSize]||1
 const headScale={oval:[.95,1.05],wide:[1.07,.95]}[value.head]||[1,1]
 const build={slim:.9,sturdy:1.13}[value.build]||1
 const height={short:.92,tall:1.05}[value.height]||1
 const headLift=(1-height)*64
 const viewBox=bust?'14 2 92 104':'0 0 120 160'
 const box=bust?[92,104]:[120,160]
 const patternFill=value.topPattern!=='plain'&&!pajamas?`url(#${id}-pattern)`:null
 const torso='M38 96 Q38 86 60 86 Q82 86 82 96 L84 118 Q60 124 36 118 Z'
 const hair=value.hair
 const front=HAIR_FRONT[hair]
 const pupil=value.eyeShape==='almond'?[6.8,5.8]:[6.2,7.2]
 return <svg className={`character-portrait ${className}`} width={size} height={size*box[1]/box[0]} viewBox={viewBox} role={title?'img':undefined}
  aria-label={title} aria-hidden={title?undefined:'true'} focusable="false">
  <defs>
   <radialGradient id={`${id}-face`} cx="45%" cy="38%" r="70%"><stop offset="0" stopColor={lighten(skin,.18)}/><stop offset="1" stopColor={skin}/></radialGradient>
   <linearGradient id={`${id}-shirt`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={lighten(shirt,.1)}/><stop offset="1" stopColor={darken(shirt,.06)}/></linearGradient>
   {accent&&<linearGradient id={`${id}-hair`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="20" y2="118">
    <stop offset="0" stopColor={hairColor}/><stop offset=".42" stopColor={hairColor}/><stop offset=".8" stopColor={accent}/></linearGradient>}
   {patternFill&&<pattern id={`${id}-pattern`} patternUnits="userSpaceOnUse" width="8" height="8">
    {value.topPattern==='stripes'&&<rect y="5" width="8" height="3" fill={lighten(shirt,.45)} opacity=".85"/>}
    {value.topPattern==='dots'&&<circle cx="4" cy="4" r="1.6" fill={lighten(shirt,.6)}/>}
    {value.topPattern==='check'&&<><rect width="4" height="8" fill={darken(shirt,.2)} opacity=".35"/><rect width="8" height="4" fill={darken(shirt,.2)} opacity=".35"/></>}
   </pattern>}
  </defs>
  {!bust&&<ellipse cx="60" cy="153" rx="31" ry="5" fill="#3a282c" opacity=".13"/>}
  <g transform={`translate(0 ${headLift}) translate(60 58) scale(${headScale[0]} ${headScale[1]}) translate(-60 -58)`}>
   {/* Hair and hood that sit behind the head. */}
   {value.pajamas==='catsuit'&&!hatted&&<path d="M22 70 Q18 24 60 20 Q102 24 98 70 Z" fill={darken(shirt,.06)}/>}
   {top==='hoodie'&&<path d="M24 76 Q20 40 60 38 Q100 40 96 76 Q80 92 60 92 Q40 92 24 76Z" fill={darken(shirt,.14)}/>}
   {outer==='raincoat'&&<path d="M24 76 Q20 40 60 38 Q100 40 96 76 Q80 92 60 92 Q40 92 24 76Z" fill={darken(outerColor,.1)}/>}
   {HAIR_BACK[hair]&&<path d={HAIR_BACK[hair]} fill={hairFill} opacity=".96"/>}
   {hair==='afro'&&(hatted?<><circle cx="28" cy="62" r="13" fill={hairFill}/><circle cx="92" cy="62" r="13" fill={hairFill}/></>:<circle cx="60" cy="50" r="43" fill={hairFill}/>)}
   {hair==='braid'&&[0,1,2,3,4].map(i=><ellipse key={i} cx={87+i*2} cy={63+i*7} rx={9-i} ry="6" fill={i%2?lighten(hairColor,.1):hairFill}/>)}
   {hair==='ponytail'&&<><path d="M84 34 Q108 40 104 70 Q102 92 92 104 Q96 80 90 62 Q86 48 80 40Z" fill={hairFill}/><circle cx="85" cy="36" r="4" fill={lighten(shirt,.25)}/></>}
   {hair==='pigtails'&&[-1,1].map(side=><g key={side}><path d={side<0?'M28 52 Q8 62 14 88 Q18 100 26 106 Q22 90 26 76 Q30 64 32 56Z':mirror('M28 52 Q8 62 14 88 Q18 100 26 106 Q22 90 26 76 Q30 64 32 56Z')} fill={hairFill}/>
    <circle cx={60+side*31} cy="54" r="3.8" fill={lighten(shirt,.25)}/></g>)}
   {hair==='bun'&&!hatted&&<><circle cx="60" cy="16" r="15" fill={hairColor}/><circle cx="55" cy="12" r="5" fill={lighten(hairColor,.14)} opacity=".6"/></>}
   {hair==='twinbuns'&&!hatted&&[36,84].map(x=><g key={x}><circle cx={x} cy="25" r="11" fill={hairColor}/><circle cx={x-3} cy="22" r="3.5" fill={lighten(hairColor,.16)} opacity=".6"/></g>)}
   {hair==='manbun'&&!hatted&&<><circle cx="60" cy="20" r="9" fill={hairColor}/><rect x="53" y="26" width="14" height="3.4" rx="1.7" fill={darken(hairColor,.25)}/></>}
   {hair==='curls'&&[[25,70],[95,70],[23,56],[97,56],[29,82],[91,82]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="9" fill={darken(hairColor,.05)}/>)}
  </g>
  <g transform={`translate(60 150) scale(${build} ${height}) translate(-60 -150)`}>
   {/* The bag peeks out behind the shoulders. */}
   {['backpack','catpack'].includes(value.back)&&<><rect x="31" y="88" width="58" height="34" rx="13" fill={value.back==='catpack'?'#e9a56f':'#7f8f86'}/>
    {value.back==='catpack'&&<path d="M33 92 L35 80 L44 89Z M87 92 L85 80 L76 89Z" fill="#e9a56f"/>}</>}
   {value.outer==='coat'&&!pajamas&&<path d="M35 96 L32 134 Q60 140 88 134 L85 96Z" fill={darken(outerColor,.06)}/>}
   {/* Legs, shoes */}
   {!bust&&<>
    {[46,66].map(x=><g key={x}>
     <rect x={x-(bottom==='wide'?1.5:0)} y="118" width={bottom==='wide'?15:bottom==='leggings'?11:12} height="28" rx="6"
      fill={bare||skirt||shorts?skin:lighten(trousers,.04)}/>
     {bottom==='wide'&&<path d={`M${x-2} 128 L${x+14} 128 L${x+16} 145 L${x-4} 145Z`} fill={lighten(trousers,.04)}/>}
     {shorts&&<rect x={x-1} y="117" width="14" height={bottom==='bermuda'?18:12} rx="5" fill={trousers}/>}
     {bottom==='joggers'&&<rect x={x-.5} y="139" width="13" height="5" rx="2.5" fill={darken(trousers,.14)}/>}
     {value.shoeStyle==='boots'&&<rect x={x-1} y="134" width="14" height="13" rx="5" fill={shoes}/>}
     {value.shoeStyle==='sandals'?<><ellipse cx={x+6} cy="148" rx="8.5" ry="4.5" fill={skin}/><path d={`M${x-1} 147 Q${x+6} 142 ${x+13} 147`} stroke={shoes} strokeWidth="2.6" fill="none"/>
      <path d={`M${x-3} 151 Q${x+6} 153 ${x+15} 151`} stroke={darken(shoes,.2)} strokeWidth="2" fill="none" strokeLinecap="round"/></>:
      <ellipse cx={x+6} cy="147" rx={value.shoeStyle==='slippers'?10:value.shoeStyle==='flats'?8:9} ry={value.shoeStyle==='slippers'?6.5:value.shoeStyle==='flats'?4.5:5.5} fill={shoes}/>}
     {value.shoeStyle==='sneakers'&&<path d={`M${x-3} 149 Q${x+6} 153 ${x+15} 149`} stroke="#ede2d0" strokeWidth="2.2" fill="none" strokeLinecap="round"/>}
     {value.shoeStyle==='boots'&&<path d={`M${x-3} 150 Q${x+6} 153 ${x+15} 150`} stroke={darken(shoes,.35)} strokeWidth="2.4" fill="none" strokeLinecap="round"/>}
     {value.shoeStyle==='loafers'&&<rect x={x+3} y="143.5" width="6" height="2.4" rx="1.2" fill={darken(shoes,.25)}/>}
     {value.shoeStyle==='slippers'&&<circle cx={x+6} cy="143" r="3.4" fill={lighten(shoes,.4)}/>}
     {value.shoeStyle==='flats'&&<path d={`M${x+3} 143 l3 1.6 l3 -1.6 v3.2 l-3 -1.6 l-3 1.6z`} fill={darken(shoes,.22)}/>}
    </g>)}
    {!dress&&(skirt?<path d={bottom==='longskirt'?'M43 112 L77 112 L86 140 Q60 146 34 140 Z':'M43 112 L77 112 L88 134 Q60 141 32 134 Z'} fill={trousers}/>:
     <path d="M44 112 L76 112 L78 124 L42 124 Z" fill={trousers}/>)}
    {skirt&&!dress&&[50,60,70].map(x=><line key={x} x1={x} y1="116" x2={x+(x-60)*.35} y2={bottom==='longskirt'?140:134} stroke={darken(trousers,.14)} strokeWidth="1.1"/>)}
    {['cargo'].includes(bottom)&&<path d="M44 122h8v9h-8zm24 0h8v9h-8z" fill={darken(trousers,.2)}/>}
    {dress&&<path d="M41 108 L79 108 L90 136 Q60 143 30 136 Z" fill={shirt}/>}
    {dress&&patternFill&&<path d="M41 108 L79 108 L90 136 Q60 143 30 136 Z" fill={patternFill}/>}
    {value.outer==='apron'&&!pajamas&&<path d="M45 100 L75 100 L78 136 Q60 140 42 136 Z" fill={outerColor}/>}
   </>}
   {/* Arms */}
   {[[30,-1],[90,1]].map(([x,side])=><g key={x}>
    <rect x={x-6} y="92" width="12" height="30" rx="6" fill={shortSleeves&&sleeves===shirt?skin:sleeves} transform={`rotate(${side*-8} ${x} 94)`}/>
    {shortSleeves&&sleeves===shirt&&<rect x={x-7} y="91" width="14" height={top==='blouse'?13:11} rx={top==='blouse'?7:5.5} fill={patternFill?lighten(shirt,.05):shirt} transform={`rotate(${side*-8} ${x} 94)`}/>}
    {outer==='puffer'&&[100,108].map(y=><line key={y} x1={x-6} y1={y} x2={x+6} y2={y+side*-1.6} stroke={darken(outerColor,.15)} strokeWidth="1.2"/>)}
    {side===-1&&value.wrist==='watch'&&<><rect x="20" y="113" width="13" height="6" rx="2" fill="#535865"/><circle cx="25" cy="116" r="3.5" fill="#e3bd74"/></>}
    {side===1&&value.wrist==='bracelet'&&<rect x="87" y="114" width="13" height="4" rx="2" fill={GOLD}/>}
    {side===1&&value.wrist==='beads'&&[88,91.5,95,98.5].map((bx,i)=><circle key={bx} cx={bx} cy="116" r="2" fill={['#e8a9b5','#a6d4bf','#f1dc94','#94c2ec'][i]}/>)}
    <circle cx={x+side*4} cy="121" r="5.5" fill={skin}/>
   </g>)}
   {/* Body */}
   <path d={torso} fill={outer==='puffer'?outerColor:`url(#${id}-shirt)`}/>
   {patternFill&&outer!=='puffer'&&<path d={torso} fill={patternFill}/>}
   <path d="M37 112 Q60 118 83 112 L84 118 Q60 124 36 118 Z" fill={darken(outer==='puffer'?outerColor:shirt,.08)}/>
   {(top==='knit'||pajamas)&&outer==='none'&&<><rect x="52" y="92" width="16" height="9" rx="4" fill={lighten(shirt,.25)}/>
    {[44,52,60,68,76].map(x=><line key={x} x1={x} y1="114" x2={x} y2="119" stroke={darken(shirt,.18)} strokeWidth="1.2"/>)}</>}
   {['jacket','cardigan'].includes(top)&&<path d="M48 89 L60 100 L72 89 M60 100 V117" fill="none" stroke={darken(shirt,.25)} strokeWidth="2.1"/>}
   {top==='cardigan'&&[105,110,115].map(y=><circle key={y} cx="61" cy={y} r="1.3" fill={CREAM}/>)}
   {top==='hoodie'&&[54,66].map(x=><line key={x} x1={x} y1="92" x2={x+(x<60?-1:1)} y2="106" stroke={CREAM} strokeWidth="1.8" strokeLinecap="round"/>)}
   {top==='tee'&&<path d="M52 89 Q60 96 68 89" fill="none" stroke={darken(shirt,.18)} strokeWidth="1.6"/>}
   {['shirt','polo'].includes(top)&&<><path d="M50 87 L60 95 L56 99Z M70 87 L60 95 L64 99Z" fill={lighten(shirt,.3)}/>
    {(top==='shirt'?[101,107,113]:[100,104]).map(y=><circle key={y} cx="60" cy={y} r="1.2" fill={darken(shirt,.3)}/>)}</>}
   {top==='turtleneck'&&<rect x="49" y="83" width="22" height="9" rx="4.5" fill={darken(shirt,.06)}/>}
   {top==='blouse'&&<path d="M48 88 Q53 96 60 91 Q67 96 72 88 Q66 86 60 88 Q54 86 48 88Z" fill={CREAM}/>}
   {top==='vest'&&<><path d="M51 87 L60 101 L69 87Z" fill={CREAM}/><path d="M57 88 L60 95 L63 88Z" fill="#8a4a58"/></>}
   {top==='overalls'&&<><path d="M46 100 L74 100 L76 118 L44 118Z" fill={trousers}/><path d="M46 100 L42 87 M74 100 L78 87" stroke={trousers} strokeWidth="3.4" strokeLinecap="round"/>
    <circle cx="48" cy="101" r="1.6" fill={GOLD}/><circle cx="72" cy="101" r="1.6" fill={GOLD}/><rect x="54" y="104" width="12" height="7" rx="2" fill={darken(trousers,.12)}/></>}
   {dress&&<path d="M40 108 Q60 113 80 108" stroke={darken(shirt,.15)} strokeWidth="1.6" fill="none"/>}
   {value.pajamas==='moon'&&[[45,104],[71,99],[62,112]].map(([x,y])=><path key={x} d={`M${x} ${y-3} a4 4 0 1 0 3 6 a3 3 0 1 1 -3 -6`} fill="#fff6de" opacity=".85"/>)}
   {value.pajamas==='leaf'&&[[46,103],[70,100],[60,112]].map(([x,y])=><path key={x} d={`M${x-3} ${y+2} Q${x} ${y-5} ${x+4} ${y-3} Q${x+2} ${y+3} ${x-3} ${y+2}`} fill="#eef6e4" opacity=".9"/>)}
   {value.pajamas==='stars'&&[[45,103],[70,99],[61,112]].map(([x,y])=><path key={x} d={star(x,y,3.6)} fill="#fff3c4" opacity=".9"/>)}
   {value.pajamas==='hearts'&&[[46,103],[70,100],[60,112]].map(([x,y])=><path key={x} d={heart(x,y,3.2)} fill="#fff0f3" opacity=".9"/>)}
   {value.pajamas==='catsuit'&&<><ellipse cx="60" cy="106" rx="11" ry="9" fill={lighten(shirt,.45)}/>{[[-1,0],[1,0]].map(([s])=><path key={s} d={`M${60+s*24} 98 l${s*-5} 3`} stroke={darken(shirt,.2)} strokeWidth="1.6" strokeLinecap="round"/>)}</>}
   {['coat','raincoat','denim'].includes(outer)&&<><path d="M38 96 Q38 86 50 86 L55 118 Q46 121 36 118Z" fill={outerColor}/><path d="M82 96 Q82 86 70 86 L65 118 Q74 121 84 118Z" fill={outerColor}/>
    <path d="M50 86 L56 98 L52 101Z M70 86 L64 98 L68 101Z" fill={darken(outerColor,.18)}/>
    {outer==='denim'&&<><rect x="41" y="98" width="8" height="5" rx="1.5" fill={darken(outerColor,.15)}/><rect x="71" y="98" width="8" height="5" rx="1.5" fill={darken(outerColor,.15)}/></>}
    {outer!=='denim'&&[103,111].map(y=><circle key={y} cx="52" cy={y} r="1.5" fill={darken(outerColor,.3)}/>)}</>}
   {outer==='puffer'&&<>{[97,104,111].map(y=><path key={y} d={`M38 ${y} Q60 ${y+4} 82 ${y}`} stroke={darken(outerColor,.15)} strokeWidth="1.3" fill="none"/>)}<line x1="60" y1="88" x2="60" y2="119" stroke={darken(outerColor,.25)} strokeWidth="1.4"/>
    <path d="M47 86 Q60 92 73 86 L73 90 Q60 96 47 90Z" fill={lighten(outerColor,.12)}/></>}
   {value.outer==='apron'&&!pajamas&&<><path d="M46 92 L74 92 L75 112 L45 112Z" fill={outerColor}/><path d="M48 92 Q60 82 72 92" stroke={outerColor} strokeWidth="2" fill="none"/>
    <rect x="53" y="103" width="14" height="7" rx="2" fill={darken(outerColor,.08)}/><path d="M55 97 a2.4 2.4 0 1 1 4.8 0" fill="none" stroke="#d98f86" strokeWidth="1.1"/></>}
   {['backpack','catpack'].includes(value.back)&&<path d="M45 88 L44 113 M75 88 L76 113" stroke={darken(value.back==='catpack'?'#e9a56f':'#7f8f86',.15)} strokeWidth="3.4" strokeLinecap="round"/>}
   {value.back==='tote'&&<><path d="M44 88 L84 116" stroke="#cdb894" strokeWidth="2.6" strokeLinecap="round"/><rect x="80" y="112" width="18" height="18" rx="3" fill="#e3d3b2"/><path d={heart(89,121,3)} fill="#d98f86"/></>}
   {/* Neck */}
   {value.neck==='scarf'&&<><path d="M40 88 Q60 98 80 88 L80 95 Q60 105 40 95 Z" fill={lighten(shirt,.34)}/><rect x="64" y="94" width="8" height="18" rx="3" fill={lighten(shirt,.28)} transform="rotate(-12 68 94)"/></>}
   {value.neck==='pendant'&&<><path d="M50 89 L60 100 L70 89" fill="none" stroke="#c6a172" strokeWidth="1.4"/><circle cx="60" cy="102" r="3" fill="#e5bd6f"/></>}
   {value.neck==='pearls'&&[48,51.5,55.5,60,64.5,68.5,72].map((x,i)=><circle key={x} cx={x} cy={90+Math.sin(i/6*Math.PI)*6} r="1.9" fill="#fbf6ec" stroke="#d9cdbb" strokeWidth=".5"/>)}
   {value.neck==='bandana'&&<><path d="M47 88 L73 88 L60 101Z" fill="#c9636f"/>{[[55,91],[64,91],[60,96]].map(([x,y])=><circle key={x+y} cx={x} cy={y} r="1" fill="#fff"/>)}</>}
   {value.neck==='bowtie'&&<><path d="M51 88 L59 92 L51 96Z M69 88 L61 92 L69 96Z" fill="#a8495d"/><circle cx="60" cy="92" r="2.2" fill="#8a3a4c"/></>}
  </g>
  <g transform={`translate(0 ${headLift}) translate(60 58) scale(${headScale[0]} ${headScale[1]}) translate(-60 -58)`}>
   {/* Head */}
   <ellipse cx="27" cy="60" rx="6" ry="7.5" fill={skin}/><ellipse cx="93" cy="60" rx="6" ry="7.5" fill={skin}/>
   {value.faceShape==='heart'&&<path d="M34 70 Q44 92 60 94 Q76 92 86 70Z" fill={skin}/>}
   {value.faceShape==='square'&&<path d="M29 60 L30 78 Q33 89 46 90 L74 90 Q87 89 90 78 L91 60Z" fill={skin}/>}
   {value.faceShape==='chubby'&&<><circle cx="35" cy="72" r="11" fill={skin}/><circle cx="85" cy="72" r="11" fill={skin}/></>}
   <ellipse cx="60" cy="58" rx="34" ry="31" fill={`url(#${id}-face)`}/>
   {value.ears!=='none'&&[26,94].map(x=>value.ears==='hoops'?<circle key={x} cx={x} cy="71" r="3.6" fill="none" stroke={GOLD} strokeWidth="1.5"/>:
    value.ears==='stars'?<path key={x} d={star(x,70,3.4)} fill="#f0c95e"/>:['studs','pearls'].includes(value.ears)&&<circle key={x} cx={x} cy="69" r="2.6" fill={value.ears==='pearls'?'#fbf6ec':GOLD} stroke={value.ears==='pearls'?'#d9cdbb':'none'} strokeWidth=".6"/>)}
   {/* Front hair and fringe */}
   {hair==='bald'&&<ellipse cx="48" cy="36" rx="9" ry="4" fill="#fff" opacity=".22" transform="rotate(-18 48 36)"/>}
   {front?.map((d,i)=><path key={i} d={d} fill={i&&hair==='sweep'?lighten(hairColor,.08):i&&['pixie','sidepart'].includes(hair)?lighten(hairColor,.07):hairFill}/>)}
   {hair==='bob'&&<path d="M36 44 L84 44 L84 47 L36 47 Z" fill={darken(hairColor,.08)}/>}
   {hair==='bun'&&<rect x="49" y="26" width="22" height="5" rx="2.5" fill={lighten(shirt,.23)}/>}
   {hair==='curls'&&<><path d="M27 58 Q25 28 60 26 Q95 28 93 58 Z" fill={hairFill}/>
    {CURLS.map(([x,y],i)=><circle key={x} cx={x} cy={y} r="8" fill={lighten(hairColor,.05*(i%3))}/>)}</>}
   {hair==='afro'&&!hatted&&[[30,40],[42,30],[56,26],[70,27],[82,32],[91,44]].map(([x,y])=><circle key={x} cx={x} cy={y} r="9" fill={lighten(hairColor,.05)} opacity=".7"/>)}
   {hair==='mohawk'&&!hatted&&<path d="M51 41 Q50 14 60 6 Q70 14 69 41 Q60 36 51 41Z" fill={hairFill}/>}
   {hair==='undercut'&&<path d="M27 54 Q28 40 36 36 L36 48 Q31 50 27 54Z M93 54 Q92 40 84 36 L84 48 Q89 50 93 54Z" fill={darken(hairColor,.18)} opacity=".6"/>}
   {/* Brows, eyes, cheeks, nose, mouth */}
   {[[47,-1],[73,1]].map(([x,side])=><g key={x}>
    {['shadow','glitter'].includes(value.makeup)&&<ellipse cx={x+side*.6} cy="56.5" rx="8" ry="5" fill={value.makeup==='glitter'?'#b9a6dc':'#e5a0a6'} opacity=".6"/>}
    <g transform={`translate(${x} 61) scale(${eyeScale}) translate(${-x} -61)`}>
     <g transform={value.eyeShape==='almond'?`rotate(${side*-8} ${x} 61)`:undefined}>
      <ellipse cx={x} cy="61" rx={pupil[0]} ry={pupil[1]} fill="#fff7eb"/>
      <ellipse cx={x} cy="61.8" rx="4.6" ry={value.eyeShape==='almond'?4.8:5.8} fill={eyes}/>
      <ellipse cx={x} cy="62.2" rx="2.4" ry={value.eyeShape==='almond'?3.4:4.1} fill="#34272c"/>
      <circle cx={x-1.6} cy="58.8" r={value.eyeShape==='sparkle'?2.1:1.5} fill="#fff"/>
      {value.eyeShape==='sparkle'&&<><circle cx={x+1.8} cy="64" r=".9" fill="#fff"/><path d={star(x+side*5.4,55.4,1.8)} fill="#fff6c8"/></>}
      {value.eyeShape==='sleepy'&&<path d={`M${x-7} 60 Q${x} 51 ${x+7} 60 L${x+7} 53 L${x-7} 53Z`} fill={skin}/>}
      {value.eyeShape==='sleepy'&&<path d={`M${x-6.6} 59.6 Q${x} 56.6 ${x+6.6} 59.6`} stroke="#4a3438" strokeWidth="1.3" fill="none"/>}
      {value.makeup==='liner'&&<path d={`M${x-side*6} ${value.eyeShape==='sleepy'?59.4:57} Q${x} ${value.eyeShape==='sleepy'?56.5:53.6} ${x+side*6.3} 57.6 L${x+side*9} 55.4`} stroke="#2d2328" strokeWidth="1.5" fill="none" strokeLinecap="round"/>}
      {value.makeup==='lashes'&&[0,1,2].map(i=><path key={i} d={`M${x+side*(3+i*1.8)} ${55.6+i*1.3} l${side*2.4} ${-1.8+i*.4}`} stroke="#2d2328" strokeWidth="1.2" strokeLinecap="round"/>)}
      {value.makeup==='glitter'&&[[-3,53.8],[4,54.6]].map(([dx,y])=><circle key={dx} cx={x+dx*side} cy={y} r=".8" fill="#fff"/>)}
     </g>
    </g>
    <path d={`M${x-6} ${50+browLift+(side<0?browTilt*.4:0)} Q${x} ${47+browLift-browTilt*.5} ${x+6} ${50+browLift+(side>0?browTilt*.4:0)}`} stroke={brow} strokeWidth={browWidth} fill="none" strokeLinecap="round"/>
    {value.cheeks!=='none'&&<ellipse cx={x+side*2} cy="71" rx={value.cheeks==='rosy'?7:5.5} ry={value.cheeks==='rosy'?3.8:3} fill={blush} opacity=".75"/>}
    {({light:[[-2,68.6],[2,69.6],[0,72]],many:[[-4,68],[0,69.5],[4,68],[-2,72],[2,72.4],[6,71]]}[value.freckles]||[]).map(([dx,y])=>
     <circle key={dx+'-'+y} cx={x+side*2+dx} cy={y} r=".85" fill={darken(skin,.3)} opacity=".7"/>)}
   </g>)}
   {value.mole!=='none'&&<circle cx={{cheek:80,lip:67,eye:80}[value.mole]} cy={{cheek:74,lip:75.6,eye:67}[value.mole]} r="1.1" fill="#5a3b35"/>}
   {value.nose==='button'&&<ellipse cx="60" cy="67" rx="2.4" ry="1.8" fill={lighten(skin,.05)} stroke={darken(skin,.12)} strokeWidth=".6"/>}
   {value.nose==='tiny'&&<ellipse cx="60" cy="67.4" rx="1.4" ry="1.1" fill={darken(skin,.1)}/>}
   {value.nose==='pointy'&&<path d="M60.4 63 Q63 67 62 69 Q60 69.6 58.6 68.8" fill="none" stroke={darken(skin,.18)} strokeWidth="1.1" strokeLinecap="round"/>}
   {value.nose==='snub'&&<><ellipse cx="60" cy="67" rx="3.2" ry="2.2" fill={lighten(skin,.06)} stroke={darken(skin,.12)} strokeWidth=".6"/><circle cx="58.8" cy="67.8" r=".6" fill={darken(skin,.3)}/><circle cx="61.2" cy="67.8" r=".6" fill={darken(skin,.3)}/></>}
   {['stubble','full','short'].includes(value.beard)&&<path d="M33 67 Q42 78 51 74 Q60 68 69 74 Q78 78 87 67 Q80 90 60 90 Q40 90 33 67Z"
    fill={value.beard==='stubble'?mix(skin,beardPaint,.46):beardPaint} opacity={value.beard==='short'?.82:1} transform={value.beard==='short'?'translate(60 67) scale(.9 .78) translate(-60 -67)':undefined}/>}
   {value.beard==='goatee'&&<path d="M53 78 Q60 75 67 78 Q66 88 60 89 Q54 88 53 78Z" fill={beardPaint}/>}
   {['mustache','full','goatee','short'].includes(value.beard)&&<path d="M60 70 Q53 66 49 73 Q54 76 60 72 Q66 76 71 73 Q67 66 60 70Z" fill={beardPaint}/>}
   {value.beard==='handlebar'&&<path d="M60 70 Q53 66 48 72 Q45 72 45 68 Q44 75 50 75 Q55 75 60 72 Q65 75 70 75 Q76 75 75 68 Q75 72 72 72 Q67 66 60 70Z" fill={beardPaint}/>}
   {value.face==='smile'&&<path d="M55 73 Q60 78 65 73" stroke={mouth} strokeWidth={lips?2.6:2} fill="none" strokeLinecap="round"/>}
   {value.face==='calm'&&<path d="M56.5 74 L63.5 74" stroke={mouth} strokeWidth={lips?2.6:2} strokeLinecap="round"/>}
   {value.face==='curious'&&<ellipse cx="60" cy="74.5" rx="2.4" ry="3" fill={lips||'#9b5960'}/>}
   {value.face==='grin'&&<><path d="M53.5 72 Q60 73 66.5 72 Q65.5 80 60 80 Q54.5 80 53.5 72Z" fill={darken(mouth,.15)}/><path d="M55 72.6 Q60 73.4 65 72.6 L64.6 74.4 Q60 75 55.4 74.4Z" fill="#fff"/>
    <ellipse cx="60" cy="78" rx="3" ry="1.6" fill="#e58a95"/></>}
   {value.face==='cat'&&<path d="M54 72.6 Q57 76.4 60 73 Q63 76.4 66 72.6" stroke={mouth} strokeWidth={lips?2.4:1.9} fill="none" strokeLinecap="round" strokeLinejoin="round"/>}
   {value.face==='tongue'&&<><path d="M55 73 Q60 77 65 73" stroke={mouth} strokeWidth={lips?2.6:2} fill="none" strokeLinecap="round"/><path d="M58.4 75.2 Q58.4 79.4 61 79.4 Q63.4 79.4 63.2 75.4Z" fill="#e58a95"/></>}
   {value.face==='shy'&&<path d="M57 74.4 Q60 76.4 63 74.4" stroke={mouth} strokeWidth={lips?2.4:1.8} fill="none" strokeLinecap="round"/>}
   {value.pajamas==='catsuit'&&!hatted&&<><path d="M23 66 Q19 22 60 20 Q101 22 97 66 Q94 46 84 41 Q60 33 36 41 Q26 46 23 66Z" fill={darken(shirt,.06)}/>
    <path d="M28 36 L26 10 L47 25Z M92 36 L94 10 L73 25Z" fill={darken(shirt,.06)}/><path d="M31 30 L30 17 L41 25Z M89 30 L90 17 L79 25Z" fill="#f2c1b6"/></>}
   {/* Headband slot: only without a hat (a hat replaces it). */}
   {!hatted&&value.headband==='ribbon'&&<path d="M41 39 Q21 24 25 42 Q28 49 41 39 Q54 51 56 36 Q54 27 41 39Z" fill={lighten(shirt,.36)}/>}
   {!hatted&&value.headband==='catears'&&<><path d="M30 44 Q34 18 60 17 Q86 18 90 44" stroke="#4f4450" strokeWidth="3" fill="none"/>
    <path d="M31 30 L30 8 L48 21Z M89 30 L90 8 L72 21Z" fill="#4f4450"/><path d="M34 26 L34 15 L44 22Z M86 26 L86 15 L76 22Z" fill="#f1b9c3"/></>}
   {!hatted&&value.headband==='flowers'&&[[29,44,'#f4b5c4'],[37,33,'#fff1b0'],[48,26,'#c7e3f2'],[60,24,'#f4b5c4'],[72,26,'#fff1b0'],[83,33,'#c7e3f2'],[91,44,'#f4b5c4']].map(([x,y,c])=>
    <g key={x}><circle cx={x} cy={y} r="5" fill={c}/><circle cx={x} cy={y} r="1.8" fill="#e7b150"/></g>)}
   {!hatted&&value.headband==='headphones'&&<><path d="M25 58 Q22 16 60 14 Q98 16 95 58" stroke="#5f6070" strokeWidth="4" fill="none"/>
    <rect x="17" y="50" width="12" height="20" rx="6" fill="#e58f8f"/><rect x="91" y="50" width="12" height="20" rx="6" fill="#e58f8f"/></>}
   {!hatted&&value.headband==='clip'&&<path d={star(36,40,5.5)} fill="#f0c95e" stroke="#d8a93e" strokeWidth=".6"/>}
   {/* Hat */}
   {hat==='beanie'&&<><path d="M25 50 Q25 16 60 15 Q95 16 95 50 Z" fill={hatShade}/><rect x="24" y="44" width="72" height="9" rx="4.5" fill={lighten(hatShade,.12)}/>
    {[32,40,48,56,64,72,80,88].map(x=><line key={x} x1={x} y1="45" x2={x} y2="52" stroke={darken(hatShade,.12)} strokeWidth="1"/>)}<circle cx="60" cy="13" r="7" fill={lighten(hatShade,.23)}/></>}
   {hat==='kitty'&&<><path d="M28 34 L27 10 L46 22Z M92 34 L93 10 L74 22Z" fill={hatShade}/><path d="M31 28 L31 16 L41 23Z M89 28 L89 16 L79 23Z" fill="#f1b9c3"/>
    <path d="M25 50 Q25 16 60 15 Q95 16 95 50 Z" fill={hatShade}/><rect x="24" y="44" width="72" height="9" rx="4.5" fill={lighten(hatShade,.12)}/></>}
   {hat==='cap'&&<><path d="M26 48 Q26 18 60 17 Q94 18 94 48 Z" fill={hatShade}/><path d="M28 46 Q60 40 98 47 Q104 51 96 53 Q60 49 28 52 Z" fill={lighten(hatShade,.15)}/><circle cx="60" cy="18" r="2.6" fill={lighten(hatShade,.2)}/></>}
   {hat==='beret'&&<><ellipse cx="56" cy="30" rx="38" ry="15" fill={hatShade} transform="rotate(-8 56 30)"/><path d="M28 40 Q60 30 90 38 L90 42 Q60 35 28 45Z" fill={darken(hatShade,.12)}/><rect x="56" y="12" width="3" height="6" rx="1.5" fill={darken(hatShade,.15)}/></>}
   {hat==='bucket'&&<><path d="M30 44 Q30 16 60 15 Q90 16 90 44 Z" fill={hatShade}/><path d="M22 52 L30 40 L90 40 L98 52 Q60 58 22 52Z" fill={lighten(hatShade,.1)}/><path d="M30 41 L90 41" stroke={darken(hatShade,.16)} strokeWidth="2"/></>}
   {hat==='sunhat'&&<><ellipse cx="60" cy="43" rx="50" ry="10" fill={hatShade}/><path d="M33 44 Q33 15 60 14 Q87 15 87 44 Z" fill={lighten(hatShade,.05)}/>
    <path d="M33 38 Q60 43 87 38 L87 43 Q60 48 33 43Z" fill={color('hatColor')?lighten(shirt,.2):'#d98f86'}/></>}
   {hat==='crown'&&<><path d="M44 30 L42 14 L51 22 L60 10 L69 22 L78 14 L76 30Z" fill="#e3bd6a" stroke="#c49a46" strokeWidth=".8"/><circle cx="60" cy="24" r="2.2" fill="#d98f86"/></>}
   {value.glasses!=='none'&&<g fill={value.glasses==='sun'?'#3a3440':value.glasses==='heart'?'#f2a7b7':'none'} fillOpacity={value.glasses==='heart'?.55:1} stroke={value.glasses==='heart'?'#c45d78':WIRE} strokeWidth="1.9">
    {value.glasses==='round'&&<><circle cx="47" cy="61" r="9"/><circle cx="73" cy="61" r="9"/></>}
    {value.glasses==='oval'&&<><ellipse cx="47" cy="61.5" rx="10" ry="7"/><ellipse cx="73" cy="61.5" rx="10" ry="7"/></>}
    {value.glasses==='square'&&<><rect x="37.5" y="54.5" width="19" height="14" rx="3"/><rect x="63.5" y="54.5" width="19" height="14" rx="3"/></>}
    {value.glasses==='cateye'&&<><path d="M36 55 Q47 54 56 57 Q56 68 47 68 Q38 68 36 55Z"/><path d="M84 55 Q73 54 64 57 Q64 68 73 68 Q82 68 84 55Z"/></>}
    {value.glasses==='sun'&&<><rect x="37" y="55" width="20" height="13" rx="6"/><rect x="63" y="55" width="20" height="13" rx="6"/></>}
    {value.glasses==='heart'&&<><path d={heart(47,61,8)}/><path d={heart(73,61,8)}/></>}
    <path d="M56 60 Q60 58 64 60" fill="none"/>
   </g>}
   {value.glasses==='sun'&&<><path d="M41 58 L45 57" stroke="#fff" strokeWidth="1.6" opacity=".6" strokeLinecap="round"/><path d="M67 58 L71 57" stroke="#fff" strokeWidth="1.6" opacity=".6" strokeLinecap="round"/></>}
  </g>
 </svg>
}
