import {useState} from 'react'
import {Flame,Check,Plus} from '@phosphor-icons/react'
import {partnerStreak} from './partnerStreak.js'
import './partner-streak.css'
export default function PartnerStreak({data,now,uid}){
 const [open,setOpen]=useState(false),streak=partnerStreak(data,now)
 return <section className={`partner-streak ${streak.complete?'is-complete':''}`} aria-label="Partnerle günlük seri">
  <button type="button" className="streak-summary" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span className="streak-flame"><Flame size={20} weight={streak.current?'fill':'regular'}/></span><b>{streak.current} günlük seri</b><span>{!streak.ready?'Partnerinle başlat':streak.complete?'Bugün tamam ✓':`${streak.people.filter(p=>p.done).length}/2 bugün`}</span><Plus size={14} style={{transform:open?'rotate(45deg)':undefined}}/></button>
  {open&&<div className="streak-details"><p>Her gün ikiniz de en az bir bakım yapın. Gün İstanbul saatiyle 00.00’da yenilenir.</p><div className="streak-people">{streak.people.map(person=><span key={person.id} className={person.done?'done':''}><Check size={15}/>{person.id===uid?'Sen':person.name}<small>{person.done?'Tamam':'Bakım bekliyor'}</small></span>)}</div>{!streak.ready&&<p>Ortak odanıza partnerin katıldığında seri başlayacak.</p>}<ol className="streak-week">{streak.week.map(day=><li key={day.day} className={day.complete?'done':''}><span>{new Date(day.at).toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul',weekday:'short'})}</span><b>{day.complete?<Check size={17}/>:day.count?'·':'—'}</b></li>)}</ol><small>En uzun ortak seri: {streak.best} gün</small></div>}
 </section>
}
