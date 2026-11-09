import { useEffect, useRef, useState } from 'react'
export default function MemoryGame({ onWin, disabled }) {
 const [cards, setCards] = useState([]), [open, setOpen] = useState([]), [matched, setMatched] = useState([]), [moves, setMoves] = useState(0), [message, setMessage] = useState('')
 const locked = useRef(false)
 useEffect(() => { if (open.length !== 2) return; const timer = setTimeout(() => { setOpen([]); locked.current = false }, 650); return () => clearTimeout(timer) }, [open])
 function start() { locked.current = false; setCards(['🐟','🐟','🧶','🧶','🐾','🐾','🌸','🌸'].map(value => ({ value, order: crypto.getRandomValues(new Uint32Array(1))[0] })).sort((a,b) => a.order-b.order).map(c => c.value)); setOpen([]); setMatched([]); setMoves(0); setMessage('') }
 async function flip(i) {
  if (disabled || locked.current || matched.includes(i) || open.includes(i)) return
  const next = [...open,i]; setOpen(next)
  if (next.length < 2) return
  locked.current = true; setMoves(m => m+1)
  if (cards[next[0]] === cards[next[1]]) {
   const done = [...matched,...next]; setMatched(done)
   if (done.length === cards.length) { setMessage('Eşleşmeler tamamlandı!'); const saved = await onWin(); setMessage(saved ? 'Tebrikler! +10 deneyim kazandınız.' : 'Oyun tamamlandı; bakım şu anda kaydedilemedi.') }
  }
 }
 return <section><h3>Pati hafızası</h3><p>4 çifti eşleştir. Aynı cihazda sırayla oynayabilirsiniz.</p><button className="primary-button" disabled={disabled} onClick={start}>{cards.length ? 'Yeniden başla' : 'Hafıza oyununu başlat'}</button><p>{moves} hamle · {matched.length/2}/4 çift</p><div className="memory-grid">{cards.map((value,i) => <button key={i} disabled={disabled || matched.includes(i)} aria-label={`Kart ${i+1}${open.includes(i) || matched.includes(i) ? ` ${value}` : ''}`} onClick={() => flip(i)}>{open.includes(i) || matched.includes(i) ? value : '?'}</button>)}</div><p role="status">{message}</p></section>
}
