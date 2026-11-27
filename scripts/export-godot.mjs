import {execFileSync} from 'node:child_process'
import {mkdir,readFile,writeFile,copyFile,access,readdir,unlink} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const template='godot/templates/web_release_slim.zip'
try{await access(template)}catch{throw Error('Custom Godot template missing: '+template+'; run scripts/build-godot-template.sh first.')}
await mkdir('godot/build',{recursive:true})
await writeFile('godot/build/.gdignore','')
execFileSync('godot',['--headless','--path','godot','--export-release','Web'],{stdio:'inherit'})
await mkdir('public/godot',{recursive:true})
// Engine and game content have independent immutable addresses. A room update
// must not make every installed phone download the unchanged WASM engine again.
const hash=data=>createHash('sha256').update(data).digest('hex')
const engineFiles=['index.js','index.wasm','index.audio.worklet.js','index.audio.position.worklet.js']
const engineHash=hash(Buffer.concat(await Promise.all(engineFiles.map(file=>readFile('godot/build/'+file))))).slice(0,16)
const packData=await readFile('godot/build/index.pck')
if(packData.length>5_500_000)throw Error(`Godot PCK exceeds 5.5 MB: ${packData.length} bytes.`)
const executable='engine-'+engineHash,pack='home-'+hash(packData).slice(0,16)+'.pck'
const aliases=Object.fromEntries([...engineFiles.map(file=>[file,file.replace('index',executable)]),['index.pck',pack]])
let html=await readFile('godot/build/index.html','utf8')
// The React shell supplies the actual app icon/loading UI. Do not request the
// unused engine splash/icons again on every cold launch.
const emptyImage='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E'
for(const image of ['index.apple-touch-icon.png','index.icon.png','index.png'])html=html.replaceAll(image,emptyImage)
html=html.replace('src="index.js"',`src="${executable}.js"`).replace(/const GODOT_CONFIG = (.+);/,(_,json)=>{
 const config=JSON.parse(json);config.executable=executable;config.mainPack=pack;config.canvasResizePolicy=0
 config.fileSizes=Object.fromEntries(Object.entries(config.fileSizes).map(([key,value])=>[aliases[key]||key,value]))
 return 'const GODOT_CONFIG = '+JSON.stringify(config)+';'
})
const bridge=`<script>
parent.postMessage({type:'bizim-3d',action:'boot'},location.origin);
// Bound actual GPU pixels, independently of high-DPI phone screens. A slow phone's automatic
// quality step (src/autoQuality.js) lowers renderScale: fewer pixels to shade, same layout.
let quality='balanced',renderScale=1;
const resize=()=>{
 const canvas=document.getElementById('canvas');
 const mobile=matchMedia('(pointer: coarse)').matches,high=quality==='high';
 const limit=(mobile?(high?1024:840):(high?1280:1080))*renderScale;
 const w=innerWidth,h=innerHeight,scale=Math.min((window.devicePixelRatio||1)*renderScale,high?2.5:2,limit/Math.max(w,h));
 const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 if(canvas.width!==width)canvas.width=width;
 if(canvas.height!==height)canvas.height=height;
 canvas.style.width='100%';canvas.style.height='100%';
};
addEventListener('DOMContentLoaded',resize);
addEventListener('resize',resize);
// The first launch can start before the PWA worker controls this frame. Use the
// same permanent file store in that case, too, rather than downloading twice.
const nativeFetch=window.fetch.bind(window),localFiles=new Set(${JSON.stringify(Object.values(aliases))});
window.fetch=async(input,options)=>{const url=new URL(typeof input==='string'?input:input.url,location.href);if(url.origin!==location.origin||!localFiles.has(url.pathname.split('/').pop())||options?.method&&options.method!=='GET')return nativeFetch(input,options);let cache;try{cache=await caches.open('bizim-godot-immutable-v1');const saved=await cache.match(url.href,{ignoreVary:true});if(saved)return saved}catch{}const response=await nativeFetch(input,options);if(cache&&response.ok)try{await cache.put(url.href,response.clone())}catch{}return response;};
addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin)return;
 if(e.data?.type==='bizim-state'&&window.bizimReceive){
  const payload=e.data.payload;
  const next=payload?.quality||'balanced',nextScale=Math.min(1,Math.max(.5,Number(payload?.renderScale)||1));
  if(next!==quality||nextScale!==renderScale){quality=next;renderScale=nextScale;resize();}
  window.bizimReceive(JSON.stringify(payload));
 }
 if(e.data?.type==='bizim-capture'&&window.bizimCapture){
  if(typeof e.data.id==='string')window.bizimCapture(e.data.id);else window.bizimCapture();
 }
});
addEventListener('message',e=>{if(e.source===parent&&e.origin===location.origin&&e.data?.type==='bizim-visibility'&&window.bizimPause)window.bizimPause(e.data.paused);});
addEventListener('error',()=>parent.postMessage({type:'bizim-3d',action:'error'},location.origin));
// Two-finger pinch zooms the 3D room (Godot touch events), never the page. Godot already
// cancels touchstart/touchmove; iOS Safari also needs its own gesture events cancelled.
for(const type of ['gesturestart','gesturechange','gestureend'])addEventListener(type,e=>e.preventDefault(),{passive:false});
</script>`
html=html.replace('</head>',bridge+`<style>body,#canvas{background:#e8cbb0!important}#status-splash{visibility:hidden}#status-progress{accent-color:#9d7954}#status::after{content:'Evimiz hazırlanıyor…';position:absolute;top:57%;width:100%;text-align:center;color:#5b4537;font:16px sans-serif}</style>\n</head>`).replace('function displayFailureNotice(err) {',"function displayFailureNotice(err) { parent.postMessage({type:'bizim-3d',action:'error'},location.origin);")
const sources=['godot/room.gd','godot/integrated.gd','godot/house_plan.json','godot/pantry.gd','godot/animated_cat.gd','godot/assets/cat/quaternius-cat.glb','godot/assets/generated/README.md','godot/assets/generated/manifest.json','godot/assets/generated/KENNEY_MAPPING.md','godot/assets/generated/KENNEY_LICENSE.txt','godot/assets/generated/THIRD_PARTY.md','godot/main.tscn','godot/project.godot','godot/export_presets.cfg','scripts/export-godot.mjs']
sources.push(...JSON.parse(await readFile('art/models/quality-report.json','utf8')).map(item=>item.path))
sources.push(...JSON.parse(await readFile('art/models/fixtures/report.json','utf8')).map(item=>item.path+'.import'))
sources.push('scripts/build-detailed-fixtures.py','art/models/fixtures/report.json','godot/mirror_reflection.gd','scripts/refine-furniture.py','scripts/upgrade-cat-detail.py','art/models/quality-report.json','godot/cat_toys.gd','godot/compress_cat_animations.gd',...['misket','beyaz','kara','kiremit','sari'].map(name=>`godot/assets/generated/cat/${name}.glb.import`),'godot/cat_animation_sets.gd','src/catAnimationSets.json','scripts/generate-cat-animation-sets.mjs','godot/slim.gdbuild','scripts/build-godot-template.sh',template)
const manifest={engine:'Godot 4.7.2 custom slim (Emscripten 4.0.11, size, full LTO, single-threaded)',files:{},sources:{}}
sources.push(...['misket','beyaz','kara','kiremit','sari'].map(name=>`godot/assets/generated/cat/${name}.glb`),
 ...['bow','crown'].map(name=>`godot/assets/generated/accessories/${name}.glb`),
 ...['lavender','galaxy','golden'].map(name=>`godot/assets/generated/cat/${name}_animal_cat_albedo.png`),
 'godot/assets/generated/cat/LICENSE.txt','godot/assets/generated/cat/README.md','scripts/prepare-cute-cat.py','scripts/prepare-cat-coats.py',
 ...['cat_characters','cat_accessories','cat_signatures','cat_effects','cat_pose_modifier','camera_view'].map(name=>`godot/${name}.gd`),'godot/cat_coat.gdshader',
 ...['regions','patterns'].map(name=>`godot/assets/generated/cat/character_${name}.png`),'scripts/prepare-cat-characters.py','scripts/animate-cat-rig.py','art/cats/cat-rig.blend','art/cats/rig-report.json','art/cats/signature-poses.json','godot/export_signature_poses.gd')
sources.push(...['mona','pearl','wave'].map(name=>`godot/assets/art/classic-${name}.webp.import`))
sources.push('scripts/build-home-furniture.py','godot/home_floor.gdshader','godot/home_wall.gdshader','godot/home_rug.gdshader','godot/floor_contact.gdshader',
 ...(await readdir('godot/assets/home')).filter(name=>name.endsWith('.glb')||name.endsWith('.glb.import')).map(name=>'godot/assets/home/'+name))
const catalogDir='godot/assets/generated/polypizza'
sources.push(...(await readdir(catalogDir)).filter(name=>/\.glb(?:\.import)?$/.test(name)).map(name=>`${catalogDir}/${name}`),
 ...['poly-silhouette.webp','poly-silhouette.webp.import',...['terrace','moon','citrus','tide'].map(name=>`home-${name}.webp.import`)].map(name=>`godot/assets/art/${name}`))
sources.push('godot/player_avatar.gd','godot/shared_world_view.gd','functions/shared/house_plan.json')
if(!(await readFile('godot/house_plan.json')).equals(await readFile('functions/shared/house_plan.json'))){
 throw Error('World navigation and Godot must use the same doorway geometry.')
}
for(const path of sources)manifest.sources[path]=createHash('sha256').update(await readFile(path)).digest('hex')
// Publish only content-addressed files. Plain index.* copies and stale hashed
// builds are never requested by the app; they only bloat the web/APK bundle.
const entry='launcher-'+hash(html).slice(0,16)+'.html'
const keep=new Set([entry,...Object.values(aliases),'manifest.json','ENGINE_LICENSE.txt','THIRD_PARTY_NOTICES.txt'])
for(const file of await readdir('public/godot'))if(!keep.has(file)&&/^(index\.|engine-|home-|launcher-)/.test(file))await unlink('public/godot/'+file)
for(const [file,target] of Object.entries(aliases)){
 await copyFile('godot/build/'+file,'public/godot/'+target)
 const data=await readFile('public/godot/'+target);manifest.files[target]={bytes:data.length,sha256:hash(data)}
}
await writeFile('public/godot/'+entry,html.trimEnd()+'\n')
manifest.files[entry]={bytes:Buffer.byteLength(html.trimEnd()+'\n'),sha256:hash(html.trimEnd()+'\n')}
const bundle=JSON.stringify({entry,files:[entry,...Object.values(aliases)],sizes:Object.fromEntries(Object.entries(manifest.files).map(([name,value])=>[name,value.bytes]))},null,2)+'\n'
await writeFile('src/godotBundle.json',bundle)
manifest.integration={'src/godotBundle.json':hash(bundle)}
await writeFile('public/godot/manifest.json',JSON.stringify(manifest,null,2)+'\n')
console.log('Godot web output copied; licensed source models stay private.')
