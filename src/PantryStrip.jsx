// Care-area stock: remaining portions on the care buttons, a low-stock badge, the food choice
// for the next meal, a treat button and the way into the Kiler.
import {slotSummary,varietiesFor,portionsOf,resolveVariety,PANTRY_INDEX} from './pantryModel.js'
import './pantry.css'
const LABEL={food:'Mama',water:'Su',litter:'Kum',treat:'Ödül'}
export function PantryCount({pantry,slot,ready=true}){
 if(!ready)return null
 const s=slotSummary(pantry,slot)
 return <small className={`pantry-count${s.low?' low':''}`} data-pantry-count={slot}>{LABEL[slot]} · {s.portions} {s.name}{s.low&&<i className="pantry-badge" aria-label="Az kaldı">!</i>}</small>
}
export default function PantryStrip({pantry,ready,busy,online,due={},onOpen,onTreat,onSelect,onMaintain}){
 if(!ready)return null
 const foods=varietiesFor('food').filter(v=>portionsOf(pantry,v.id)>0),food=resolveVariety(pantry,'food'),treat=resolveVariety(pantry,'treat',pantry?.treat?.variety)
 const s=slot=>slotSummary(pantry,slot)
 return <div className="pantry-strip" aria-label="Kiler stoku">
  <div className={`pantry-chip pantry-food${s('food').low?' low':''}`}><span aria-hidden="true">🥣</span><PantryCount pantry={pantry} slot="food"/>{foods.length>0?<select aria-label="Sıradaki mama" value={food||''} disabled={busy||!online} onChange={e=>onSelect('food',e.target.value)}>{foods.map(v=><option key={v.id} value={v.id}>{v.icon} {v.title} · {portionsOf(pantry,v.id)}</option>)}</select>:<button onClick={()=>onOpen('dry')}>Mama al</button>}<button className="pantry-open" onClick={()=>onOpen(food&&PANTRY_INDEX[food].type||'dry')}>🥫 Kiler</button></div>
  {['water','litter'].map(slot=><div key={slot} className={`pantry-chip${s(slot).low?' low':''}`}><span aria-hidden="true">{slot==='water'?'💧':'🪣'}</span><PantryCount pantry={pantry} slot={slot}/><button disabled={busy||!online||due[slot]===false} onClick={()=>onMaintain(slot)}>{due[slot]===false?(slot==='water'?'Su taze':'Kum temiz'):slot==='water'?'Suyu değiştir':'Kumu değiştir'}</button></div>)}
  <div className={`pantry-chip${s('treat').low?' low':''}`}><span aria-hidden="true">🍬</span><PantryCount pantry={pantry} slot="treat"/><button disabled={busy||!online||!treat} onClick={()=>onTreat(treat)} aria-label={treat?`Ödül ver · ${PANTRY_INDEX[treat].title}`:'Ödül ver'}>Ödül ver</button></div>
 </div>
}
