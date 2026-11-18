import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {firebaseReady} from './firebase.js'
import {LIVE_GAMES,serverNow,pendingInvite} from './liveGames.js'
import {watchLive,watchOffset,join,closeLive} from './liveGameStore.js'
import './live-games.css'
// Only invitation data and a one-second expiry clock run outside the lazy playroom.
export default function LiveInvitations({room,uid,profiles={},onJoin,hidden}){
 const [sessions,setSessions]=useState({}),[offset,setOffset]=useState(0),[clock,setClock]=useState(Date.now()),[busy,setBusy]=useState(false),[error,setError]=useState(''),[handled,setHandled]=useState(()=>new Set())
 useEffect(()=>{setSessions({});setError('');setHandled(new Set());if(!firebaseReady||!room||!uid)return;const offs=[watchLive(room,setSessions,()=>setError('Ortak oyunlara erişilemiyor.')),watchOffset(setOffset)];const timer=setInterval(()=>setClock(Date.now()),1000);return()=>{offs.forEach(off=>off());clearInterval(timer)}},[room,uid])
 const markHandled=id=>setHandled(prev=>new Set(prev).add(id))
 const now=serverNow(offset,clock),pending=pendingInvite(sessions,uid,handled,now)
 const perform=async fn=>{setBusy(true);setError('');try{await fn()}catch{setError('İşlem tamamlanamadı. Bağlantını kontrol edip yeniden dene.')}finally{setBusy(false)}}
 return pending&&!hidden?createPortal(<aside className="live-invite" role="alertdialog" aria-label="Oyun daveti"><b>{profiles[pending[1].host]?.name||'Partnerin'} seni {LIVE_GAMES[pending[1].kind]} oynamaya çağırıyor</b><p>{Math.ceil((pending[1].createdAt+120000-now)/1000)} sn</p><button disabled={busy} onClick={()=>perform(async()=>{const result=await join(room,pending[0]);if(!result.committed)throw Error('Davet kapandı');markHandled(pending[0]);onJoin(pending[0])})}>Katıl</button><button disabled={busy} onClick={()=>perform(async()=>{await closeLive(room,pending[0],uid);markHandled(pending[0])})}>Şimdi değil</button><p role="alert">{error}</p></aside>,document.body):null
}
