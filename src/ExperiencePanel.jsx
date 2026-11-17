import {useSectionBack} from './appBack.js'
import {useMemo,useState} from 'react'
import {COLLECTIONS,rewardsFor} from './homeExperience.js'
import {Subnav} from './MobileNavigation.jsx'
import {Star, ArrowUpRight} from '@phosphor-icons/react'
export default function ExperiencePanel({data,now,onGames,onHome}){
 const r=useMemo(()=>rewardsFor(data,now),[data.careLog,data.gameScores,data.members,data.houseCare,Math.floor(now/60000)]),[section,setSection]=useState('tasks')
 useSectionBack(section,setSection,'tasks','.experience-panel')
 return <section className="experience-panel"><header><div><span className="eyebrow">ORTAK PATİ YOLCULUĞU</span><h3><Star size={21}/> {r.stars} <small>yıldız</small></h3></div><button onClick={onGames}>Oyun oyna <ArrowUpRight size={14}/></button></header>{r.next?<div className="next-collection"><span>{r.next.title} için {r.next.stars-r.stars} yıldız kaldı</span><progress max={r.next.stars} value={r.stars}/></div>:<div className="next-collection">Bütün koleksiyonlar açıldı ✓</div>}<Subnav label="Görev ve ödül menüsü" items={[["tasks","Görevler"],["collections","Koleksiyonlar"]]} value={section} onChange={setSection}/>
 {section==='tasks'?<div className="shared-quests">{r.quests.map(q=><article key={q.id} className={q.done?'completed':''}><b>{q.done?'✓ ':''}{q.title}<span>{q.value}/{q.max}</span></b><p>{q.detail}</p><progress aria-label={q.title} value={q.value} max={q.max}/><small>{q.reward}{q.id==='care'&&r.partners<2?' · Partnerin de bakım yapmalı':''}</small></article>)}</div>:<><div className="collection-rewards">{COLLECTIONS.map(c=><div key={c.id}><span>{c.icon}</span><b>{c.title}</b><small>{r.stars>=c.stars?'Açıldı ✓':`${c.stars} yıldız`}</small></div>)}</div><button className="collection-home-link" onClick={onHome}>Evde koleksiyon seç <ArrowUpRight size={15}/></button></>}
 <details className="reward-help"><summary>Yıldızlar nasıl kazanılır?</summary><p>Bakım başına 5, ortak günlük göreve 20 yıldız. Oyun rekorlarının her 20 puanı 1 yıldızdır; rekor başına en fazla 100.</p></details></section>
}
