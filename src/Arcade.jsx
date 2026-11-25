import {useBackLayer} from './appBack.js'
import {Play, Timer, Star, PawPrint, Trophy, ArrowCounterClockwise, SignOut} from '@phosphor-icons/react'
import deferredPanel from './deferredPanel.jsx'
import {CatMood,Confetti,PawBurst,Crown} from './GameArt.jsx'
import {ARCADE_GAMES,LEVELS,COUNTDOWN_MS,COUNTDOWN_STEP_MS,catchPoints,numberPoints,memoryPoints,timeBonus,towerScore,defaultWin} from './arcadeRules.js'
import {validScore,pickPartner,boardFor,recordTable,rivalLine,raceFor,historyKey,readHistory,recordHistory,recentFor} from './arcadeBoard.js'
import {readPreferences} from './experiencePreferences.js'
import './game-polish.css'
const GameScene=deferredPanel(()=>import('./GameScene.jsx'))
const StackGame=deferredPanel(()=>import('./StackGame.jsx'))
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
const games=ARCADE_GAMES
const levels=LEVELS
const shuffle=a=>a.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])
const ink='#4a3646'
const safeStorage=()=>{try{return window.localStorage}catch{return null}}
// Small sticker illustrations for the catalog tiles, drawn in the same style as the 3D pieces.
const tileArt={
 stack:<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke={ink} strokeWidth="2.6" strokeLinejoin="round"><rect x="9" y="30" width="30" height="12" rx="3" fill="#8fb7e4"/><rect x="12" y="18" width="26" height="12" rx="3" fill="#e5869a"/><path d="M15 18l2-6 4 6M33 18l-2-6-4 6" fill="#f4c46a"/></g><g fill={ink}><circle cx="21" cy="23.5" r="1.6"/><circle cx="29" cy="23.5" r="1.6"/></g><path d="M18 36q2 2 4 0M26 36q2 2 4 0" stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round"/></svg>,
 catch:<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M36 37c4 4 2 7 7 8" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round"/><circle cx="23" cy="23" r="16" fill="#e5869a" stroke={ink} strokeWidth="2.6"/><path d="M10 19q13-7 25 8M9 26q15-8 27 6M15 35q8-17 21-20" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round"/></svg>,
 memory:<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke={ink} strokeWidth="2.6" strokeLinejoin="round"><rect x="6" y="9" width="21" height="28" rx="4" fill="#b59ae0" transform="rotate(-10 16 23)"/><rect x="21" y="11" width="21" height="28" rx="4" fill="#fff4e2" transform="rotate(8 31 25)"/></g><g transform="translate(31 26) rotate(8)" fill="#e5869a" stroke={ink} strokeWidth="1.8"><path d="M-6 4c-1-5 3-7 6-7s7 2 6 7c0 3-12 3-12 0z"/><circle cx="-6" cy="-5" r="2.2"/><circle cx="-2" cy="-9" r="2.2"/><circle cx="2" cy="-9" r="2.2"/><circle cx="6" cy="-5" r="2.2"/></g></svg>,
 number:<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke={ink} strokeWidth="2.6" strokeLinejoin="round"><rect x="5" y="22" width="18" height="18" rx="4" fill="#f4c46a"/><rect x="25" y="8" width="18" height="18" rx="4" fill="#fff4e2"/></g><text x="14" y="36" textAnchor="middle" fontSize="13" fontFamily="Rye, Georgia, serif" fill={ink}>1</text><text x="34" y="22" textAnchor="middle" fontSize="13" fontFamily="Rye, Georgia, serif" fill={ink}>2</text></svg>
}
const reducedMotion=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function CountUp({value,calm}){
 const node=useRef(null)
 useEffect(()=>{const el=node.current;if(!el)return;if(calm||reducedMotion()){el.textContent=value.toLocaleString('tr-TR');return}const start=performance.now();let frame;const tick=now=>{const t=Math.min(1,(now-start)/900);el.textContent=Math.round(value*(1-Math.pow(1-t,3))).toLocaleString('tr-TR');if(t<1)frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[value,calm])
 return <b className="result-score" ref={node}>{value.toLocaleString('tr-TR')}</b>
}
const fmt=v=>v===null||v===undefined?'—':v.toLocaleString('tr-TR')
function Plate({plate,side}){
 if(!plate)return <div className={`board-plate board-${side} board-empty`}><i className="board-avatar" aria-hidden="true">?</i><span><small>Partner</small><b>—</b></span></div>
 return <div className={`board-plate board-${side} ${plate.leader?'is-leader':''}`}><i className="board-avatar" aria-hidden="true">{plate.fullName.slice(0,1).toLocaleUpperCase('tr-TR')}{plate.leader&&<Crown/>}</i><span><small>{plate.id&&side==='me'?`${plate.fullName} · Sen`:plate.fullName}</small><b>{fmt(plate.score)}</b></span></div>
}
export default function Arcade({scores={},profiles={},uid,members,room,onScore,onPlay}){
 const [difficulty,setDifficulty]=useState('normal'),[game,setGame]=useState(null),[round,setRound]=useState(null),[clock,setClock]=useState(Date.now()),[notice,setNotice]=useState(''),[pop,setPop]=useState(null)
 const [miss,setMiss]=useState(null),[floors,setFloors]=useState(0),[toast,setToast]=useState(null),[history,setHistory]=useState(()=>{const s=safeStorage();return s?readHistory(s,historyKey(room,uid)):[]})
 useBackLayer(!!game,()=>setGame(null),80)
 const busy=useRef(false),done=useRef(false),generation=useRef(0),streak=useRef({at:0,count:0}),recordSeen=useRef(false)
 const config=levels[difficulty]
 scores=scores&&typeof scores==='object'?scores:{};profiles=Object.fromEntries(Object.entries(profiles||{}).map(([id,p])=>[id,{name:typeof p?.name==='string'?p.name:'Eski üye'}]))
 const hKey=historyKey(room,uid)
 useEffect(()=>{const s=safeStorage();setHistory(s?readHistory(s,hKey):[])},[hKey])
 const partner=pickPartner(profiles,uid,members)
 // Decorative motion follows the system setting and the app's own "hareket" preference.
 const calm=useMemo(()=>{try{return reducedMotion()||readPreferences().motion===false}catch{return false}},[game])
 const bestLabel=id=>{const rows=Object.entries(profiles).map(([pid,p])=>[pid===uid?'Sen':p.name,validScore(scores[id]?.[difficulty]?.[pid])?scores[id][difficulty][pid].score:'—']);rows.sort(([a],[b])=>a==='Sen'?1:b==='Sen'?-1:0);return rows.length?rows.map(([name,score])=>`${name} ${score}`).join(' · '):'—'}
 const view=boardFor({scores,profiles,uid,partner,game:game||'catch',difficulty})
 useEffect(()=>{if(!game)return;const old=document.body.style.overflow;document.body.style.overflow='hidden';const timer=setInterval(()=>setClock(Date.now()),100);const escape=e=>{if(e.key==='Escape')setGame(null)};document.addEventListener('keydown',escape);return()=>{clearInterval(timer);document.body.style.overflow=old;document.removeEventListener('keydown',escape)}},[game])
 // A round starts after a short 3-2-1; its full duration begins once the countdown ends.
 function start(id){generation.current++;busy.current=false;done.current=false;streak.current={at:0,count:0};recordSeen.current=false;setPop(null);setToast(null);setMiss(null);setFloors(0);setNotice('');setGame(id);setClock(Date.now());const n=config[2],best=scores[id]?.[difficulty]?.[uid]?.score;setRound({gen:generation.current,duration:id==='stack'?Infinity:config[1]*1000,end:Infinity,readyAt:Infinity,best:Number.isFinite(best)?best:null,score:0,target:Math.floor(Math.random()*9),cards:shuffle(Array.from({length:n},(_,i)=>[i,i]).flat()),open:[],matched:[],moves:0,numbers:shuffle(Array.from({length:n+4},(_,i)=>i+1)),next:1})}
 // The 3D scene reports its first painted frame; only then does the 3-2-1 start.
 function markReady(gen){const now=Date.now(),ready=now+COUNTDOWN_MS;setClock(now);setRound(r=>r&&r.gen===gen&&r.readyAt===Infinity&&!r.finished?{...r,readyAt:ready,end:ready+r.duration}:r)}
 useEffect(()=>{if(!game||!round||round.readyAt!==Infinity||round.finished)return;const gen=round.gen,t=setTimeout(()=>markReady(gen),8000);return()=>clearTimeout(t)},[game,round?.gen,round?.readyAt])
 async function finish(score,won){
  if(done.current)return
  done.current=true
  const gen=round.gen
  won=won??defaultWin(game,score,config[3])
  setRound(r=>({...r,finished:true,score,won}))
  const storage=safeStorage()
  if(storage)setHistory(recordHistory(storage,hKey,{game,difficulty,score,won,at:Date.now()}))
  const updateNotice=text=>{if(generation.current===gen)setNotice(`${score} puan · ${text}`)}
  updateNotice('Kaydediliyor…')
  try{
   const result=await onScore(game,difficulty,score)
   updateNotice(result?.queued?'Skor cihazında saklandı, bağlantı gelince eşitlenecek.':'En iyi skorun kaydedildi.')
  }catch{updateNotice('Skor kaydedilemedi. Bağlantını kontrol et.')}
  try{await onPlay()}catch{/* Score saving is independent of care rewards. */}
 }
 useEffect(()=>{if(game&&round&&!round.finished&&clock>=round.end)finish(round.score)},[clock,game,round])
 const intro=!!round&&!round.finished&&clock<round.readyAt
 const active=round&&!round.finished&&clock>=round.readyAt&&clock<round.end
 // Purely visual streak feedback; scoring is unchanged.
 function cheer(text,window=1600){const now=Date.now(),s=streak.current;s.count=now-s.at<window?s.count+1:1;s.at=now;if(s.count>=2||text)setPop({id:now,text:s.count>=2?`Seri ×${s.count}!`:text})}
 // Wrong picks get a visual cue without affecting hit targets or points.
 const flagMiss=i=>setMiss({i,at:Date.now()})
 function tap(i){const now=Date.now();if(!active||busy.current||done.current||now<round.readyAt||now>=round.end)return
 if(game==='catch'){if(i!==round.target){flagMiss(i);return}cheer();setRound(r=>({...r,score:r.score+catchPoints(config[3]),target:(i+1+Math.floor(Math.random()*8))%9}));return}
 if(game==='number'){if(i!==round.next){flagMiss(i);return}const score=round.score+numberPoints(config[3]);if(i===round.numbers.length){finish(score+timeBonus(round.end,now,config[3]),true);return}cheer(null,1200);setRound(r=>({...r,score,next:r.next+1}));return}
 if(round.open.includes(i)||round.matched.includes(i))return
 const open=[...round.open,i];if(open.length===1){setRound(r=>({...r,open}));return}
 const match=round.cards[open[0]]===round.cards[i],matched=match?[...round.matched,...open]:round.matched,score=round.score+(match?memoryPoints(config[3]):0)
 if(match)cheer('Eşleşti!',4000);else streak.current.count=0
 setRound(r=>({...r,open,matched,score,moves:r.moves+1}));if(matched.length===round.cards.length){finish(score+timeBonus(round.end,now,config[3]),true);return}busy.current=true
 const token=generation.current;setTimeout(()=>{if(token!==generation.current)return;busy.current=false;setRound(r=>r&&!r.finished?{...r,open:[]}:r)},1000)
 }
 const liveScore=!round?0:game==='stack'?towerScore(floors):round.score
 // One celebratory toast the first time a running round passes the saved best.
 useEffect(()=>{if(!round||round.finished||recordSeen.current||round.best===null||round.best<=0||liveScore<=round.best)return;recordSeen.current=true;setToast({id:Date.now()})},[liveScore,round?.finished])
 const left=round&&game!=='stack'?Math.min(config[1],Math.max(0,Math.ceil((round.end-clock)/1000))):0,share=round&&game!=='stack'?Math.max(0,Math.min(1,(round.end-clock)/(config[1]*1000))):1
 const hurry=game!=='stack'&&left<=5&&active
 const detail=!round?'':game==='memory'?`${round.matched.length/2}/${config[2]} çift`:game==='number'?`Sıradaki ${Math.min(round.next,round.numbers.length)}`:game==='catch'?`${round.score/catchPoints(config[3])} yakalama`:''
 const resultTitle=round?.finished&&({stack:round.won?`${round.score/10} katlık kule!`:'Kule devrildi',catch:round.won?'Pati refleksi!':'Oyuncak kaçtı',memory:round.won?'Bütün çiftler bulundu!':'Süre doldu',number:round.won?'Sıra tamam!':'Süre doldu'})[game]
 const newBest=round?.finished&&round.score>0&&(round.best==null||round.score>round.best)
 const missed=id=>!!miss&&miss.i===id&&clock-miss.at<450
 const waiting=intro&&round.readyAt===Infinity,countdown=intro&&!waiting?Math.max(1,Math.ceil((round.readyAt-clock)/COUNTDOWN_STEP_MS)):0
 const go=!!round&&!round.finished&&!intro&&clock-round.readyAt<500
 const race=raceFor(liveScore,round?.best??null)
 const title=game&&games.find(g=>g[0]===game)[2]
 const myBest=round?.finished?Math.max(round.score,round.best??-1,view.me?.score??-1):null
 const table=game?recordTable(scores,game,[uid,partner].filter(Boolean)):[]
 const recent=game&&round?.finished?recentFor(history,game,difficulty,8):[]
 const recentTop=Math.max(1,...recent.map(r=>r.score))
 const board=<section className="score-board arcade-board" aria-label={`Rekorlar · ${config[0]}`}><Plate plate={view.me} side="me"/><div className="board-mid" aria-hidden="true"><Trophy size={16} weight="fill"/><small>{config[0]}</small></div><Plate plate={view.partner} side="partner"/>{round&&!round.finished&&<div className={`board-race ${race.beaten?'is-beaten':''}`}><span className="board-race-track" aria-hidden="true"><i style={{transform:`scaleX(${race.share})`}}/></span><small>{race.text}</small></div>}{view.leaders.length>0&&<small className="board-leader">Lider: {view.leaders.join(' ve ')} · {fmt(view.leaderScore)}</small>}</section>
 const items=!round?[]:game==='memory'?round.cards.map((v,i)=>({id:i,x:(i%4-1.5)*2,y:.3,z:(Math.floor(i/4)-(Math.ceil(round.cards.length/4)-1)/2)*2.4,w:1.55,h:.3,d:1.9,label:String(v+1),card:true,flip:!(round.open.includes(i)||round.matched.includes(i)),matched:round.matched.includes(i),wrong:round.open.length===2&&round.open.includes(i)&&!round.matched.includes(i),enabled:active&&!round.matched.includes(i),color:round.matched.includes(i)?'#9acfa7':'#ba98ce'})):game==='catch'?Array.from({length:9},(_,i)=>({id:i,x:(i%3-1)*2.7,y:round.target===i?.6:-.2,z:(Math.floor(i/3)-1)*2.7,model:'catch/catch_'+(round.target===i?['ball','mouse','paw','yarn'][i%4]:'target'),ball:round.target===i,w:round.target===i?1:1.6,h:round.target===i?1:.15,d:round.target===i?1:1.6,enabled:active,wrong:round.target!==i&&missed(i),color:round.target===i?'#e99b7c':'#8da8b0'})):round.numbers.map((v,i)=>({id:v,x:(i%4-1.5)*2.2,y:v<round.next?-.4:.4,z:(Math.floor(i/4)-1)*2.5,w:1.65,h:v<round.next?.2:1,d:1.65,label:String(v),collected:v<round.next,enabled:active&&v>=round.next,wrong:v>=round.next&&missed(v),color:v<round.next?'#a2c6b1':'#ebc28b'}))
 const overlays=<>{pop&&!round?.finished&&<span key={pop.id} className="combo-pop" aria-hidden="true"><i/>{pop.text}</span>}{toast&&!round?.finished&&<span key={toast.id} className="record-toast" aria-hidden="true"><Trophy size={15} weight="fill"/>Rekor kırıldı!</span>}</>
 return <><fieldset className="difficulty"><legend>Zorluk seviyesi</legend>{Object.entries(levels).map(([id,c])=><button key={id} aria-pressed={difficulty===id} onClick={()=>setDifficulty(id)}>{c[0]}</button>)}</fieldset><div className="game-catalog">{games.map(([id,,title])=><article className={`game-card game-tile-${id}`} key={id}><span className="game-tile-icon">{tileArt[id]}</span><h3>{title}</h3><p className="game-duration">{id==='stack'?'Süresiz':`${config[1]} sn`}</p><button className="primary-button" onClick={()=>start(id)}><Play size={12} weight="fill"/> Oyna</button><small className="game-personal-best">En iyi: {bestLabel(id)}</small></article>)}</div>{game&&round&&createPortal(<div className={`game-fullscreen arcade-3d game-${game} ${round.finished ? "round-finished" : ""} ${calm?'arcade-calm':''}`} role="dialog" aria-modal="true" aria-label="Tam ekran oyun"><header><span className="arcade-title-icon" aria-hidden="true">{tileArt[game]}</span><h2>{title}</h2><button autoFocus onClick={()=>setGame(null)}>✕ Çık</button></header>{board}<div className="game-fullscreen-body"><div className="arcade-stage">
  <div className="arcade-hud" aria-label={`${config[0]} · ${game==='stack'?'Süresiz':`${left} sn`}${game!=='stack'?` · ${round.score} puan`:''}`}><span className="hud-chip"><PawPrint size={14} weight="fill" aria-hidden="true"/>{config[0]}</span><span key={hurry?left:'calm'} className={`hud-chip hud-time ${hurry?'hud-hurry':''}`} style={{'--share':share}}><Timer size={14} weight="bold" aria-hidden="true"/>{game==='stack'?'Süresiz':`${left} sn`}<i aria-hidden="true"/></span>{detail&&<span className="hud-chip"><Star size={14} weight="fill" aria-hidden="true"/>{detail}</span>}</div>
  <div className="arcade-scene-wrap">{game==='stack'?<StackGame key={'stack:'+round.gen} difficulty={difficulty} hold={intro} onReady={()=>markReady(round.gen)} onFloors={setFloors} onFinish={finish}/>:<GameScene key={generation.current} score={round.score} onHit={tap} onReady={()=>markReady(round.gen)} items={items}>{overlays}</GameScene>}
  {game==='stack'&&overlays}
  {hurry&&<i key={'hurry'+left} className="hurry-vignette" aria-hidden="true"/>}
  {intro&&<div className={`arcade-countdown ${waiting?'arcade-waiting':''}`} role="status" aria-live="assertive">{waiting?<small>Oyun hazırlanıyor…</small>:<><span key={countdown}>{countdown}</span><small>Hazır ol…</small></>}</div>}
  {go&&<div className="arcade-countdown arcade-go" aria-hidden="true"><span>Başla!</span></div>}
  </div>
  {round.finished?<div className={`arcade-result ${round.won?'result-won':'result-lost'} ${newBest?'result-best':''}`} role="group" aria-label="Oyun sonucu">{round.won&&<Confetti/>}{newBest&&<PawBurst/>}
   <div className="result-hero"><CatMood mood={round.won?'happy':'sad'}/><div className="result-heading"><span className="result-chip">{title} · {config[0]}</span><h3>{resultTitle}</h3></div></div>
   <div className="result-score-row"><CountUp value={round.score} calm={calm}/><span className="result-unit">puan{game==='stack'?` · ${round.score/10} kat`:''}</span></div>
   {newBest?<span className="best-ribbon"><Trophy size={13} weight="fill" aria-hidden="true"/> Yeni rekor!{round.best!==null?` · +${round.score-round.best}`:''}</span>:round.best!==null&&<span className="best-gap">Rekorun {fmt(round.best)} · {Math.max(0,round.best-round.score)} puan uzakta</span>}
   <div className="result-compare">{[{...view.me,score:myBest>=0?myBest:null,side:'me'},view.partner&&{...view.partner,side:'partner'}].filter(Boolean).map(p=>{const top=Math.max(1,myBest??0,view.partner?.score??0);return <div key={p.side} className={`compare-row compare-${p.side}`}><span className="compare-name">{p.side==='me'?'Sen':p.fullName}</span><span className="compare-bar" aria-hidden="true"><i style={{transform:`scaleX(${Math.max(.03,(p.score??0)/top)})`}}/></span><b>{fmt(p.score)}</b></div>})}</div>
   {view.partner&&<p className="result-rival">{rivalLine(myBest>=0?myBest:null,view.partner)}</p>}
   <div className="result-panels">
    <table className="result-table"><caption>Rekor tablosu</caption><thead><tr><th scope="col">Seviye</th><th scope="col">Sen</th>{partner&&<th scope="col">{view.partner?.fullName||'Partner'}</th>}</tr></thead><tbody>{table.map(row=><tr key={row.difficulty} className={row.difficulty===difficulty?'is-current':''}><th scope="row">{row.label}</th>{row.cells.map((v,i)=><td key={i} className={row.leader[i]?'is-top':''}>{row.leader[i]&&<Crown/>}{fmt(v)}</td>)}</tr>)}</tbody></table>
    {recent.length>0&&<figure className="result-history"><figcaption>Son oyunların · {config[0]}</figcaption><ol>{recent.map((r,i)=><li key={r.at+':'+i} className={`${i===recent.length-1?'is-latest':''} ${r.won?'is-won':''}`}><i aria-hidden="true" style={{transform:`scaleY(${Math.max(.06,r.score/recentTop)})`}}/><span>{fmt(r.score)}</span></li>)}</ol></figure>}
   </div>
   <p className="round-result" role="status">{notice}</p>
   <div className="result-actions"><button className="primary-button" onClick={()=>start(game)}><ArrowCounterClockwise size={14} weight="bold" aria-hidden="true"/> Yeniden oyna</button><button className="result-exit" onClick={()=>setGame(null)}><SignOut size={14} weight="bold" aria-hidden="true"/> Çık</button></div>
  </div>:<><p className="round-result" role="status">{notice}</p>{!active&&!intro&&<button className="primary-button" onClick={()=>start(game)}>Yeniden oyna</button>}</>}
 </div></div></div>,document.body)}</>
}
