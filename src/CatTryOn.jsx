import {catAnimations} from './catAnimationSets.js'
import {useEffect,useState,useSyncExternalStore} from 'react'
import {subscribeCatPreview,catPreviewSnapshot,tryOnActive,endTryOn,playCatSignature} from './catPreview.js'
import {catById} from './catModel.js'

// Small notice in the home while a cat is tried on locally ("Evde dene"). Nothing here is saved.
export default function CatTryOn(){
 const preview=useSyncExternalStore(subscribeCatPreview,catPreviewSnapshot),[now,setNow]=useState(Date.now())
 const active=tryOnActive(preview,now)
 useEffect(()=>{if(!preview.character)return;setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[preview.character,preview.until])
 if(!active)return null
 const cat=catById(preview.character),left=Math.max(1,Math.ceil((preview.until-now)/1000))
 return <div className="cat-try-on" role="status" aria-live="polite"><span><b>{cat?.name}</b> evde deneniyor · {left} sn</span><small>Yalnızca bu cihazda; kaydedilmez.</small>{catAnimations(preview.character).map((animation,index)=><button key={animation.id} type="button" title={animation.label} onClick={()=>playCatSignature(Date.now(),index)}>{index===0?'İmza':`${index+1}. hareket`}</button>)}<button type="button" onClick={endTryOn}>Bitir</button></div>
}
