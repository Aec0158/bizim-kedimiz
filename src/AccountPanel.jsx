import {readStartupLogs} from './startupTrace.js'
import {readErrors} from './errorLog.js'
import {useEffect,useState} from 'react'
import {Bell, BellSlash as BellOff, DoorOpen, SignOut as LogOut, ShieldCheck, Trash as Trash2} from '@phosphor-icons/react'

function NotificationSettings({live,busy,enable,disable}){
 const [native,setNative]=useState(()=>document.documentElement.dataset.visitReminders)
 useEffect(()=>{
  const update=()=>setNative(document.documentElement.dataset.visitReminders)
  window.addEventListener('bizim-visit-reminder-state',update)
  update()
  return ()=>window.removeEventListener('bizim-visit-reminder-state',update)
 },[])
 if(native&&window.ReactNativeWebView){
  const status={
   checking:'Bildirim ayarı kontrol ediliyor…',
   on:'24 saatlik hatırlatma bu cihazda açık.',
   off:'Hatırlatma kapalı.',
   blocked:'Bildirimlere telefon ayarlarından izin ver.',
   error:'Hatırlatma ayarlanamadı. Tekrar deneyebilirsin.',
  }[native]
  const apply=command=>window.ReactNativeWebView.postMessage(`bizim-visit-reminder:${command}`)
  return <><div className="detail-symbol"><Bell size={25}/></div>
   <h2>Oyuna dönme hatırlatması</h2>
   <p>Bu cihazda oyuna 24 saat uğramadığında kedinden bir mesaj gelir. Her ziyaret süreyi yeniden başlatır.</p>
   <p className="account-state" role="status">{status}</p>
   <div className="account-actions">
    <button disabled={native==='checking'||native==='on'} onClick={()=>apply('enable')}><Bell size={17}/> Hatırlatmayı aç</button>
    <button disabled={native==='checking'||native==='off'} onClick={()=>apply('disable')}><BellOff size={17}/> Hatırlatmayı kapat</button>
   </div></>
 }
 return <><div className="detail-symbol"><Bell size={25}/></div><h2>Birbirinizden haberdar olun</h2>
  <p>Yeni notlar ve bakım hatırlatmaları bu cihaza gelsin. Özel not içeriği kilit ekranında gösterilmez.</p>
  <p className="account-state" role="status">{typeof Notification==='undefined'?'Bu tarayıcı bildirimleri desteklemiyor.':Notification.permission==='granted'?'Bu cihazda bildirim izni açık.':Notification.permission==='denied'?'Bildirimler tarayıcı ayarlarından engellenmiş.':'Bildirimler henüz açılmadı.'}</p>
  <div className="account-actions"><button disabled={busy||!live} onClick={enable}><Bell size={17}/> Bildirimleri aç</button><button disabled={busy||!live} onClick={disable}><BellOff size={17}/> Bildirimleri kapat</button></div></>
}

export default function AccountPanel({section='notifications',owner,partnerName,onRevoke,email,live,onLeave,onDelete,onNotifications,onDisableNotifications,onLogout}){
 const [confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 async function run(fn){setBusy(true);setNotice('');try{const result=await fn();setNotice(result||'İşlem tamamlandı.')}catch(e){setNotice(e.message||'İşlem tamamlanamadı.')}finally{setBusy(false)}}
 return <section className="account-panel focused-account">
 {section==='notifications'&&<NotificationSettings live={live} busy={busy} enable={()=>run(onNotifications)} disable={()=>run(onDisableNotifications)}/>}
 {section==='room'&&<><div className="detail-symbol"><DoorOpen size={25}/></div><h2>Ortak eviniz</h2><p>{owner?'Oda sahibi olarak ayrılırsan bu oda ve ortak veriler kalıcı olarak silinir. Partnerin de erişimini kaybeder.':'Ayrıldığında bu odaya erişimin sona erer. Tekrar katılmak için onay gerekir.'}</p>{partnerName&&<p className="room-partner-line">Bu evi <b>{partnerName}</b> ile paylaşıyorsun.</p>}{onRevoke&&<button className="account-secondary" disabled={busy} onClick={onRevoke}>Partnerinin erişimini kaldır</button>}<button className="destructive-action" disabled={busy} onClick={()=>{if(window.confirm(owner?'Oda ve tüm ortak veriler silinsin mi?':'Bu odadan ayrılmak istiyor musun?'))run(onLeave)}}><DoorOpen size={17}/> Odadan ayrıl</button></>}
 {section==='account'&&<><div className="detail-symbol"><ShieldCheck size={25}/></div><h2>Hesap güvenliği</h2>{email&&<p className="account-email">Giriş yaptığın e-posta: <b>{email}</b></p>}{onLogout&&<button className="account-logout" onClick={onLogout} disabled={busy}><LogOut size={17}/> Çıkış yap</button>}<details className="danger-zone"><summary>Hesabımı sil</summary><p>Hesabın, kişisel kayıtların ve sahibi olduğun odalar kalıcı olarak silinir. Onaylamak için SİL yaz. Güvenlik için yakın zamanda giriş yapmış olmalısın.</p><input aria-label="Hesap silme onayı" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="SİL"/><button className="destructive-action" disabled={busy||confirm!=='SİL'||!live} onClick={()=>run(onDelete)}><Trash2 size={16}/> Hesabımı kalıcı olarak sil</button></details><details className="error-records"><summary>Destek için teknik kayıtlar</summary><p>Bir sorun yaşarsan bu kayıtları bize iletebilirsin. Kişisel bilgi ve not içeriği kaydedilmez.</p>{readErrors().length?readErrors().map((e,i)=><article key={i}><time>{new Date(e.at).toLocaleString('tr-TR')}</time><p>{e.message}</p><pre>{e.stack}</pre></article>):<p>Hata kaydı yok.</p>}<p>Son 3 açılışın aşama ve motor kayıtları:</p>{readStartupLogs().map((log,i)=><article key={'startup'+i}><h3>Açılış kaydı</h3><time>{new Date(log.at).toLocaleString('tr-TR')}</time><p>Ev yüklemeleri: {log.mounts} · Motor başlangıçları: {log.restarts} · Devam et: {log.continued?'Evet':'Hayır'}</p><pre>{log.events.map(e=>`${e.ms} ms · ${e.event}${e.value===undefined?'':' · '+e.value}`).join('\n')}</pre></article>)}</details></>}
 {notice&&<p role="status" className="account-notice">{notice}</p>}{!live&&<p className="account-demo">Demo modunda hesap ve uzaktan bildirim yoktur.</p>}</section>
}
