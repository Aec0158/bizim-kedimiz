// Godot's web shell focuses its canvas when the engine boots (focusCanvas). The house iframe and the
// hidden warm-up iframe boot in the background, often while someone is typing (the login e-mail on a
// slow phone, a chat message): the focus jumped into the invisible frame, the keyboard closed and the
// rest of the typed text went to Godot, so the field looked emptied. A text field that loses focus to
// one of our own frames without a tap or key press inside that frame gets its focus back.
const TEXT_INPUT=/^(?:text|email|password|search|tel|url|number|)$/
export function isTypingField(el){
 if(!el||el.disabled||el.readOnly)return false
 if(el.isContentEditable||el.tagName==='TEXTAREA')return true
 return el.tagName==='INPUT'&&TEXT_INPUT.test(el.getAttribute('type')||'')
}
// The move is accepted only when the user tapped inside that frame just before. Keys typed after the
// steal land in the frame too, so they must not count as intent.
export function stolenByFrame({field,active,lastGesture,now,window:ms=1500}){
 return isTypingField(field)&&!!field.isConnected&&active?.tagName==='IFRAME'&&now-lastGesture>ms
}
export function keepTypingFocus(win=window){
 const doc=win.document
 if(doc.__keepTypingFocus)return
 doc.__keepTypingFocus=true
 let lastGesture=0
 const mark=()=>{lastGesture=Date.now()}
 const typing=()=>isTypingField(doc.activeElement)&&Date.now()-lastGesture>1500
 // Inside our own frames a script focus() is ignored while the user is typing out here; a tap in the
 // frame lifts that at once. The keys typed meanwhile therefore never leave the field.
 const watch=frame=>{try{const inner=frame.contentWindow;if(!inner||inner.__typingWatched)return;inner.__typingWatched=true;for(const type of ['pointerdown','mousedown','touchstart'])inner.addEventListener(type,mark,true);const proto=inner.HTMLElement.prototype,focus=proto.focus;proto.focus=function(...args){if(typing())return;return focus.apply(this,args)}}catch{/* another origin: not ours to judge */}}
 const sameOrigin=frame=>{try{return !!frame.contentWindow?.document}catch{return false}}
 doc.addEventListener('load',e=>{if(e.target?.tagName==='IFRAME')watch(e.target)},true)
 // A frame's own document exists before its load event: catch it as soon as it is readable.
 const early=frame=>{let tries=0;const tick=()=>{try{const inner=frame.contentWindow;if(inner&&inner.location.href!=='about:blank'){watch(frame);return}}catch{return}if(++tries<600&&frame.isConnected)setTimeout(tick,16)};tick()}
 new win.MutationObserver(list=>{for(const record of list)for(const node of record.addedNodes){if(node.tagName==='IFRAME')early(node);else node.querySelectorAll?.('iframe').forEach(early)}}).observe(doc.documentElement,{childList:true,subtree:true})
 doc.addEventListener('keydown',e=>{if(e.key==='Tab')mark()},true)
 doc.addEventListener('focusout',e=>{
  const field=e.target
  if(!isTypingField(field))return
  setTimeout(()=>{
   const active=doc.activeElement
   if(active?.tagName!=='IFRAME'||!sameOrigin(active))return
   watch(active)
   if(stolenByFrame({field,active,lastGesture,now:Date.now()}))field.focus({preventScroll:true})
  },0)
 },true)
}
