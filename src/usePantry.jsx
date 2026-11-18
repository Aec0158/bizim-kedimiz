// Kiler glue for App.jsx: starter kit, buy / treat / in-use actions with toasts, partner notices,
// the empty-stock prompt and the Kiler sheet. Keeps App.jsx edits small.
import {useEffect,useRef,useState} from 'react'
import {runPantryAction} from './pantryActions.js'
import {needsStarter,slotSummary,partnerPantryNotice,pantrySeen,consumePatch,PANTRY_INDEX,PANTRY_SKU_INDEX,SLOT_TEXT} from './pantryModel.js'
import {useBackLayer} from './appBack.js'
import deferredPanel from './deferredPanel.jsx'
const PantryPanel=deferredPanel(()=>import('./PantryPanel.jsx'))
const SLOT_TAB={food:'dry',water:'water',litter:'litter',treat:'snack'}
export default function usePantry({data,firebaseReady,room,uid,online,commit,setToast,petName,member}){
 const latest=useRef(data);latest.current=data
 const [sheet,setSheet]=useState(null),[prompt,setPrompt]=useState(null),[busy,setBusy]=useState(false),granting=useRef(null),seen=useRef(null)
 // Firebase: undefined until the pantry listener answers (or when its read is denied because the
 // rules are not deployed yet; care then works without stock, as before). Demo: always ready.
 const ready=!firebaseReady||data.pantry!==undefined
 const ctx=()=>({firebaseReady,room,uid,data:latest.current,commit})
 async function ensureStarter(){
  if(!ready||!member||!needsStarter(latest.current.pantry))return
  if(!granting.current)granting.current=runPantryAction('starter',null,ctx()).then(()=>setToast('Kilere hoş geldin paketi eklendi 🎁')).finally(()=>{granting.current=null})
  return granting.current
 }
 useEffect(()=>{if(ready&&member&&room&&uid&&needsStarter(data.pantry))ensureStarter().catch(()=>{})},[ready,member,room,uid,data.pantry?.starterGranted])
 useEffect(()=>{
  const now=pantrySeen(data.pantry,data.shop)
  if(seen.current&&seen.current.room===room){const text=partnerPantryNotice(seen.current,data.pantry,{me:uid,profiles:data.profiles,petName,shop:data.shop});if(text)setToast(text)}
  seen.current={...now,room}
 },[data.pantry?.treat?.at,data.shop?.meta?.count,room,uid])
 useBackLayer(!!sheet,()=>setSheet(null),55);useBackLayer(!!prompt,()=>setPrompt(null),56)
 async function run(kind,arg,okText){
  if(firebaseReady&&!online)throw new Error('Kiler işlemleri için bağlantı gerekiyor.')
  setBusy(true)
  try{if(kind!=='starter')await ensureStarter();await runPantryAction(kind,arg,ctx());if(okText)setToast(okText)}
  catch(e){if(e?.pantryEmpty)setPrompt({slot:e.slot});else setToast(e.message||'İşlem tamamlanamadı.');throw e}
  finally{setBusy(false)}
 }
 const api={
  ready,busy,
  summary:slot=>slotSummary(latest.current.pantry,slot),
  open:(tab='dry')=>{setPrompt(null);setSheet({tab})},
  buy:skuId=>run('buy',skuId,`${PANTRY_SKU_INDEX[skuId]?.title||'Ürün'} kilere eklendi 🛒`),
  treat:variety=>run('treat',variety,`${petName} ${PANTRY_INDEX[variety]?.title||'ödülünü'} çok sevdi 💕`),
  select:(slot,variety)=>run('select',{slot,variety}),
  // Before a care write: makes sure the starter kit exists and stock is left, else shows the prompt.
  async check(slot){if(!ready)return true;await ensureStarter().catch(()=>{});if(slotSummary(latest.current.pantry,slot).empty){setPrompt({slot});return false}return true},
  // Room-relative pantry part of a care update; {} when the pantry is unavailable.
  careUse(pantry,slot,at){return ready?consumePatch(pantry,slot,{at}):{}},
  empty:slot=>setPrompt({slot}),
 }
 api.ui=<>
  {prompt&&<div className="pantry-prompt" role="alertdialog" aria-modal="true" aria-label="Kilerde stok yok"><p><span aria-hidden="true">🥺</span> {SLOT_TEXT[prompt.slot]?.empty}</p><div><button className="pantry-go" autoFocus onClick={()=>api.open(SLOT_TAB[prompt.slot])}>Kilere git / Satın al</button><button onClick={()=>setPrompt(null)}>Sonra</button></div></div>}
  {sheet&&<div className="pantry-sheet" role="dialog" aria-modal="true" aria-label="Kiler"><div className="pantry-sheet-body"><button className="pantry-sheet-close" onClick={()=>setSheet(null)} aria-label="Kileri kapat">✕</button><PantryPanel data={data} now={Date.now()} online={online||!firebaseReady} busy={busy} initialTab={sheet.tab} onBuy={api.buy} onTreat={api.treat} onSelect={api.select}/></div></div>}
 </>
 return api
}
