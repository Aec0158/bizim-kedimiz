import {memo,useCallback,useLayoutEffect,useEffect,useRef,useState} from 'react'
import {Paperclip,Camera,VideoCamera,Eye, X, Play, Lock} from '@phosphor-icons/react'
import {ref,get,onValue,set,serverTimestamp} from 'firebase/database'
import {registerPlugin} from '@capacitor/core'
import {db} from './firebase.js'
import useChatScroll from './useChatScroll.js'
import {prepareAttachment,sendChatItem,removeMedia,loadMedia,outbox} from './chatStore.js'
import './chat.css'
const secure=registerPlugin('SecureMedia')
function Viewer({content,mime,once,name,onClose}){
 const canvas=useRef(),[holding,setHolding]=useState(!once)
 const closeRef=useRef(onClose);closeRef.current=onClose
 useEffect(()=>{
  let source,frame,dead=false,url
  const target=canvas.current,ctx=target.getContext('2d')
  const blackout=()=>{if(dead)return;dead=true;ctx.clearRect(0,0,target.width,target.height);if(source instanceof HTMLVideoElement){source.pause();source.src='';source.load()}if(source instanceof HTMLImageElement)source.src='';if(url)URL.revokeObjectURL(url);cancelAnimationFrame(frame);closeRef.current()}
  const draw=()=>{if(dead)return;const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;if(w&&h){target.width=Math.max(640,w);target.height=Math.round(h*target.width/w);ctx.drawImage(source,0,0,target.width,target.height);ctx.fillStyle='rgba(255,255,255,.55)';ctx.font=`${Math.max(16,target.width/35)}px sans-serif`;for(let y=40;y<target.height;y+=Math.max(100,target.height/4))ctx.fillText(`${name} · ${new Date().toLocaleString('tr-TR')}`,15,y,target.width-30)}if(mime.startsWith('video/'))frame=requestAnimationFrame(draw)}
  if(mime.startsWith('video/')){source=document.createElement('video');source.playsInline=true;source.loop=true;source.onloadeddata=()=>{source.play().catch(()=>{});draw()}}else{source=new Image();source.onload=draw}
  source.src=content
  const events=['blur','pagehide','resize','beforeprint'];events.forEach(e=>window.addEventListener(e,blackout));const visibility=()=>{if(document.hidden)blackout()};document.addEventListener('visibilitychange',visibility)
  // Browsers expose no API to discover capture initiated by another app/tab.
  if(once)secure.setSecure({enabled:true}).catch(()=>{})
  return()=>{dead=true;cancelAnimationFrame(frame);events.forEach(e=>window.removeEventListener(e,blackout));document.removeEventListener('visibilitychange',visibility);if(source instanceof HTMLVideoElement){source.pause();source.src='';source.load()}else source.src='';ctx.clearRect(0,0,target.width,target.height);secure.setSecure({enabled:false}).catch(()=>{})}
 },[content,mime,once,name])
 return <div className="media-viewer" role="dialog" aria-modal="true" aria-label="Medya görüntüleyici" onContextMenu={e=>e.preventDefault()} onDragStart={e=>e.preventDefault()}><button onClick={onClose}>Kapat</button><canvas ref={canvas} className={holding?'':'concealed'} aria-label="Özel medya"/>{once&&<button className="hold-media" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setHolding(true)}} onPointerUp={()=>setHolding(false)} onPointerCancel={()=>setHolding(false)} onKeyDown={e=>{if(e.key===' ')setHolding(true)}} onKeyUp={()=>setHolding(false)}>Görmek için basılı tut</button>}<p>Ekran görüntüsü uygulama içinde engellenir; tarayıcıdan kullanımda tamamen engellenemez.</p></div>
}
function NormalViewer({content,mime,onClose}){
 const [zoom,setZoom]=useState(false)
 useEffect(()=>{const key=e=>{if(e.key==='Escape')onClose()};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[onClose])
 return <div className="media-viewer normal-viewer" role="dialog" aria-modal="true" aria-label="Medya görüntüleyici"><button autoFocus onClick={onClose}>Kapat</button>{mime.startsWith('video/')?<video src={content} controls autoPlay playsInline/>:<><button onClick={()=>setZoom(!zoom)}>{zoom?'Sığdır':'Yakınlaştır'}</button><div className="photo-viewport"><img className={zoom?'zoomed':''} src={content} alt="Sohbet fotoğrafı"/></div></>}</div>
}
function MediaCard({room,id,meta,uid,onOpen}){
 const [content,setContent]=useState(''),[progress,setProgress]=useState(0),[error,setError]=useState(''),[duration,setDuration]=useState('')
 useEffect(()=>{let alive=true;if(meta.ready&&!meta.once)loadMedia(room,id,meta,n=>alive&&setProgress(n)).then(v=>{if(alive)setContent(v)}).catch(e=>{if(alive)setError(e.message)});return()=>{alive=false}},[room,id,meta.token,meta.ready,meta.once])
 const video=meta.mime.startsWith('video/'),title=video?'Video':'Fotoğraf'
 if(meta.once)return <button className="once-card" disabled={!meta.ready||!!meta.openedAt||meta.sender===uid} onClick={()=>onOpen(id,meta)}><Lock weight="fill" size={28}/><span>{meta.sender===uid?`Gönderildi · ${meta.openedAt?'Açıldı':'henüz açılmadı'}`:meta.openedAt?'Açıldı':`Tek görüntülük ${video?'video':'fotoğraf'} · Açmak için dokun`}</span></button>
 return <button className="media-card" aria-label={title} disabled={!content} onClick={()=>onOpen(id,meta,content)}>{content?video?<><video src={content} muted playsInline preload="metadata" onLoadedMetadata={e=>setDuration(`${Math.floor(e.target.duration/60)}:${String(Math.floor(e.target.duration%60)).padStart(2,'0')}`)}/><span className="video-play"><Play weight="fill" size={30}/></span><span className="video-duration">{duration}</span></>:<img src={content} alt="Fotoğraf"/>:<span className="media-skeleton">{error||`İndiriliyor · %${progress}`}</span>}</button>
}
// Native disclosure keeps message actions available to keyboard and touch users.
function MessageTools({message,onManage,children}){
 const menu=useRef(null),timer=useRef(null)
 const cancel=()=>clearTimeout(timer.current)
 useEffect(()=>{const dismiss=e=>{if(e.type==='keydown'&&e.key!=='Escape')return;if(e.type==='keydown'||!menu.current?.parentElement.contains(e.target))menu.current?.removeAttribute('open')};document.addEventListener('pointerdown',dismiss);document.addEventListener('keydown',dismiss);return()=>{cancel();document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)}},[])
 const show=()=>{if(menu.current)menu.current.open=true}
 return <div className="message-tools" onContextMenu={e=>{e.preventDefault();show()}}><div onPointerDown={e=>{if(e.button===0)timer.current=setTimeout(show,550)}} onPointerUp={cancel} onPointerCancel={cancel} onPointerMove={cancel}>{children}</div><details ref={menu} className="message-actions"><summary aria-label="Mesaj işlemleri">⋯</summary><div>{message.mediaId===undefined&&<button type="button" onClick={()=>{menu.current.open=false;onManage(message)}}>Düzenle</button>}<button type="button" onClick={()=>{menu.current.open=false;onManage(message,true)}}>Sil</button></div></details></div>
}
function dayLabel(at){const day=new Date(at);day.setHours(0,0,0,0);const today=new Date();today.setHours(0,0,0,0);return day.getTime()===today.getTime()?'Bugün':day.getTime()===today.getTime()-86400000?'Dün':day.toLocaleDateString('tr-TR')}
function ChatContent({active,room,uid,person,messages,partnerRead,partner,online,label,live,onDemoSend,onManage}){
 const [text,setText]=useState(''),[once,setOnce]=useState(false),[index,setIndex]=useState({}),[pending,setPending]=useState([]),[status,setStatus]=useState(''),[viewer,setViewer]=useState(null),[connected,setConnected]=useState(false)
 const [attachment,setAttachment]=useState(null)
 const scroll=useChatScroll(active,messages),working=useRef(false),alive=useRef(true),viewerRef=useRef(null)
 useEffect(()=>{if(!active)return;const viewport=window.visualViewport;const update=()=>document.documentElement.style.setProperty('--chat-height',`${viewport?.height||window.innerHeight}px`);update();viewport?.addEventListener('resize',update);return()=>{viewport?.removeEventListener('resize',update);document.documentElement.style.removeProperty('--chat-height')}},[active])
 const scope=`${room}:${uid}`
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 useEffect(()=>{if(!live||!db)return;return onValue(ref(db,'.info/connected'),s=>setConnected(s.val()===true))},[live])
 useEffect(()=>{if(!live||!db||!uid)return;return onValue(ref(db,`rooms/${room}/mediaIndex`),s=>setIndex(s.val()||{}))},[room,uid,live])
 async function refresh(){const all=await outbox('getAll');if(alive.current)setPending(all.filter(x=>x.scope===scope))}
 useEffect(()=>{refresh().catch(e=>setStatus(e.message))},[scope])
 async function flush(){if(working.current||!connected)return;working.current=true;try{const items=(await outbox('getAll')).filter(x=>x.scope===scope);for(const item of items){setStatus('Gönderiliyor…');try{await sendChatItem(room,uid,person,item,n=>alive.current&&setStatus(`Yükleme %${n}`));await outbox('delete',item.id);await refresh();setStatus('Gönderildi')}catch(e){setStatus(`Kuyrukta · ${e.message} Yeniden dene.`);break}}}finally{working.current=false}}
 useEffect(()=>{flush();const retry=setInterval(flush,15000);return()=>clearInterval(retry)},[connected,scope])
 useEffect(()=>{
  if(!active||!live||!uid)return
  const node=scroll.containerRef.current
  const mark=()=>{if(document.hidden||!node)return;const visible=messages.filter(m=>m.senderUid!==uid).filter(m=>{const element=node.querySelector(`[data-message="${m.id}"]`);if(!element)return false;const r=element.getBoundingClientRect(),b=node.getBoundingClientRect();return r.top<b.bottom&&r.bottom>b.top});const last=Math.max(0,...visible.map(m=>m.at));if(last)set(ref(db,`rooms/${room}/reads/${uid}`),last).catch(()=>{})}
  const observer=new IntersectionObserver(mark,{root:node,threshold:.5});node?.querySelectorAll('[data-message]').forEach(el=>observer.observe(el));node?.addEventListener('scroll',mark);document.addEventListener('visibilitychange',mark);const timer=setTimeout(mark,400)
  return()=>{observer.disconnect();node?.removeEventListener('scroll',mark);document.removeEventListener('visibilitychange',mark);clearTimeout(timer)}
 },[active,messages,room,uid,live])
 async function enqueue(media){try{if(!live){if(media)throw new Error('Medya için hesapla giriş yap.');await onDemoSend(text);setText('');return}const recipient=partner;if(media&&!recipient)throw new Error('Önce partnerin odaya katılmalı.');await outbox('put',{id:crypto.randomUUID(),scope,text,media,once,recipient});setText('');await refresh();setStatus(connected?'Kuyrukta':'Çevrimdışı · kuyrukta');flush()}catch(e){setStatus(e.message)}}
 async function choose(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;setStatus('Medya hazırlanıyor…');try{const media=await prepareAttachment(file);setAttachment({media,url:URL.createObjectURL(file),type:media.mime,size:file.size});setStatus('')}catch(e){setStatus(e.message)}}
 async function close(){secure.setSecure({enabled:false}).catch(()=>{});const current=viewerRef.current;viewerRef.current=null;setViewer(null);if(current?.once){try{await removeMedia(room,current.id);setStatus('Tek görüntülemelik medya silindi.')}catch(e){setStatus('Silme bekliyor; bağlantı gelince yeniden denenecek.');await outbox('put',{id:`delete-${scope}-${current.id}`,scope:`delete:${scope}`,mediaId:current.id,token:current.token})}}}
 useEffect(()=>{if(!connected)return;outbox('getAll').then(async all=>{for(const item of all.filter(x=>x.scope===`delete:${scope}`)){try{if((await get(ref(db,`rooms/${room}/mediaIndex/${item.mediaId}`))).val()?.token===item.token)await removeMedia(room,item.mediaId);await outbox('delete',item.id)}catch{}}})},[connected,scope])
 useEffect(()=>()=>{const v=viewerRef.current;if(v?.once)removeMedia(room,v.id).catch(()=>{})},[room])
 useEffect(()=>{
  if(!connected)return
  const clean=()=>{for(const [id,m]of Object.entries(index))if(m.once&&m.recipient===uid&&m.openedAt&&m.openedAt<Date.now()-60000&&viewerRef.current?.id!==id)removeMedia(room,id).catch(()=>{})}
  clean();const timer=setInterval(clean,30000);return()=>clearInterval(timer)
 },[connected,index,room,uid])
 async function open(id,meta,cached){if(viewerRef.current)return;viewerRef.current={id,once:false};try{if(meta.once&&meta.sender===uid)throw new Error('Tek görüntülemelik medyayı yalnız alıcı açabilir.');if(meta.once){viewerRef.current={id,once:true,token:meta.token};await secure.setSecure({enabled:true}).catch(()=>{});}const content=cached||await loadMedia(room,id,meta,n=>setStatus(`İndirme %${n}`));const v={id,...meta,content};viewerRef.current=v;setViewer(v);setStatus('')}catch(e){setStatus(e.message);if(meta.once)await close();else viewerRef.current=null}}
 return <><h1>Notlarımız ♡</h1><section className="chat-card"><div className="chat-head"><b>Bizim küçük sohbetimiz</b><span>{online?'Partnerin çevrimiçi':label}</span></div><div className="messages" ref={scroll.containerRef}>{messages.map((m,i)=>{const meta=index[m.mediaId],valid=meta?.token===m.mediaToken;return <div className="message-group" key={m.id}>{(i===0||dayLabel(messages[i-1].at)!==dayLabel(m.at))&&<div className="day-divider">{dayLabel(m.at)}</div>}<div data-message={m.id} key={m.id} className={`message-row ${m.senderUid===uid?'mine':''}`}><div className="bubble-wrap"><small>{m.sender}</small>{m.senderUid===uid?<MessageTools message={m} onManage={onManage}><div className="bubble">{m.mediaId!==undefined?valid?<><MediaCard room={room} id={m.mediaId} meta={meta} uid={uid} onOpen={open}/>{meta.sender===uid&&!meta.openedAt&&<button onClick={()=>removeMedia(room,m.mediaId).catch(e=>setStatus(e.message))}>Medyayı sil</button>}</>:'Açıldı / silindi':m.text}</div></MessageTools>:<div className="bubble">{m.mediaId!==undefined?valid?<><MediaCard room={room} id={m.mediaId} meta={meta} uid={uid} onOpen={open}/>{meta.sender===uid&&!meta.openedAt&&<button onClick={()=>removeMedia(room,m.mediaId).catch(e=>setStatus(e.message))}>Medyayı sil</button>}</>:'Açıldı / silindi':m.text}</div>}<small>{new Date(m.at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})} {m.senderUid===uid&&partnerRead>=m.at?'Görüldü ✓✓':''}</small></div></div></div>})}</div>{attachment&&<div className="attachment-preview">{attachment.type.startsWith('video/')?<video src={attachment.url} muted/>:<img src={attachment.url} alt="Seçilen medya"/>}<span>{(attachment.size/1024/1024).toFixed(2)} MB</span><button type="button" aria-label="Eki kaldır" onClick={()=>{URL.revokeObjectURL(attachment.url);setAttachment(null)}}><X size={20}/></button><button type="button" aria-pressed={once} onClick={()=>setOnce(!once)}><Eye weight="fill" size={20}/> Tek görüntüleme {once?'açık':'kapalı'}</button></div>}<form className="message-form" onSubmit={e=>{e.preventDefault();if(attachment){enqueue(attachment.media);URL.revokeObjectURL(attachment.url);setAttachment(null)}else enqueue()}}><input value={text} maxLength={300} placeholder="Ona küçük bir not bırak…" onChange={e=>setText(e.target.value)}/><button disabled={!text.trim()&&!attachment}>Gönder</button></form><div className="chat-attachments"><label aria-label="Galeriden medya" title="Galeri"><Paperclip size={22} weight="fill"/><input aria-label="Galeriden medya" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={choose}/></label><label className="camera-capture" aria-label="Fotoğraf çek" title="Fotoğraf çek"><Camera size={22} weight="fill"/><input aria-label="Fotoğraf çek" type="file" accept="image/*" capture="environment" onChange={choose}/></label><label className="camera-capture" aria-label="Video çek" title="Video çek"><VideoCamera size={22} weight="fill"/><input aria-label="Video çek" type="file" accept="video/*" capture="environment" onChange={choose}/></label></div><p role="status">{status} {pending.length>0&&`${pending.length} gönderi kuyrukta`}</p>{pending.length>0&&<button onClick={flush}>Yeniden dene</button>}<details><summary>Medya alanı · {Object.keys(index).length}/18</summary><p>En fazla 144 MB kodlanmış medya. Video: 30 sn / 6 MB. Fotoğraflar sıkıştırılır.</p><button onClick={async()=>{try{for(const [id,m]of Object.entries(index))if(m.sender===uid&&!m.openedAt)await removeMedia(room,id);setStatus('Kendi medyaların temizlendi.')}catch(e){setStatus(e.message)}}}>Kendi eski medyalarımı temizle</button></details></section>{viewer&&(viewer.once?<Viewer {...viewer} name={person} onClose={close}/>:<NormalViewer {...viewer} onClose={close}/>)}</>
}

// App's clock changes every second; callback identity alone must not redraw notes.
const MemoChatContent=memo(ChatContent)
export default function ChatPanel(props){
 const latest=useRef(props)
 useLayoutEffect(()=>{latest.current=props})
 const onManage=useCallback((...args)=>latest.current.onManage(...args),[])
 const onDemoSend=useCallback((...args)=>latest.current.onDemoSend(...args),[])
 return <MemoChatContent {...props} onManage={onManage} onDemoSend={onDemoSend}/>
}
