import {useEffect,useId,useRef,useState} from 'react'
import {ForkKnife,Heart,MoonStars,Drop,Broom,ChatCircleDots,Gift,ChatsCircle,Flame,Sun,CheckCircle,CaretDown,X,BowlFood,Yarn} from '@phosphor-icons/react'
import {readTodayOpen,writeTodayOpen} from './todayCard.js'
import './today-card.css'

const ICONS={feed:ForkKnife,pet:Heart,sleep:MoonStars,water:Drop,litter:Broom,notes:ChatCircleDots,reward:Gift,question:ChatsCircle,streak:Flame}
// Sev is also a tap on the cat; this button is its keyboard / screen-reader path.
const CARE={pet:['Sev',Heart],feed:['Besle',BowlFood],play:['Oyna',Yarn],sleep:['Uyut',MoonStars]}

// Kompakt "Bugün" çipi (evin sol alt köşesinde); açılınca evin üstünde yukarı doğru açılan bir sayfa
// gösterir: her zaman hazır hızlı bakım satırı, öncelikli işler ve ortak seri (children).
// Açık/kapalı durumu cihaz başına hatırlanır.
export default function TodayCard({items,petName='Misket',onAction,care=[],onCare,children}){
 const [open,setOpen]=useState(readTodayOpen),[busy,setBusy]=useState(''),chip=useRef(null),sheetId=useId()
 const toggle=next=>{setOpen(next);writeTodayOpen(next)}
 const close=()=>{toggle(false);chip.current?.focus()}
 useEffect(()=>{if(!open)return;const key=e=>{if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();close()}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[open])
 async function run(item){if(busy)return;if(item.kind==='care')close();setBusy(item.id);try{await onAction(item)}catch{}finally{setBusy('')}}
 // A care action closes the sheet first so the cat's walk to its bowl or bed and its reaction stay visible.
 async function tend(id){if(busy||!onCare)return;setBusy(`quick-${id}`);close();try{await onCare(id)}catch{}finally{setBusy('')}}
 const count=items.length,done=count===0
 return <div className={`today-card ${done?'is-done':''} ${open?'is-open':''}`}>
  <button ref={chip} type="button" className="today-chip" aria-expanded={open} aria-controls={sheetId} aria-label={done?'Bugün: her şey tamam':`Bugün: ${count} iş bekliyor`} onClick={()=>toggle(!open)}>
   {done?<CheckCircle size={20} weight="fill" aria-hidden="true"/>:<Sun size={20} weight="duotone" aria-hidden="true"/>}
   <b>Bugün</b>
   {!done&&<span className="today-count" aria-hidden="true">{count}</span>}
   <CaretDown size={14} aria-hidden="true" className="today-caret"/>
  </button>
  {open&&<section id={sheetId} className="today-sheet" role="region" aria-label="Bugün yapılacaklar">
   <header><div><b>Bugün</b><small>{done?'Günlük döngü tamamlandı':`${count} küçük iş · en önemlisi üstte`}</small></div><button type="button" className="today-close" aria-label="Bugün listesini kapat" onClick={close}><X size={18} aria-hidden="true"/></button></header>
   {care.length>0&&<div className="today-care" role="group" aria-label="Hızlı kedi bakımı">{care.map(({id,wait,waitLabel,note})=>{const [title,Icon]=CARE[id]||[id,Sun],waiting=wait>0;return <button key={id} type="button" className={`care-${id}`} disabled={waiting||!!busy} aria-label={waiting?`${title} · ${waitLabel} sonra`:title} onClick={()=>tend(id)}>
     <Icon size={20} weight="duotone" aria-hidden="true"/><b>{title}</b>{waiting?<small aria-hidden="true">{waitLabel}</small>:note}
    </button>})}</div>}
   {done?<p className="today-done"><CheckCircle size={26} weight="fill" aria-hidden="true"/><span><b>Bugün her şey tamam</b><small>{petName} mutlu, siz de dinlenin ♡</small></span></p>
   :<ul>{items.map(item=>{const Icon=ICONS[item.icon]||Sun,petting=item.care==='pet',action=item.action;return <li key={item.id} className={`today-item today-${item.icon}`}>
     <span className="today-icon" aria-hidden="true"><Icon size={19} weight="fill"/></span>
     <span className="today-text"><b>{item.title}</b><small>{petting?`${item.detail} · Kedine dokun`:item.detail}</small></span>
     <button type="button" disabled={!!busy} aria-label={`${action} · ${item.title}`} onClick={()=>run(item)}>{action}</button>
    </li>})}</ul>}
   {children&&<div className="today-extra">{children}</div>}
  </section>}
 </div>
}
