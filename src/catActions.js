// App.jsx ile kedi modeli arasındaki ince yapıştırıcı: Firebase varsa tek atomik oda güncellemesi,
// yoksa (demo) yerel oda verisine aynı değişikliği uygular. Kurallar seçimi sahiplikle denetler.
import {selectionUpdate,renameUpdate} from './catModel.js'
function applyPaths(saved,update){
 const next={...saved,pet:{...saved.pet},catNames:{...(saved.catNames||{})}}
 for(const [path,value] of Object.entries(update)){
  const [top,key]=path.split('/')
  if(value===null)delete next[top][key];else next[top][key]=value
 }
 return next
}
export async function runCatAction(kind,{id,name},{firebaseReady,room,uid,data,commit}){
 if(firebaseReady){
  const [{db},database]=await Promise.all([import('./firebase.js'),import('firebase/database')])
  const read=key=>database.get(database.ref(db,`rooms/${room}/elmas/${key}`)).then(s=>s.val()).catch(()=>null)
  const [collections,cats]=await Promise.all([read('collections'),read('cats')])
  const own={collections:collections||data.elmas?.collections||{},cats:cats||data.elmas?.cats||{}}
  const update=kind==='select'?selectionUpdate(id,{elmas:own,uid,at:database.serverTimestamp()}):renameUpdate(id,name,{elmas:own})
  await database.update(database.ref(db,`rooms/${room}`),update)
  return
 }
 let saved=data
 try{saved=JSON.parse(localStorage.getItem(`bizim-data-${room}`)||'null')||data}catch{}
 const update=kind==='select'?selectionUpdate(id,{elmas:saved.elmas,uid,at:Date.now()}):renameUpdate(id,name,{elmas:saved.elmas})
 const next=applyPaths(saved,update)
 if(!await commit({pet:next.pet,catNames:next.catNames}))throw new Error('Kaydedilemedi.')
}
