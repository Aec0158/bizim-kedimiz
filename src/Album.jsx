import {useSectionBack,useBackLayer} from './appBack.js'
import {Subnav} from './MobileNavigation.jsx'
import {Camera, ImageSquare as ImagePlus, CaretLeft as ChevronLeft, CaretRight as ChevronRight} from '@phosphor-icons/react'
import { useState } from 'react'
export async function preparePhoto(file, {anyImage=false}={}) {
 if (file.size > 10*1024*1024) throw new Error('Fotoğraf en fazla 10 MB olabilir.')
 if (!anyImage && !['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('En fazla 10 MB JPEG, PNG veya WebP seç.')
 let bitmap
 try { bitmap = await createImageBitmap(file) } catch { throw new Error(anyImage ? 'Fotoğraf okunamadı. Başka bir fotoğraf çek veya seç.' : 'Fotoğraf okunamadı. Başka bir JPEG, PNG veya WebP dosyası seç.') }
 try {
  const canvas = document.createElement('canvas'), ratio = Math.min(1, 900/Math.max(bitmap.width,bitmap.height))
  canvas.width = Math.max(1,Math.round(bitmap.width*ratio)); canvas.height = Math.max(1,Math.round(bitmap.height*ratio))
  const context = canvas.getContext('2d'); context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(bitmap,0,0,canvas.width,canvas.height)
  for (const quality of [.8,.65,.5,.35]) { const value = canvas.toDataURL('image/jpeg', quality); if (value.length <= 180000) return value }
  throw new Error('Fotoğraf çok ayrıntılı; daha küçük bir görsel seç.')
 } finally { bitmap.close() }
}
export default function Album({ memories, uid, onSave, onDelete }) {
 const [view,setView]=useState('gallery'),[page,setPage]=useState(0)
 useSectionBack(view,setView,'gallery')
 useBackLayer(view==='gallery'&&page>0,()=>setPage(value=>value-1),15)
 const [image, setImage] = useState(''), [caption, setCaption] = useState(''), [busy, setBusy] = useState(false), [notice,setNotice] = useState('')
 const items = Object.entries(memories || {}).filter(([,v]) => v).sort((a,b)=>b[1].at-a[1].at)
 const pageCount=Math.max(1,Math.ceil(items.length/4)),currentPage=Math.min(page,pageCount-1)
 async function choose(event) { const file=event.target.files?.[0]; if (!file) return; setBusy(true); setNotice(''); try {setImage(await preparePhoto(file))} catch(e){setNotice(e.message)} finally{setBusy(false);event.target.value=''} }
 async function save(e){e.preventDefault();setBusy(true);try{await onSave({image,caption:caption.trim()});setImage('');setCaption('');setPage(0);setView('gallery');setNotice('Anınız albüme eklendi.')}catch(e){setNotice(e.message)}finally{setBusy(false)}}
 return <section className="album-panel"><div className="album-summary"><Camera size={19}/><span>{items.length} ortak anı</span><small>Sadece ikiniz için</small></div><Subnav label="Albüm menüsü" items={[['gallery','Albüm',Camera],['add','Anı ekle',ImagePlus]]} value={view} onChange={setView}/><p className="album-privacy" hidden={view!=='add'}>20 anıya kadar saklayabilirsiniz. Fotoğraf konum bilgileri yüklerken kaldırılır.</p><form onSubmit={save} hidden={view!=='add'}><label>Fotoğraf seç<input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} disabled={busy || items.length>=20}/></label>{image && <img className="photo-preview" src={image} alt="Yüklenecek anı"/>}<input aria-label="Anı açıklaması" maxLength={200} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Bu anı neden seviyorsun?"/><button className="primary-button" disabled={!image || busy || items.length>=20}>{busy?'Hazırlanıyor…':'Anıyı kaydet'}</button></form><p role="status">{notice}</p><div className="album-grid" hidden={view!=='gallery'}>{items.slice(currentPage*4,currentPage*4+4).map(([id,item])=><article key={id}><img src={item.image} alt={item.caption || 'Ortak anınız'} loading="lazy"/><p>{item.caption}</p><small>{new Date(item.at).toLocaleDateString('tr-TR')}</small>{item.uid===uid && <button onClick={async()=>{if(window.confirm('Bu fotoğraf kalıcı olarak silinsin mi?')){try{await onDelete(id)}catch(e){setNotice(e.message)}}}}>Anıyı sil</button>}</article>)}</div>{view==='gallery'&&!items.length&&<div className="album-empty"><Camera size={34} strokeWidth={1.3}/><h3>İlk anınızı biriktirin</h3><p>Bir fotoğraf, size ait küçük bir hikâye.</p><button className="primary-button" onClick={()=>setView('add')}>Fotoğraf ekle</button></div>}{view==='gallery'&&pageCount>1&&<nav className="album-pagination" aria-label="Anı sayfaları"><button aria-label="Önceki anılar" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={18}/></button><span>{currentPage+1} / {pageCount}</span><button aria-label="Sonraki anılar" disabled={currentPage===pageCount-1} onClick={()=>setPage(currentPage+1)}><ChevronRight size={18}/></button></nav>}</section>
}
