// Inline SVG illustrations shared by the solo arcade and the live games.
const INK='#4a3646'
export function CatMood({mood='happy',coat='#fff1dc',className=''}){
 const sad=mood==='sad'
 return <svg className={`cat-mood cat-${mood} ${className}`} viewBox="0 0 160 150" aria-hidden="true" focusable="false">
  <ellipse className="cm-shadow" cx="80" cy="141" rx="46" ry="7"/>
  <path className="cm-tail" d="M114 128c26 2 34-18 26-34" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round"/>
  <path className="cm-tail" d="M114 128c26 2 34-18 26-34" fill="none" stroke={coat} strokeWidth="7" strokeLinecap="round"/>
  <path d="M42 136c-6-30 6-58 38-58s44 28 38 58z" fill={coat} stroke={INK} strokeWidth="5" strokeLinejoin="round"/>
  <path d="M66 136v-14M94 136v-14" stroke={INK} strokeWidth="4" strokeLinecap="round"/>
  <g className="cm-head">
   <path className="cat-ear cm-ear-l" d={sad?'M38 52 22 40l20-4z':'M42 46 38 10l30 20z'} fill={coat} stroke={INK} strokeWidth="5" strokeLinejoin="round"/>
   <path className="cat-ear cm-ear-r" d={sad?'M122 52l16-12-20-4z':'M118 46l4-36-30 20z'} fill={coat} stroke={INK} strokeWidth="5" strokeLinejoin="round"/>
   <ellipse cx="80" cy="58" rx="46" ry="38" fill={coat} stroke={INK} strokeWidth="5"/>
   {sad?<><path d="M50 49l15-6M110 49l-15-6" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"/><ellipse cx="61" cy="59" rx="4.5" ry="5.5" fill={INK}/><ellipse cx="99" cy="59" rx="4.5" ry="5.5" fill={INK}/><path className="cm-tear" d="M57 68q-5 9 0 12 5-3 0-12z" fill="#8fc4ef" stroke={INK} strokeWidth="2"/><path d="M70 82q10-7 20 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"/></>
   :<><path d="M54 58q8-10 16 0M90 58q8-10 16 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round"/><path d="M70 72q10 14 20 0z" fill="#e5869a" stroke={INK} strokeWidth="3.5" strokeLinejoin="round"/></>}
   <path d="M76 66h8l-4 4z" fill="#e5869a" stroke={INK} strokeWidth="2.5" strokeLinejoin="round"/>
   <ellipse cx="50" cy="72" rx="8" ry="5" fill="#f49aa8" opacity=".55"/><ellipse cx="110" cy="72" rx="8" ry="5" fill="#f49aa8" opacity=".55"/>
   <path d="M30 66l14 2M30 76l14-2M130 66l-14 2M130 76l-14-2" stroke={INK} strokeWidth="2.5" strokeLinecap="round" opacity=".7"/>
  </g>
 </svg>
}
export function PawMark({className='',color='currentColor'}){return <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill={color} stroke={INK} strokeWidth="3.5" strokeLinejoin="round"><path d="M14 44c-2-13 9-18 18-18s20 5 18 18c-1 9-35 9-36 0z"/><ellipse cx="13" cy="27" rx="6" ry="7.5"/><ellipse cx="25" cy="16" rx="6" ry="7.5"/><ellipse cx="39" cy="16" rx="6" ry="7.5"/><ellipse cx="51" cy="27" rx="6" ry="7.5"/></g></svg>}
export function CatFaceMark({className='',color='#b59ae0'}){return <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g stroke={INK} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round"><path d="M12 28 10 6l16 10M52 28l2-22-16 10" fill={color}/><ellipse cx="32" cy="36" rx="23" ry="20" fill={color}/><path d="M21 34q4-5 8 0M35 34q4-5 8 0M29 42q3 4 6 0" fill="none"/></g><ellipse cx="19" cy="43" rx="4" ry="2.6" fill="#f49aa8" opacity=".7"/><ellipse cx="45" cy="43" rx="4" ry="2.6" fill="#f49aa8" opacity=".7"/></svg>}
export function YarnMark({className='',color='#e5869a'}){return <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M50 50c6 6 2 10 8 11" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round"/><circle cx="31" cy="31" r="24" fill={color} stroke={INK} strokeWidth="3.5"/><g fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.6" strokeLinecap="round"><path d="M12 24q19-10 36 12M10 34q22-12 40 8M18 48q12-26 32-30M24 10q-4 22 14 44"/></g><circle cx="31" cy="31" r="24" fill="none" stroke={INK} strokeWidth="3.5"/></svg>}
const PIECES=['#f6a77f','#e5869a','#b59ae0','#8ec3a2','#f4c46a','#8fb7e4']
// Deterministic confetti so re-renders never reshuffle the burst.
export function Confetti({count=26,className=''}){return <span className={`confetti ${className}`} aria-hidden="true">{Array.from({length:count},(_,i)=><i key={i} style={{'--x':`${(i*37%100)-50}vw`,'--r':`${i*67%360}deg`,'--d':`${(i*13%9)*60}ms`,'--c':PIECES[i%PIECES.length],left:`${(i*53)%100}%`}}/>)}</span>}
// A ring of paws for a new personal best. Deterministic, transform/opacity only.
export function PawBurst({count=10,className=''}){return <span className={`paw-burst ${className}`} aria-hidden="true">{Array.from({length:count},(_,i)=>{const a=i*Math.PI*2/count-Math.PI/2,r=96+(i%3)*22;return <i key={i} style={{'--dx':`${Math.cos(a)*r}px`,'--dy':`${Math.sin(a)*r*.8}px`,'--turn':`${(i*53%60)-30}deg`,'--d':`${(i%4)*45}ms`}}><PawMark color={PIECES[i%PIECES.length]}/></i>})}</span>}
export function Crown({className=''}){return <svg className={`crown-mark ${className}`} viewBox="0 0 24 18" aria-hidden="true" focusable="false"><path d="M2 15 1 4l6 5 5-8 5 8 6-5-1 11z" fill="#f4c46a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round"/><circle cx="12" cy="11" r="1.6" fill="#e5869a"/></svg>}
