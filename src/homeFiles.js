export const HOME_FILE_CACHE='bizim-godot-immutable-v1'
const installing=new Map()

// CacheStorage belongs to this installed application's origin, not the temporary
// renderer process. Every room/model is already contained in the single PCK.
export async function prepareHomeFiles(bundle,{storage=globalThis.caches,fetchFile=globalThis.fetch,onProgress=()=>{}}={}){
 const key=bundle.entry
 if(installing.has(key))return installing.get(key)
 const operation=(async()=>{
  let cache
  try{cache=await storage?.open(HOME_FILE_CACHE)}catch{}
  let done=0,persisted=!!cache
  const loaded=new Map(),totalBytes=Object.values(bundle.sizes||{}).reduce((a,b)=>a+b,0)
  const report=(path,bytes)=>{loaded.set(path,bytes);onProgress({done,total:bundle.files.length,loadedBytes:[...loaded.values()].reduce((a,b)=>a+b,0),totalBytes})}
  await Promise.all(bundle.files.map(async path=>{
   const url='/godot/'+path
   let existing
   try{existing=await cache?.match(url,{ignoreVary:true})}catch{persisted=false}
   if(!existing){
    const response=await fetchFile(url,{cache:'force-cache',priority:'low'})
    if(!response.ok)throw Error('Ev dosyası indirilemedi')
    if(response.body){const reader=response.clone().body.getReader();let bytes=0;while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;report(path,bytes)}}
    if(cache){try{if(!await cache.match(url,{ignoreVary:true}))await cache.put(url,response.clone())}catch{persisted=false}}
   }
   done++;report(path,bundle.sizes?.[path]||loaded.get(path)||0)
  }))
  if(cache){try{const current=new Set(bundle.files.map(path=>'/godot/'+path)),keys=await cache.keys();let remaining=keys.length;for(const request of keys){if(remaining<=16)break;if(!current.has(new URL(request.url).pathname)){await cache.delete(request);remaining--}}}catch{}}
  return {persisted}
 })()
 installing.set(key,operation)
 try{return await operation}finally{installing.delete(key)}
}

export async function requestHomePersistence(storage=globalThis.navigator?.storage){
 try{return !!(await storage?.persisted?.()||await storage?.persist?.())}catch{return false}
}

export function previewKey(scope,room){return 'bizim-home-preview-v1:'+scope+':'+room}
export function previewSignature(props){return JSON.stringify([props.room,props.layout,props.pet.coat,props.pet.accessory,props.preferences?.lighting,props.preferences?.lamps,...(props.cameraMode==='inside'?['inside']:[]),...(props.pet.character&&props.pet.character!=='misket'?[props.pet.character]:[])])}
export function readHomePreview(storage,scope,room,signature){
 try{const record=JSON.parse(storage.getItem(previewKey(scope,room)));return record?.signature===signature&&validPreview(record.image)?record.image:null}catch{return null}
}
const validPreview=image=>typeof image==='string'&&image.length<200_000&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(image)
export function saveHomePreview(storage,scope,room,signature,image){
 if(!validPreview(image))return false
 try{storage.setItem(previewKey(scope,room),JSON.stringify({signature,image}));return true}catch{return false}
}
