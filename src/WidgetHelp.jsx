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
 return <><section className="widget-help"><SquaresFour size={26}/><div><h2>Ana ekran widget’ı</h2><p>Kedinin bakım durumunu ve ortak günlük serinizi telefonun ana ekranında görün.</p><button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>Nasıl eklerim?</button>{open&&<div><p><b>Android:</b> Ana ekranda boş bir yere basılı tut → Widget’lar → Bizim Kedimiz.</p><p><b>iPhone:</b> Ana ekrana basılı tut → Düzenle → Widget Ekle → Bizim Kedimiz.</p>{mode!=='native'&&<p>Widget, yüklenen Bizim Kedimiz uygulamasında kullanılabilir. Expo Go ve tarayıcı widget içermez.</p>}<small>Bilgiler oyunu açtığında eşitlenir. Widget üzerindeki “Son bilgi” zamanı en son eşitlemeyi gösterir.</small></div>}</div></section>
 {update&&window.ReactNativeWebView&&<section className="widget-help"><button type="button" onClick={()=>window.ReactNativeWebView.postMessage('bizim-install-apk')}>Uygulama güncellemesini kur</button></section>}</>
}
