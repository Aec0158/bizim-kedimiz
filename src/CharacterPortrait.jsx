// A flat drawing of the same chibi the house builds in 3D (player_avatar.gd): hair style and
// colour, skin, eyes, brows, expression, top, bottom, shoes, pajamas, glasses, hat and accessory.
// Pure SVG, so the welcome screen, the home prompt and the editor need no engine.
import {useId} from 'react'
import {defaultAvatar,optionColor} from './characterModel.js'

function mix(hex,target,amount){
 const parse=value=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16))
 const a=parse(hex),b=parse(target)
 return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*amount).toString(16).padStart(2,'0')).join('')
}
const lighten=(hex,amount)=>mix(hex,'#ffffff',amount)
const darken=(hex,amount)=>mix(hex,'#000000',amount)
const WIRE='#7b5960',GOLD='#d7b070'

export default function CharacterPortrait({look,size=120,bust=false,title,className=''}){
 const id=useId().replace(/:/g,'')
 const value={...defaultAvatar(),...look}
 const skin=optionColor('skin',value.skin)||'#f2c5a7'
 const hairColor=optionColor('hairColor',value.hairColor)||'#5b3d37'
 const eyes=optionColor('eyes',value.eyes)||'#7b5443'
 const pajamas=value.pajamas!=='none'
 const shirt=pajamas?optionColor('pajamas',value.pajamas):optionColor('topColor',value.topColor)||'#af6976'
 const trousers=pajamas?darken(shirt,.1):optionColor('bottom',value.bottom)||'#62738a'
 const shoes=optionColor('shoes',value.shoes)||'#ebe0cc'
 const skirt=!pajamas&&value.bottom==='skirt'
 const shorts=!pajamas&&value.bottom==='shorts'
 const tee=!pajamas&&value.top==='tee'
 const hoodie=!pajamas&&value.top==='hoodie'
 const blush=mix(skin,'#d7867d',value.gender==='male'?.22:.45)
 const brow=darken(hairColor,.18)
 const hatShade=darken(shirt,.14)
 const browTilt={soft:3,straight:0,arched:6}[value.brows]??3
 const viewBox=bust?'14 2 92 104':'0 0 120 160'
 const height=bust?size*104/92:size*160/120
 return <svg className={`character-portrait ${className}`} width={size} height={height} viewBox={viewBox} role={title?'img':undefined}
  aria-label={title} aria-hidden={title?undefined:'true'} focusable="false">
  <defs>
   <radialGradient id={`${id}-face`} cx="45%" cy="38%" r="70%"><stop offset="0" stopColor={lighten(skin,.18)}/><stop offset="1" stopColor={skin}/></radialGradient>
   <linearGradient id={`${id}-shirt`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={lighten(shirt,.1)}/><stop offset="1" stopColor={darken(shirt,.06)}/></linearGradient>
  </defs>
  {!bust&&<ellipse cx="60" cy="153" rx="31" ry="5" fill="#3a282c" opacity=".13"/>}
  {/* Hair that falls behind the head and shoulders. */}
  {value.hair==='bob'&&<path d="M24 56 Q22 88 32 94 L88 94 Q98 88 96 56 Z" fill={darken(hairColor,.06)}/>}
  {value.hair==='braid'&&[0,1,2,3,4].map(i=><ellipse key={i} cx={87+i*2} cy={63+i*7} rx={9-i} ry="6" fill={i%2?lighten(hairColor,.1):hairColor}/>)}
  {value.hair==='bun'&&<><circle cx="60" cy="16" r="15" fill={hairColor}/><circle cx="55" cy="12" r="5" fill={lighten(hairColor,.14)} opacity=".6"/></>}
  {value.hair==='curls'&&[[25,70],[95,70],[23,56],[97,56],[29,82],[91,82]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="9" fill={darken(hairColor,.05)}/>)}
  {hoodie&&<path d="M36 84 Q60 70 84 84 L80 98 L40 98 Z" fill={darken(shirt,.12)}/>}
  {/* Legs, shoes */}
  {!bust&&<>
   {[46,66].map(x=><g key={x}>
    <rect x={x} y="118" width="12" height="28" rx="6" fill={shorts||skirt?skin:lighten(trousers,.04)}/>
    {shorts&&<rect x={x-1} y="117" width="14" height="12" rx="5" fill={trousers}/>}
    <ellipse cx={x+6} cy="147" rx="9" ry="5.5" fill={shoes}/>
    <path d={`M${x-3} 149 Q${x+6} 153 ${x+15} 149`} stroke="#ede2d0" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
   </g>)}
   {skirt?<path d="M43 112 L77 112 L88 134 Q60 141 32 134 Z" fill={trousers}/>:<path d="M44 112 L76 112 L78 124 L42 124 Z" fill={trousers}/>}
   {!pajamas&&value.bottom==='cargo'&&<path d="M44 122h8v9h-8zm24 0h8v9h-8z" fill={darken(trousers,.2)}/>}
  </>}
  {/* Arms */}
  {[[30,-1],[90,1]].map(([x,side])=><g key={x}>
   <rect x={x-6} y="92" width="12" height="30" rx="6" fill={tee?skin:shirt} transform={`rotate(${side*-8} ${x} 94)`}/>
   {tee&&<rect x={x-7} y="91" width="14" height="11" rx="5.5" fill={shirt} transform={`rotate(${side*-8} ${x} 94)`}/>}
   {side===-1&&value.accessory==='watch'&&<><rect x="20" y="113" width="13" height="6" rx="2" fill="#535865"/><circle cx="25" cy="116" r="3.5" fill="#e3bd74"/></>}
   <circle cx={x+side*4} cy="121" r="5.5" fill={skin}/>
  </g>)}
  {/* Body */}
  <path d="M38 96 Q38 86 60 86 Q82 86 82 96 L84 118 Q60 124 36 118 Z" fill={`url(#${id}-shirt)`}/>
  <path d="M37 112 Q60 118 83 112 L84 118 Q60 124 36 118 Z" fill={darken(shirt,.08)}/>
  {(value.top==='knit'||pajamas)&&<><rect x="52" y="92" width="16" height="9" rx="4" fill={lighten(shirt,.25)}/>
   {[44,52,60,68,76].map(x=><line key={x} x1={x} y1="114" x2={x} y2="119" stroke={darken(shirt,.18)} strokeWidth="1.2"/>)}</>}
  {!pajamas&&['jacket','cardigan'].includes(value.top)&&<path d="M48 89 L60 100 L72 89 M60 100 V117" fill="none" stroke={darken(shirt,.25)} strokeWidth="2.1"/>}
  {!pajamas&&value.top==='cardigan'&&[105,110,115].map(y=><circle key={y} cx="61" cy={y} r="1.3" fill="#eee4d0"/>)}
  {hoodie&&[54,66].map(x=><line key={x} x1={x} y1="92" x2={x+(x<60?-1:1)} y2="106" stroke="#eee4d0" strokeWidth="1.8" strokeLinecap="round"/>)}
  {tee&&<path d="M52 89 Q60 96 68 89" fill="none" stroke={darken(shirt,.18)} strokeWidth="1.6"/>}
  {value.pajamas==='moon'&&[[45,104],[71,99],[62,112]].map(([x,y])=><path key={x} d={`M${x} ${y-3} a4 4 0 1 0 3 6 a3 3 0 1 1 -3 -6`} fill="#fff6de" opacity=".85"/>)}
  {value.pajamas==='leaf'&&[[46,103],[70,100],[60,112]].map(([x,y])=><path key={x} d={`M${x-3} ${y+2} Q${x} ${y-5} ${x+4} ${y-3} Q${x+2} ${y+3} ${x-3} ${y+2}`} fill="#eef6e4" opacity=".9"/>)}
  {value.accessory==='scarf'&&<><path d="M40 88 Q60 98 80 88 L80 95 Q60 105 40 95 Z" fill={lighten(shirt,.34)}/><rect x="64" y="94" width="8" height="18" rx="3" fill={lighten(shirt,.28)} transform="rotate(-12 68 94)"/></>}
  {value.accessory==='pendant'&&<><path d="M50 89 L60 100 L70 89" fill="none" stroke="#c6a172" strokeWidth="1.4"/><circle cx="60" cy="102" r="3" fill="#e5bd6f"/></>}
  {/* Head */}
  <ellipse cx="27" cy="60" rx="6" ry="7.5" fill={skin}/><ellipse cx="93" cy="60" rx="6" ry="7.5" fill={skin}/>
  {value.accessory==='earrings'&&<><circle cx="26" cy="69" r="2.6" fill={GOLD}/><circle cx="94" cy="69" r="2.6" fill={GOLD}/></>}
  <ellipse cx="60" cy="58" rx="34" ry="31" fill={`url(#${id}-face)`}/>
  {/* Front hair and fringe */}
  {value.hair==='sweep'&&<path d="M26 58 Q24 26 60 25 Q96 26 94 58 Q90 44 82 40 Q64 50 38 40 Q31 46 26 58 Z" fill={hairColor}/>}
  {value.hair==='sweep'&&<path d="M38 40 Q52 30 82 40 Q60 38 44 54 Q40 48 38 40 Z" fill={lighten(hairColor,.08)}/>}
  {value.hair==='bob'&&<path d="M25 64 Q22 26 60 25 Q98 26 95 64 L90 64 Q88 46 84 44 L36 44 Q32 46 30 64 Z" fill={hairColor}/>}
  {value.hair==='bob'&&<path d="M36 44 L84 44 L84 47 L36 47 Z" fill={darken(hairColor,.08)}/>}
  {value.hair==='bun'&&<path d="M26 58 Q24 27 60 26 Q96 27 94 58 Q86 40 60 38 Q34 40 26 58 Z" fill={hairColor}/>}
  {value.hair==='bun'&&<rect x="49" y="26" width="22" height="5" rx="2.5" fill={lighten(shirt,.23)}/>}
  {value.hair==='curls'&&<><path d="M27 58 Q25 28 60 26 Q95 28 93 58 Z" fill={hairColor}/>
   {[[34,42],[44,36],[55,34],[66,34],[77,37],[86,43]].map(([x,y],i)=><circle key={x} cx={x} cy={y} r="8" fill={lighten(hairColor,.05*(i%3))}/>)}</>}
  {value.hair==='buzz'&&<path d="M27 52 Q32 27 60 27 Q88 27 93 52 Q60 39 27 52Z" fill={hairColor}/>}
  {value.hair==='quiff'&&<path d="M26 55 Q27 30 43 31 Q48 15 75 20 Q71 24 78 27 Q94 33 94 56 Q82 41 73 38 Q49 46 35 39 Z" fill={hairColor}/>}
  {value.hair==='braid'&&<path d="M26 58 Q25 26 60 26 Q93 25 94 57 Q80 47 73 39 Q52 54 31 48 Z" fill={hairColor}/>}
  {value.accessory==='ribbon'&&<path d="M41 39 Q21 24 25 42 Q28 49 41 39 Q54 51 56 36 Q54 27 41 39Z" fill={lighten(shirt,.36)}/>}
  {/* Hat */}
  {value.hat==='beanie'&&<><path d="M25 50 Q25 16 60 15 Q95 16 95 50 Z" fill={hatShade}/><rect x="24" y="44" width="72" height="9" rx="4.5" fill={lighten(hatShade,.12)}/>
   {[32,40,48,56,64,72,80,88].map(x=><line key={x} x1={x} y1="45" x2={x} y2="52" stroke={darken(hatShade,.12)} strokeWidth="1"/>)}<circle cx="60" cy="13" r="7" fill={lighten(hatShade,.23)}/></>}
  {value.hat==='cap'&&<><path d="M26 48 Q26 18 60 17 Q94 18 94 48 Z" fill={hatShade}/><path d="M28 46 Q60 40 98 47 Q104 51 96 53 Q60 49 28 52 Z" fill={lighten(hatShade,.15)}/><circle cx="60" cy="18" r="2.6" fill={lighten(hatShade,.2)}/></>}
  {/* Brows, eyes, cheeks, nose, mouth */}
  {[[47,-1],[73,1]].map(([x,side])=><g key={x}>
   <path d={`M${x-6} ${50+(side<0?browTilt*.4:0)} Q${x} ${47-browTilt*.5} ${x+6} ${50+(side>0?browTilt*.4:0)}`} stroke={brow} strokeWidth="2.6" fill="none" strokeLinecap="round"/>
   <ellipse cx={x} cy="61" rx="6.2" ry="7.2" fill="#fff7eb"/>
   <ellipse cx={x} cy="61.8" rx="4.6" ry="5.8" fill={eyes}/>
   <ellipse cx={x} cy="62.2" rx="2.4" ry="4.1" fill="#34272c"/>
   <circle cx={x-1.6} cy="58.8" r="1.5" fill="#fff"/>
   <ellipse cx={x+side*2} cy="71" rx="5.5" ry="3" fill={blush} opacity=".75"/>
  </g>)}
  <ellipse cx="60" cy="67" rx="2.4" ry="1.8" fill={lighten(skin,.05)} stroke={darken(skin,.12)} strokeWidth=".6"/>
  {['stubble','full'].includes(value.beard)&&<path d="M33 67 Q42 78 51 74 Q60 68 69 74 Q78 78 87 67 Q80 90 60 90 Q40 90 33 67Z" fill={value.beard==='full'?hairColor:mix(skin,hairColor,.46)}/>}
  {['mustache','full'].includes(value.beard)&&<path d="M60 70 Q53 66 49 73 Q54 76 60 72 Q66 76 71 73 Q67 66 60 70Z" fill={hairColor}/>}
  {value.face==='smile' &&<path d="M55 73 Q60 78 65 73" stroke="#965363" strokeWidth="2" fill="none" strokeLinecap="round"/>}
  {value.face==='calm'&&<path d="M56.5 74 L63.5 74" stroke="#9b5960" strokeWidth="2" strokeLinecap="round"/>}
  {value.face==='curious'&&<ellipse cx="60" cy="74.5" rx="2.4" ry="3" fill="#9b5960"/>}
  {value.glasses!=='none'&&<g fill="none" stroke={WIRE} strokeWidth="1.9">
   {value.glasses==='round'?<><circle cx="47" cy="61" r="9"/><circle cx="73" cy="61" r="9"/></>:<><ellipse cx="47" cy="61.5" rx="10" ry="7"/><ellipse cx="73" cy="61.5" rx="10" ry="7"/></>}
   <path d="M56 60 Q60 58 64 60"/>
  </g>}
 </svg>
}
