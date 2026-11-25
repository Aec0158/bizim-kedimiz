import CatWardrobe from './CatWardrobe.jsx'
import LiveGames from './LiveGames.jsx'
import {useSectionBack} from './appBack.js'
import Arcade from './Arcade.jsx'
import {Subnav} from './MobileNavigation.jsx'
import {useState} from 'react'
import {GameController as Gamepad2, TrendUp as TrendingUp, Palette, ArrowUpRight} from '@phosphor-icons/react'
import {growthStage,badgesFor} from './petLife.js'
import {progressFor} from './progression.js'
export default function Playroom({onLiveActive,liveRequest,onLiveConsumed,data,now,room,onPlay,onCustomize,onScore,uid,onHome,onGoals,onShop}){
 data={...data,pet:data?.pet||{}}
 const progress=progressFor(data.careLog,now),[section,setSection]=useState('games')
 useSectionBack(section,setSection,'games')
 return <section className="playroom"><header className="screen-heading"><div><span className="eyebrow">BİRLİKTE DAHA EĞLENCELİ</span><h1>Oyun alanı</h1></div><Gamepad2 size={23}/></header><Subnav label="Oyun menüsü" items={[["games","Oyunlar",Gamepad2],["progress","Gelişim",TrendingUp],["custom","Görünüm",Palette]]} value={section} onChange={setSection}/><div className="playroom-content">
 <div className="playroom-games" hidden={section!=='games'}><LiveGames onActive={onLiveActive} onConsumed={onLiveConsumed} liveRequest={liveRequest} room={room} uid={uid} profiles={data.profiles} members={data.members} visible/><section className="arcade-section" aria-labelledby="arcade-heading"><header className="arcade-heading"><div><span className="eyebrow">TEK BAŞINA</span><h2 id="arcade-heading">Tek başına</h2></div><span className="arcade-caption">En iyi skorlar cihazında</span></header><Arcade scores={data.gameScores} profiles={data.profiles||{[uid]:{name:uid}}} uid={uid} members={data.members} room={room} onScore={onScore} onPlay={onPlay}/></section></div>
 <div className="playroom-progress" hidden={section!=='progress'}><div className="level-summary"><span className="level-number">{progress.level}</span><div><b>{growthStage(data.pet.careCount).title}</b><span>{progress.xp} deneyim · Seviye {progress.level}</span><progress aria-label="Bir sonraki seviyeye ilerleme" max="100" value={progress.remainder}/></div></div><div className="growth-milestones"><h3>Birlikte büyüyor</h3><p>{data.pet.careCount||0} bakım yaptınız.</p><div>{[[0,'Yavru'],[10,'Genç'],[30,'Yetişkin']].map(([count,title])=><span key={title} className={(data.pet.careCount||0)>=count?'reached':''}><i>{(data.pet.careCount||0)>=count?'✓':count}</i><b>{title}</b><small>{count===0?'İlk gün':`${count} bakım`}</small></span>)}</div></div><div className="badge-collection"><h3>Rozet koleksiyonu</h3><div className="badge-list">{badgesFor(data.careLog).map(b=><span key={b.id} className={b.earned?'earned':'locked'} title={b.detail}>{b.icon} {b.title}{b.earned?' ✓':''}</span>)}</div></div><button className="room-design-link progress-goals-link" onClick={onGoals}><span>Ortak görevler ve koleksiyonlar</span><ArrowUpRight size={18}/></button></div>
 <div className="playroom-custom" hidden={section!=='custom'}><CatWardrobe data={data} now={now} uid={uid} onCustomize={onCustomize} onHome={onHome} onShop={onShop}/></div>
 </div></section>
}
