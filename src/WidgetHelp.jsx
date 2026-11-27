import {useEffect,useState} from 'react'
import {SquaresFour} from '@phosphor-icons/react'
export default function WidgetHelp(){
 const [open,setOpen]=useState(false),mode=document.documentElement.dataset.widgetSupport
 const [update,setUpdate]=useState(()=>document.documentElement.dataset.apkUpdateReady==='true')
 useEffect(()=>{
  const read=()=>setUpdate(document.documentElement.dataset.apkUpdateReady==='true')
  window.addEventListener('bizim-apk-state',read)
  read()
  return ()=>window.removeEventListener('bizim-apk-state',read)
 },[])
 return <><section className="widget-help"><SquaresFour size={26}/><div><h2>Ana ekran widget’ları</h2><p>Ortak Seri ile günlük hedefi, Bakım Nabzı ile kedinin ihtiyaçlarını, Pati Takvimi ile son yedi günü gör.</p><button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>Nasıl eklerim?</button>{open&&<div><p><b>Android</b> · Ana ekranda boş bir yere basılı tut → Widget’lar → Bizim Kedimiz.</p><p><b>iPhone</b> · Ana ekrana basılı tut → Düzenle → Widget Ekle → Bizim Kedimiz.</p>{mode!=='native'&&<p>Widget’lar telefona kurulan Bizim Kedimiz uygulamasında kullanılabilir.</p>}<small>Üç yeni widget 1.0.3 ve üzeri sürümlerde görünür. Bilgiler oyunu açtığında eşitlenir.</small></div>}</div></section>
 {update&&window.ReactNativeWebView&&<section className="widget-help"><button type="button" onClick={()=>window.ReactNativeWebView.postMessage('bizim-install-apk')}>Uygulama güncellemesini kur</button></section>}</>
}
