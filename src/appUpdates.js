const SCREEN_ID='app-update-screen'
export function updateTarget(entry,current,href){
 if(!/^\/app-[a-zA-Z0-9-]+\.html$/.test(entry)||entry===current)return null
 const url=new URL(href);url.pathname=entry;return url.href
}
export function startAppUpdates(){
 if(!('serviceWorker' in navigator))return
 const current=`/app-${__APP_RELEASE__}.html`;let registration,pending=null,checking=false,reloading=false,screenTimer
 function screen(text){let el=document.getElementById(SCREEN_ID);if(!el){el=document.createElement('div');el.id=SCREEN_ID;el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.innerHTML='<div class="update-mark" aria-hidden="true">↻</div><strong></strong><small>Eviniz ve kediniz sizi bekliyor.</small>';document.body.append(el)}el.querySelector('strong').textContent=text;clearTimeout(screenTimer);screenTimer=setTimeout(dismiss,12000)}
 function dismiss(){if(!reloading)document.getElementById(SCREEN_ID)?.remove()}
 function typing(){const el=document.activeElement;return !!el&&(el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))}
 function apply(){if(!pending||reloading||document.hidden||typing()||document.querySelector('.game-fullscreen,.editing-house'))return;const target=updateTarget(pending,current,location.href);pending=null;if(!target){dismiss();return}reloading=true;screen('Güncelleme yükleniyor…');setTimeout(()=>location.replace(target),450)}
 navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type!=='APP_UPDATE_READY')return;e.source?.postMessage({type:'APP_UPDATE_ACK'});if(e.data.entry===current&&/^\/(?:index\.html|app-[a-zA-Z0-9-]+\.html)?$/.test(location.pathname)){const url=new URL(location.href);if(location.pathname.startsWith('/app-')&&location.pathname!==current)url.searchParams.set('release',e.data.release);url.pathname=current;history.replaceState(history.state,'',url)}if(e.data.entry===current){if(!pending)dismiss();return}pending=e.data.entry;apply()})
 const ask=()=>navigator.serviceWorker.controller?.postMessage({type:'GET_APP_RELEASE'})
 navigator.serviceWorker.addEventListener('controllerchange',ask)
 async function check(){if(checking||document.hidden||!navigator.onLine)return;checking=true;try{await registration?.update();ask();apply()}catch{dismiss()}finally{checking=false}}
 const observer=new MutationObserver(apply);observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})
 const resume=()=>{if(!document.hidden){check();apply()}}
 document.addEventListener('visibilitychange',resume);document.addEventListener('focusout',()=>setTimeout(apply,0));window.addEventListener('online',check);window.addEventListener('pageshow',resume)
 window.addEventListener('load',async()=>{
  screen('Güncellemeler kontrol ediliyor…');clearTimeout(screenTimer);screenTimer=setTimeout(dismiss,1000)
  try{registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});registration.addEventListener('updatefound',()=>{const worker=registration.installing;if(!worker)return;if(!document.querySelector('.game-fullscreen,.editing-house'))screen('Güncelleme yükleniyor…');worker.addEventListener('statechange',()=>{if(worker.state==='redundant')dismiss();if(worker.state==='activated'){ask();clearTimeout(screenTimer);screenTimer=setTimeout(dismiss,1200)}})});await check();ask()}catch{dismiss()}
 })
 setInterval(check,30000)
}
