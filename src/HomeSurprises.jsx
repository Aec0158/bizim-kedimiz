import {useState} from 'react'
import {GIFT_KINDS,ALL_GIFT_KINDS,unreadGifts} from './sharedLife.js'
const icons={flower:'💐',tea:'🍵',star:'🌟',hug:'💗'}
export default function HomeSurprises({data,uid,onHug,onOpen}){
 const [later,setLater]=useState(false),[opened,setOpened]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const gifts=unreadGifts(data.gifts,uid),gift=gifts[0]
 async function open(){if(busy)return;setBusy(true);setError('');try{await onOpen(gift);setOpened(gift);setLater(false)}catch{setError('Sürpriz açılamadı. Bağlantını kontrol edip yeniden dene.')}finally{setBusy(false)}}
 const name=sender=>typeof data.profiles?.[sender]?.name==='string'?data.profiles[sender].name:'Partnerin'
 return <><button className="home-hug" aria-label="Sarıl gönder" onClick={onHug}>💗 Sarıl gönder</button>{gift&&(later?<button className="surprise-reminder" onClick={()=>setLater(false)}>🎁 {gifts.length} okunmamış sürpriz · Göster</button>:<aside className="home-surprise" aria-label="Sana bir sürpriz var"><span className="surprise-icon" aria-hidden="true">{icons[gift.kind]}</span><div><b>{name(gift.sender)} sana bir sürpriz gönderdi!</b><p>{ALL_GIFT_KINDS[gift.kind]} · {gifts.length} okunmamış</p>{gift.note&&<p className="surprise-preview">{gift.note.split(/\r?\n/)[0]}</p>}<button disabled={busy} onClick={open}>Aç</button><button disabled={busy} onClick={()=>setLater(true)}>Sonra</button>{error&&<p role="alert">{error}</p>}</div></aside>)}{opened&&<section className="home-surprise gift-reveal" role="status"><span className="surprise-icon" aria-hidden="true">{icons[opened.kind]}</span><div><b>{name(opened.sender)} · {ALL_GIFT_KINDS[opened.kind]}</b><p>{opened.note||'İyi ki varsın!'} </p><button onClick={()=>setOpened(null)}>Kapat</button></div></section>}</>
}
