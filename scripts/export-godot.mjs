import {execFileSync} from 'node:child_process'
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
await mkdir('godot/build',{recursive:true})
await writeFile('godot/build/.gdignore','')
execFileSync('godot',['--headless','--path','godot','--export-release','Web'],{stdio:'inherit'})
await mkdir('public/godot',{recursive:true})
const files=['index.html','index.js','index.wasm','index.pck','index.audio.worklet.js','index.audio.position.worklet.js','index.png','index.icon.png','index.apple-touch-icon.png']
let html=await readFile('godot/build/index.html','utf8')
const bridge=`<script>
addEventListener('message',e=>{if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='bizim-state')return;if(window.bizimReceive)window.bizimReceive(JSON.stringify(e.data.payload));});
addEventListener('error',()=>parent.postMessage({type:'bizim-3d',action:'error'},location.origin));
</script>`
html=html.replace('</head>',bridge+`<style>body,#canvas{background:#e8cbb0!important}#status-splash{visibility:hidden}#status-progress{accent-color:#9d7954}#status::after{content:'Evimiz hazırlanıyor…';position:absolute;top:57%;width:100%;text-align:center;color:#5b4537;font:16px sans-serif}</style>\n</head>`).replace('function displayFailureNotice(err) {',"function displayFailureNotice(err) { parent.postMessage({type:'bizim-3d',action:'error'},location.origin);")
const sources=['godot/room.gd','godot/integrated.gd','godot/animated_cat.gd','godot/assets/cat/quaternius-cat.glb','godot/main.tscn','godot/project.godot','godot/export_presets.cfg','scripts/export-godot.mjs']
const manifest={engine:'Godot 4.7.2',files:{},sources:{}}
for(const path of sources)manifest.sources[path]=createHash('sha256').update(await readFile(path)).digest('hex')
for(const file of files){
 const source='godot/build/'+file,target='public/godot/'+file
 if(file==='index.html')await writeFile(target,html.trimEnd()+'\n');else await copyFile(source,target)
 const data=await readFile(target);manifest.files[file]={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}
}
await writeFile('public/godot/manifest.json',JSON.stringify(manifest,null,2)+'\n')
console.log('Godot web output copied; licensed source models stay private.')
