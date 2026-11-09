import { useState } from 'react'
export async function preparePhoto(file) {
 if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10*1024*1024) throw new Error('En fazla 10 MB JPEG, PNG veya WebP seç.')
 let bitmap
 try { bitmap = await createImageBitmap(file) } catch { throw new Error('Fotoğraf okunamadı. Başka bir JPEG, PNG veya WebP dosyası seç.') }
 try {
  const canvas = document.createElement('canvas'), ratio = Math.min(1, 900/Math.max(bitmap.width,bitmap.height))
  canvas.width = Math.max(1,Math.round(bitmap.width*ratio)); canvas.height = Math.max(1,Math.round(bitmap.height*ratio))
  const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(bitmap,0,0,canvas.width,canvas.height)
  for (const quality of [.8,.65,.5,.35]) { const value = canvas.toDataURL('image/jpeg', quality); if (value.length <= 180000) return value }
  throw new Error('Fotoğraf çok ayrıntılı; daha küçük bir görsel seç.')
 } finally { bitmap.close() }
}
export default function Album({ memories, uid, onSave, onDelete }) {
 const [image, setImage] = useState(''), [caption, setCaption] = useState(''), [busy, setBusy] = useState(false), [notice,setNotice] = useState('')
 const items = Object.entries(memories || {}).filter(([,v]) => v).sort((a,b)=>b[1].at-a[1].at)
 async function choose(event) { const file=event.target.files?.[0]; if (!file) return; setBusy(true); setNotice(''); try {setImage(await preparePhoto(file))} catch(e){setNotice(e.message)} finally{setBusy(false);event.target.value=''} }
 async function save(e){e.preventDefault();setBusy(true);try{await onSave({image,caption:caption.trim()});setImage('');setCaption('');setNotice('Anınız albüme eklendi.')}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 return <section className="album-panel"><span className="eyebrow">BİRLİKTE BİRİKTİRDİK</span><h2>Anı albümümüz</h2><p>{items.length}/20 anı · Fotoğraflar yalnızca oda üyeleri tarafından görülür. Yüklerken konum gibi fotoğraf metaverileri kaldırılır.</p><form onSubmit={save}><label>Fotoğraf seç<input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} disabled={busy || items.length>=20}/></label>{image && <img className="photo-preview" src={image} alt="Yüklenecek anı"/>}<input aria-label="Anı açıklaması" maxLength={200} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Bu anı neden seviyorsun?"/><button className="primary-button" disabled={!image || busy || items.length>=20}>{busy?'Hazırlanıyor…':'Anıyı kaydet'}</button></form><p role="status">{notice}</p><div className="album-grid">{items.map(([id,item])=><article key={id}><img src={item.image} alt={item.caption || 'Ortak anınız'} loading="lazy"/><p>{item.caption}</p><small>{new Date(item.at).toLocaleDateString('tr-TR')}</small>{item.uid===uid && <button onClick={async()=>{if(window.confirm('Bu fotoğraf kalıcı olarak silinsin mi?')){try{await onDelete(id)}catch(e){setNotice(e.message)}}}}>Anıyı sil</button>}</article>)}</div>{!items.length && <p>İlk fotoğrafınızla albümü başlatın 📷</p>}</section>
}
