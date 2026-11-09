import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import MemoryGame from './MemoryGame.jsx'
import { growthStage, badgesFor, accessories, roomStyles, toys } from './petLife.js'
import { progressFor } from './progression.js'
export default function Playroom({ data, now, onPlay, onCustomize }) {
  const progress = progressFor(data.careLog, now)
  const unlockLevel = Math.floor((data.pet.careCount || 0) / 10) + 1
  const [round, setRound] = useState(null)
  const [message, setMessage] = useState('')
  const [section, setSection] = useState('games')
  const [game, setGame] = useState(null)
  const saving = useRef(false)
  useEffect(() => {
    if (!game) return
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const close = event => { if (event.key === 'Escape') setGame(null) }
    document.addEventListener('keydown', close)
    return () => { document.body.style.overflow = old; document.removeEventListener('keydown', close) }
  }, [game])
  const active = round && round.end > now && round.score < 8
  useEffect(() => { if (round && round.end <= now && round.score < 8) setMessage('Süre doldu. Yeniden deneyebilirsin!') }, [now, round])
  async function hit(index) {
    if (!active || index !== round.target || saving.current) return
    const score = round.score + 1
    setRound({ ...round, score, target: (index + 1 + Math.floor(Math.random() * 8)) % 9 })
    if (score === 8) {
      saving.current = true
      try { const ok = await onPlay(); setMessage(ok ? 'Harika! Oyun bakımı tamamlandı, +10 deneyim.' : 'Oyun bitti. Bakım bekleme süresini veya bağlantını kontrol et.') }
      finally { saving.current = false }
    }
  }
  return <section className="playroom"><header className="playroom-header"><span className="eyebrow">BİRLİKTE BÜYÜYORUZ</span><h2>Oyun ve gelişim</h2><p>Kedinizle oynayın, birlikte ilerleyin.</p><nav className="playroom-nav" aria-label="Oyun menüsü">{[['games','🎮 Oyunlar'],['progress','🐾 Gelişim'],['custom','🏡 Kişiselleştir']].map(([id,label])=><button key={id} aria-current={section===id?'page':undefined} onClick={()=>setSection(id)}>{label}</button>)}</nav></header><div className="playroom-content"><div className="playroom-summary"><span className="eyebrow">BİRLİKTE BÜYÜYORUZ</span><h2>Seviye {progress.level} · {progress.level < 3 ? 'Minik pati' : progress.level < 6 ? 'Meraklı kedi' : 'Evin neşesi'}</h2><progress aria-label="Bir sonraki seviyeye ilerleme" max="100" value={progress.remainder}/><p>{progress.xp} deneyim · Sonraki seviyeye {100 - progress.remainder} kaldı</p></div><div className="playroom-stage"><h3>{growthStage(data.pet.careCount).title}</h3><p>10 bakımda genç, 30 bakımda yetişkin olur. Her evrede görünümü büyür.</p><div className="badge-list">{badgesFor(data.careLog).map(badge => <span key={badge.id} className={badge.earned ? "earned" : "locked"} title={badge.detail}>{badge.icon} {badge.title}{badge.earned ? " ✓" : " · Kilitli"}</span>)}</div></div><div className="quest playroom-quest"><h3>Bugünün ortak görevi {progress.complete ? '✓' : ''}</h3><p>3 bakım: {progress.care}/3 · Bakım yapan kişi: {progress.partners}/2</p><p>İkiniz birlikte tamamlayınca otomatik +30 deneyim.</p></div><div className="game-card" hidden={section!=='games'}><h3>🧶 Oyuncağı yakala</h3><p>20 saniyede 8 oyuncağı yakala.</p><button className="primary-button" onClick={() => { setGame('toy'); setMessage(''); setRound({score:0,target:Math.floor(Math.random()*9),end:Date.now()+20000}) }}>Oyuna başla</button></div><div className="game-card" hidden={section!=='games'}><h3>🐾 Pati hafızası</h3><p>Kartları aç ve dört çifti bul.</p><button className="primary-button" onClick={()=>setGame('memory')}>Hafıza oyununu başlat</button></div>{game && createPortal(<div className="game-fullscreen" role="dialog" aria-modal="true" aria-label="Tam ekran oyun"><header><h2>{game==='toy'?'Oyuncağı yakala':'Pati hafızası'}</h2><button autoFocus onClick={()=>setGame(null)}>✕ Oyundan çık</button></header><div className="game-fullscreen-body">{game==='toy'?<div>{round && <><p role="status">{round.score}/8 · {Math.max(0, Math.ceil((round.end - now) / 1000))} saniye</p><div className="toy-grid">{Array.from({ length: 9 }, (_, i) => <button key={i} disabled={!active} aria-label={round.target === i ? 'Oyuncağı yakala' : 'Boş alan'} onClick={() => hit(i)}>{active && round.target === i ? '🧶' : '·'}</button>)}</div></>}<p role="status">{message}</p><button className="primary-button" disabled={active} onClick={() => { setMessage(''); setRound({score:0,target:Math.floor(Math.random()*9),end:Date.now()+20000}) }}>Yeniden oyna</button></div>:<MemoryGame onWin={onPlay} disabled={false}/>}</div></div>, document.body)}<div className="playroom-progress" hidden={section!=='progress'}><h3>🏅 Rozet koleksiyonu</h3><div className="badge-list">{badgesFor(data.careLog).map(badge => <span key={badge.id} className={badge.earned ? "earned" : "locked"}>{badge.icon} {badge.title}{badge.earned ? " ✓" : " · Kilitli"}</span>)}</div><h3>Bugünkü ortak görev</h3><p>{progress.care}/3 bakım · {progress.partners}/2 kişi</p></div><div className="playroom-custom" hidden={section!=='custom'}><h3>🏡 Minik evinizi süsleyin</h3><p>Her 10 bakımda yeni görünüm aşaması açılır; görev bonusları deneyime eklenir.</p><div className="custom-options">{[['peach', 'Şeftali', 1], ['silver', 'Gümüş', 2], ['cocoa', 'Kakao', 3]].map(([id, label, level]) => <button key={id} disabled={unlockLevel < level} aria-pressed={(data.pet.coat || 'peach') === id} onClick={() => onCustomize('coat', id)}>{label} {unlockLevel < level ? `🔒 Aşama ${level}` : ''}</button>)}</div><div className="custom-options">{[['flower', '🌸 Çiçek', 1], ['cushion', '🛏️ Minder', 2], ['castle', '🏰 Kedi evi', 4]].map(([id, label, level]) => <button key={id} disabled={unlockLevel < level} aria-pressed={(data.pet.decor || 'flower') === id} onClick={() => onCustomize('decor', id)}>{label} {unlockLevel < level ? `🔒 Aşama ${level}` : ''}</button>)}</div>{[["accessory", "Aksesuar", accessories, "none"],["roomStyle", "Oda atmosferi", roomStyles, "warm"],["toy", "Oyuncak", toys, "yarn"]].map(([field,label,options,fallback]) => <div key={field}><h4>{label}</h4><div className="custom-options">{options.map(([id,title,count]) => <button key={id} disabled={(data.pet.careCount || 0) < count} aria-pressed={(data.pet[field] || fallback) === id} onClick={() => onCustomize(field,id)}>{title}{(data.pet.careCount || 0) < count ? ` · ${count} bakım 🔒` : ""}</button>)}</div></div>)}</div></div></section>
}
