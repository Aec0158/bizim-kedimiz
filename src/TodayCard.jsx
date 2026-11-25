import {useEffect,useId,useRef,useState} from 'react'
import {ForkKnife,Heart,MoonStars,Drop,Broom,ChatCircleDots,Gift,ChatsCircle,Flame,Sun,CheckCircle,CaretDown,X} from '@phosphor-icons/react'
import {readTodayOpen,writeTodayOpen} from './todayCard.js'
import './today-card.css'

const ICONS={feed:ForkKnife,pet:Heart,sleep:MoonStars,water:Drop,litter:Broom,notes:ChatCircleDots,reward:Gift,question:ChatsCircle,streak:Flame}

// Kompakt "Bugün" çipi; açılınca evin üstüne binen (evi aşağı itmeyen) bir sayfa gösterir.
// Açık/kapalı durumu cihaz başına hatırlanır.
export default function TodayCard({items,petName='Misket',onAction}){
 const [open,setOpen]=useState(readTodayOpen),[busy,setBusy]=useState(''),chip=useRef(null),sheetId=useId()
 const toggle=next=>{setOpen(next);writeTodayOpen(next)}
 useEffect(()=>{if(!open)return;const key=e=>{if(e.key==='Escape'&&!e.defaultPrevented){toggle(false);chip.current?.focus()}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[open])
 async function run(item){if(busy)return;setBusy(item.id);try{await onAction(item)}catch{}finally{setBusy('')}}
 const count=items.length,done=count===0
 return <div className={`today-card ${done?'is-done':''}`}>
  <button ref={chip} type="button" className="today-chip" aria-expanded={open} aria-controls={sheetId} aria-label={done?'Bugün: her şey tamam':`Bugün: ${count} iş bekliyor`} onClick={()=>toggle(!open)}>
   {done?<CheckCircle size={20} weight="fill" aria-hidden="true"/>:<Sun size={20} weight="duotone" aria-hidden="true"/>}
   <b>Bugün</b>
   {!done&&<span className="today-count" aria-hidden="true">{count}</span>}
   <CaretDown size={14} aria-hidden="true" className="today-caret"/>
  </button>
  {open&&<section id={sheetId} className="today-sheet" role="region" aria-label="Bugün yapılacaklar">
   <header><div><b>Bugün</b><small>{done?'Günlük döngü tamamlandı':`${count} küçük iş · en önemlisi üstte`}</small></div><button type="button" className="today-close" aria-label="Bugün listesini kapat" onClick={()=>{toggle(false);chip.current?.focus()}}><X size={18} aria-hidden="true"/></button></header>
   {done?<p className="today-done"><CheckCircle size={26} weight="fill" aria-hidden="true"/><span><b>Bugün her şey tamam</b><small>{petName} mutlu, siz de dinlenin ♡</small></span></p>
   :<ul>{items.map(item=>{const Icon=ICONS[item.icon]||Sun;return <li key={item.id} className={`today-item today-${item.icon}`}>
     <span className="today-icon" aria-hidden="true"><Icon size={19} weight="fill"/></span>
     <span className="today-text"><b>{item.title}</b><small>{item.detail}</small></span>
     <button type="button" disabled={!!busy} aria-label={`${item.action} · ${item.title}`} onClick={()=>run(item)}>{item.action}</button>
    </li>})}</ul>}
  </section>}
 </div>
}
