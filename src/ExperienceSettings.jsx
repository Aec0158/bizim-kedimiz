import {useEffect,useRef} from 'react'
import {Cat,Eye,GearSix,SpeakerHigh,Sun,X} from '@phosphor-icons/react'

export default function ExperienceSettings({value,onChange,onOverview,onFollow,insideView,children}){
 const box=useRef(null)

 function close(restoreFocus=false){
  if(!box.current)return
  box.current.open=false
  if(restoreFocus)box.current.querySelector('summary')?.focus()
 }

 useEffect(()=>{
  const outside=e=>{if(box.current?.open&&!box.current.contains(e.target))close()}
  const key=e=>{
   if(!box.current?.open||e.key!=='Escape'||e.defaultPrevented)return
   e.preventDefault()
   close(true)
  }
  let blurTimer
  const blur=()=>{
   if(!box.current?.open)return
   clearTimeout(blurTimer)
   blurTimer=setTimeout(()=>{if(document.activeElement?.tagName==='IFRAME')close()})
  }
  document.addEventListener('pointerdown',outside)
  document.addEventListener('keydown',key)
  window.addEventListener('blur',blur)
  return()=>{
   clearTimeout(blurTimer)
   document.removeEventListener('pointerdown',outside)
   document.removeEventListener('keydown',key)
   window.removeEventListener('blur',blur)
  }
 },[])

 return <details ref={box} className="experience-settings">
  <summary aria-label="Oda ayarlarını aç" title="Oda ayarları"><GearSix size={20} aria-hidden="true"/></summary>
  <div className="room-settings-panel" role="region" aria-label="Oda ayarları">
   <header className="room-settings-heading">
    <h3>Oda ayarları</h3>
    <button type="button" aria-label="Oda ayarlarını kapat" onClick={()=>close(true)}><X size={18} aria-hidden="true"/></button>
   </header>
   <div className="room-settings-content">
    {children}
    {onOverview&&<section className="room-settings-section">
     <h4><Eye size={17} aria-hidden="true"/> Kamera</h4>
     <div className="camera-options"><button onClick={onOverview}>{insideView?'Bakışı sıfırla':'Odayı göster'}</button>{onFollow&&<button onClick={onFollow}>{insideView?'Kediye dön':'Kediye yaklaş'}</button>}</div>
    </section>}
    <section className="room-settings-section">
     <h4><Sun size={17} aria-hidden="true"/> Işık ve görüntü</h4>
     <label>Oda ışığı<select aria-label="Oda ışığı" value={value.lighting} onChange={e=>onChange({lighting:e.target.value})}><option value="auto">Saatle değişsin</option><option value="day">Gündüz</option><option value="sunset">Gün batımı</option><option value="night">Gece</option></select></label>
     <label>Oda lambaları<select aria-label="Oda lambaları" value={value.lamps||'auto'} onChange={e=>onChange({lamps:e.target.value})}><option value="auto">Akşam otomatik</option><option value="on">Açık</option><option value="off">Kapalı</option></select></label>
     <label>Görüntü kalitesi<select aria-label="Görüntü kalitesi" value={value.quality} onChange={e=>onChange({quality:e.target.value})}><option value="economy">Pil dostu</option><option value="balanced">Dengeli</option><option value="high">Yüksek ayrıntı</option></select></label>
     <label>Akıcılığı otomatik koru<input type="checkbox" checked={value.autoQuality!==false} onChange={e=>onChange({autoQuality:e.target.checked})}/></label>
    </section>
    <section className="room-settings-section">
     <h4><SpeakerHigh size={17} aria-hidden="true"/> Ses</h4>
     <label>Etkileşim sesleri<input type="checkbox" checked={value.sound} onChange={e=>onChange({sound:e.target.checked})}/></label>
     <label>Ses seviyesi<input aria-label="Ses seviyesi" type="range" min="0" max=".8" step=".05" value={value.volume} onChange={e=>onChange({volume:Number(e.target.value)})}/></label>
     <label>Arka plan müziği<input type="checkbox" checked={value.music!==false} onChange={e=>onChange({music:e.target.checked})}/></label>
     <label>Müzik seviyesi<input aria-label="Müzik seviyesi" type="range" min="0" max="1" step=".05" value={value.musicVolume??.3} disabled={value.music===false} onChange={e=>onChange({musicVolume:Number(e.target.value)})}/></label>
     <p className="music-credits">Müzik: Bizim Kedimiz için özel üretildi</p>
    </section>
    <section className="room-settings-section">
     <h4><Cat size={17} aria-hidden="true"/> Hareket ve efektler</h4>
     <label>Kedi ve oda hareketleri<input type="checkbox" checked={value.motion} onChange={e=>onChange({motion:e.target.checked})}/></label>
     <label>Kedi efektleri<input type="checkbox" checked={value.effects!==false} onChange={e=>onChange({effects:e.target.checked})}/></label>
    </section>
   </div>
  </div>
 </details>
}
